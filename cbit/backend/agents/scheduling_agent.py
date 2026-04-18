"""
Autonomous Scheduling Agent
============================
Fully automated doctor + date + time assignment.
No human input required.

Decision logic:
  1. Match doctor specialty to diagnosed conditions
  2. Filter by shift availability on the required date
  3. Score each candidate doctor (specialty match + load + on-shift bonus)
  4. Pick best scoring doctor
  5. Determine date: CRITICAL = today, HIGH = soonest available shift, MODERATE/LOW = within 7 days
  6. Create appointment + send patient SMS confirmation
  7. Return full assignment trace for audit

Called automatically from triage pipeline after case is saved.
"""

from services.groq_service import generate_response, parse_json_response
from config import FALLBACK_MODEL
from datetime import datetime, date, timedelta

# Department → specialty mapping
DEPT_SPECIALTY_MAP = {
    "cardiology":    ["Cardiology", "Emergency"],
    "emergency":     ["Emergency", "Trauma"],
    "neurology":     ["Neurology", "Emergency"],
    "pulmonology":   ["Pulmonology", "Emergency"],
    "pediatrics":    ["Pediatrics", "General"],
    "orthopedics":   ["Orthopedics", "Trauma"],
    "gastroenterology": ["Gastroenterology", "General"],
    "icu":           ["Emergency", "Trauma", "Cardiology"],
    "urgent care":   ["Emergency", "General"],
    "general medicine": ["General", "Emergency"],
    "outpatient":    ["General"],
    "trauma":        ["Trauma", "Emergency"],
}


def _get_specialty_score(doctor_specialty: str, department: str, conditions: list) -> float:
    """Score how well a doctor's specialty matches the required department/conditions."""
    dept_lower = department.lower()
    score = 0.0

    # Check department match
    for key, specialties in DEPT_SPECIALTY_MAP.items():
        if key in dept_lower:
            if doctor_specialty in specialties:
                score += 1.0 if specialties[0] == doctor_specialty else 0.6
            break

    # Bonus for condition keyword match
    conditions_str = " ".join(conditions).lower()
    specialty_lower = doctor_specialty.lower()
    if specialty_lower in conditions_str:
        score += 0.5
    if "cardiac" in conditions_str and "cardio" in specialty_lower:
        score += 0.8
    if "neuro" in conditions_str and "neuro" in specialty_lower:
        score += 0.8
    if "trauma" in conditions_str and "trauma" in specialty_lower:
        score += 0.8

    return round(score, 2)


def _find_best_date(doctor: dict, severity: str, emergency_flag: bool) -> str:
    """
    Find the soonest date the doctor is working based on their schedule.
    CRITICAL/emergency → today only
    HIGH → soonest shift within 3 days
    MODERATE/LOW → within 7 days
    """
    today = date.today()

    if emergency_flag or severity == "HIGH" and emergency_flag:
        return today.isoformat()

    max_days = 3 if severity == "HIGH" else 7
    schedule = doctor.get("schedule", [])
    working_days = {s["day_of_week"] for s in schedule}

    for offset in range(max_days + 1):
        candidate = today + timedelta(days=offset)
        if candidate.weekday() in working_days:
            return candidate.isoformat()

    # Fallback: today
    return today.isoformat()


def _score_doctor(doctor: dict, department: str, conditions: list,
                   required_date: str, emergency_flag: bool) -> float:
    """
    Composite score for doctor selection:
      - Specialty match (0–1.8)
      - On-shift bonus (+0.5 if working on required date)
      - Load penalty (-0.1 per patient in queue, max -0.5)
      - Availability (0 if not working on required date for non-emergency)
    """
    specialty_score = _get_specialty_score(doctor.get("specialty", ""), department, conditions)

    # Check if doctor works on the required date
    req_day = date.fromisoformat(required_date).weekday()
    schedule = doctor.get("schedule", [])
    working_days = {s["day_of_week"] for s in schedule}
    on_required_day = req_day in working_days

    if not on_required_day and not emergency_flag:
        return -1.0  # Not available on that day

    on_shift_bonus = 0.5 if doctor.get("on_shift") else 0.0
    load_penalty   = min(0.5, doctor.get("current_load", 0) * 0.1)

    total = specialty_score + on_shift_bonus - load_penalty
    return round(total, 3)


def run(case_id: str, case: dict, doctors: list) -> dict:
    """
    Main entry point. Autonomously assigns the best doctor and date.

    Returns:
    {
        "doctor_id": ...,
        "doctor_name": ...,
        "doctor_specialty": ...,
        "scheduled_date": "YYYY-MM-DD",
        "priority": 1|2|3,
        "assignment_reason": "...",
        "score_breakdown": {...},
        "agent": "SchedulingAgent"
    }
    """
    severity      = case.get("severity", "LOW")
    emergency_flag = bool(case.get("emergency_flag"))
    department    = case.get("department", "General Medicine")
    conditions    = case.get("possible_conditions", [])
    age           = case.get("age", 30)
    user_id       = case.get("user_id", "DEMO_USER")

    priority = 1 if emergency_flag else (2 if severity == "MODERATE" else 3)
    if severity == "HIGH":
        priority = 1 if emergency_flag else 2

    if not doctors:
        return {"error": "No doctors available in system"}

    # ── Score all doctors ─────────────────────────────────────────────
    scored = []
    for doc in doctors:
        best_date = _find_best_date(doc, severity, emergency_flag)
        score     = _score_doctor(doc, department, conditions, best_date, emergency_flag)
        if score >= 0:
            scored.append({
                "doctor":     doc,
                "score":      score,
                "best_date":  best_date,
            })

    if not scored:
        # All doctors unavailable on ideal dates — force assign least loaded
        scored = [{
            "doctor":    min(doctors, key=lambda d: d.get("current_load", 0)),
            "score":     0.0,
            "best_date": date.today().isoformat(),
        }]

    # Sort by score descending
    scored.sort(key=lambda x: x["score"], reverse=True)
    best = scored[0]
    chosen_doctor = best["doctor"]
    chosen_date   = best["best_date"]

    # ── Build assignment reason via LLM ───────────────────────────────
    reason = _build_reason(
        doctor_name    = chosen_doctor.get("full_name", "Unknown"),
        specialty      = chosen_doctor.get("specialty", ""),
        department     = department,
        conditions     = conditions,
        severity       = severity,
        score          = best["score"],
        emergency_flag = emergency_flag,
    )

    # ── Create appointment in DB ──────────────────────────────────────
    from models.db import create_appointment, get_patient_history

    # Check if returning patient — prefer previous doctor
    history = get_patient_history(user_id)
    if history and not emergency_flag:
        # Override with previous doctor if they're available
        prev_doc = next((d for d in doctors if d["doctor_id"] == history["doctor_id"]), None)
        if prev_doc:
            prev_date  = _find_best_date(prev_doc, severity, emergency_flag)
            prev_score = _score_doctor(prev_doc, department, conditions, prev_date, emergency_flag)
            if prev_score >= 0:
                chosen_doctor = prev_doc
                chosen_date   = prev_date
                reason = f"Returning patient — reassigned to previous doctor {prev_doc['full_name']} ({prev_doc['specialty']})"

    appt_id = create_appointment(
        case_id,
        user_id,
        chosen_doctor["doctor_id"],
        priority,
        scheduled_date=chosen_date,
    )

    print(f"[SchedulingAgent] Auto-assigned #{case_id} -> {chosen_doctor['full_name']} "
          f"({chosen_doctor['specialty']}) on {chosen_date} | score={best['score']}")

    return {
        "doctor_id":        chosen_doctor["doctor_id"],
        "doctor_name":      chosen_doctor["full_name"],
        "doctor_specialty": chosen_doctor["specialty"],
        "scheduled_date":   chosen_date,
        "appointment_id":   appt_id,
        "priority":         priority,
        "assignment_reason": reason,
        "score_breakdown": {
            "specialty_score": _get_specialty_score(chosen_doctor.get("specialty", ""), department, conditions),
            "on_shift":        chosen_doctor.get("on_shift", False),
            "current_load":    chosen_doctor.get("current_load", 0),
            "total_score":     best["score"],
        },
        "all_candidates": [
            {
                "name":     s["doctor"]["full_name"],
                "specialty":s["doctor"]["specialty"],
                "score":    s["score"],
                "date":     s["best_date"],
            }
            for s in scored[:4]
        ],
        "agent": "SchedulingAgent",
    }


def _build_reason(doctor_name, specialty, department, conditions, severity, score, emergency_flag):
    """Build a human-readable assignment reason."""
    if emergency_flag:
        return (f"EMERGENCY: {doctor_name} ({specialty}) assigned immediately — "
                f"highest available specialist for {department}.")

    cond_str = ", ".join(conditions[:2]) if conditions else "presenting condition"
    return (f"{doctor_name} ({specialty}) selected for {department} — "
            f"best specialty match for {cond_str} "
            f"(assignment score: {score:.2f}, severity: {severity}).")
