from flask import Blueprint, request, jsonify
from models.db import (
    get_case, get_available_doctors, get_patient_history,
    create_appointment, get_doctor_queue, get_connection
)
from datetime import datetime

hospital_bp = Blueprint("hospital", __name__)


def _auto_assign(case_id: str) -> dict:
    case = get_case(case_id.upper())
    if not case:
        return {"error": f"Case {case_id} not found"}

    severity = case.get("severity", "LOW")
    priority = 1 if severity == "HIGH" else (2 if severity == "MODERATE" else 3)

    hr = case.get("heart_rate", 75)
    est_sbp = max(80, 110 + (hr - 70) * 0.5)
    shock_index = round(hr / est_sbp, 2)
    is_critical_shock = shock_index > 0.9

    user_id = case.get("user_id", "DEMO_USER")
    history = get_patient_history(user_id)

    if history:
        assigned_doctor_id = history["doctor_id"]
        assignment_info = "Returning patient — assigned to previous doctor: " + history["doctor_name"]
    else:
        doctors_list = get_available_doctors()
        if not doctors_list:
            return {"error": "No doctors available"}
        doctors_list.sort(key=lambda x: x["current_load"])
        assigned_doctor_id = doctors_list[0]["doctor_id"]
        assignment_info = "New patient — assigned to: " + doctors_list[0]["full_name"]

    appt_id = create_appointment(case_id, user_id, assigned_doctor_id, priority)

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.full_name, d.specialty FROM doctors d
        JOIN users u ON d.user_id = u.id WHERE d.id = ?
    """, (assigned_doctor_id,))
    doc_row = cursor.fetchone()
    conn.close()

    return {
        "status": "assigned",
        "case_id": case_id,
        "appointment_id": appt_id,
        "doctor_id": assigned_doctor_id,
        "doctor_name": doc_row["full_name"] if doc_row else "Unknown",
        "doctor_specialty": doc_row["specialty"] if doc_row else "Unknown",
        "assignment_info": assignment_info,
        "shock_index": shock_index,
        "is_critical_shock": is_critical_shock,
        "priority": priority,
        "severity": severity,
        "symptoms": case.get("symptoms", ""),
        "score": case.get("score", 0),
        "department": case.get("department", "Emergency"),
        "possible_conditions": case.get("possible_conditions", []),
        "risk_flags": case.get("risk_flags", []),
        "triage_reason": case.get("triage_reason", ""),
        "steps": case.get("steps", []),
        "medications": case.get("medications", []),
        "vitals": {
            "heart_rate": case.get("heart_rate"),
            "spo2": case.get("spo2"),
            "temperature": case.get("temperature"),
            "age": case.get("age"),
        },
    }


@hospital_bp.route("/hospital/doctors", methods=["GET"])
def doctors():
    return jsonify(get_available_doctors()), 200


@hospital_bp.route("/hospital/check-in", methods=["POST"])
def check_in():
    data = request.get_json()
    case_id = data.get("case_id")
    if not case_id:
        return jsonify({"error": "Missing case_id"}), 400
    result = _auto_assign(case_id)
    if "error" in result:
        return jsonify(result), 404 if "not found" in result["error"] else 400
    return jsonify(result), 201


@hospital_bp.route("/hospital/assign", methods=["POST"])
def manual_assign():
    """
    Staff picks a doctor + date. Sends confirmation SMS to patient.
    POST { case_id, doctor_id, scheduled_date, patient_phone? }
    - CRITICAL (emergency_flag=1): scheduled_date must be today
    - HIGH: any date within next 7 days
    """
    from datetime import date, timedelta
    data           = request.get_json()
    case_id        = data.get("case_id", "").upper()
    doctor_id      = data.get("doctor_id", "")
    scheduled_date = data.get("scheduled_date")   # "YYYY-MM-DD"
    patient_phone  = data.get("patient_phone", "")

    if not case_id or not doctor_id:
        return jsonify({"error": "case_id and doctor_id required"}), 400

    case = get_case(case_id)
    if not case:
        return jsonify({"error": "Case not found"}), 404

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM doctors WHERE id = ?", (doctor_id,))
    if not cursor.fetchone():
        conn.close()
        return jsonify({"error": "Doctor not found"}), 404
    conn.close()

    # Date validation
    today     = date.today()
    today_str = today.isoformat()
    is_critical = bool(case.get("emergency_flag"))

    if is_critical:
        # Critical → must be today
        scheduled_date = today_str
    else:
        # HIGH → within next 7 days
        if not scheduled_date:
            scheduled_date = today_str
        try:
            chosen = date.fromisoformat(scheduled_date)
            if chosen < today or chosen > today + timedelta(days=7):
                return jsonify({"error": "Date must be within the next 7 days"}), 400
        except ValueError:
            return jsonify({"error": "Invalid date format. Use YYYY-MM-DD"}), 400

    severity = case.get("severity", "LOW")
    priority = 1 if is_critical else (2 if severity == "MODERATE" else 3)
    user_id  = case.get("user_id", "DEMO_USER")

    from models.db import create_appointment
    appt_id = create_appointment(case_id, user_id, doctor_id, priority,
                                  scheduled_date=scheduled_date,
                                  patient_phone=patient_phone)

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.full_name, d.specialty FROM doctors d
        JOIN users u ON d.user_id = u.id WHERE d.id = ?
    """, (doctor_id,))
    doc_row = cursor.fetchone()
    conn.close()

    doctor_name    = doc_row["full_name"] if doc_row else "Unknown"
    doctor_specialty = doc_row["specialty"] if doc_row else "Unknown"

    # Send confirmation SMS to patient
    if patient_phone:
        _send_appointment_sms(
            phone=patient_phone,
            case_id=case_id,
            doctor_name=doctor_name,
            department=case.get("department", "Emergency"),
            scheduled_date=scheduled_date,
            is_critical=is_critical,
        )

    return jsonify({
        "status":           "assigned",
        "case_id":          case_id,
        "appointment_id":   appt_id,
        "doctor_id":        doctor_id,
        "doctor_name":      doctor_name,
        "doctor_specialty": doctor_specialty,
        "scheduled_date":   scheduled_date,
        "priority":         priority,
        "sms_sent":         bool(patient_phone),
    }), 201


def _send_appointment_sms(phone, case_id, doctor_name, department, scheduled_date, is_critical):
    """Send appointment confirmation SMS to patient."""
    import os
    try:
        from twilio.rest import Client
        sid   = os.getenv("TWILIO_ACCOUNT_SID", "")
        token = os.getenv("TWILIO_AUTH_TOKEN", "")
        frm   = os.getenv("TWILIO_FROM_NUMBER", "")
        if not all([sid, token, frm]):
            print("[SMS] Twilio not configured — skipping patient SMS")
            return

        urgency_note = "IMMEDIATE — please arrive as soon as possible." if is_critical else \
                       f"on {scheduled_date}. Please arrive 15 minutes early."

        body = (
            f"[AHTA Health] Your appointment is confirmed.\n"
            f"Doctor: {doctor_name} ({department})\n"
            f"Date: {urgency_note}\n"
            f"Case: #{case_id}\n"
            f"Reply RESCHEDULE to change date, CHANGE DOCTOR to request another doctor, "
            f"or CANCEL to cancel. Reply with your Case ID too e.g: RESCHEDULE #{case_id}"
        )
        Client(sid, token).messages.create(body=body, from_=frm, to=phone)
        print(f"[SMS] Appointment confirmation sent to {phone}")
    except Exception as e:
        print(f"[SMS] Patient confirmation failed: {e}")


@hospital_bp.route("/hospital/verify-vitals", methods=["POST"])
def verify_vitals():
    """
    Nurse re-enters bedside vitals and re-runs full AI pipeline.
    POST { case_id, temperature, spo2, heart_rate, age, nurse_notes? }
    """
    import time, json
    from agents import triage_agent, diagnosis_agent, routing_agent, recommendation_agent

    data    = request.get_json()
    case_id = data.get("case_id", "").upper()
    if not case_id:
        return jsonify({"error": "case_id required"}), 400

    case = get_case(case_id)
    if not case:
        return jsonify({"error": "Case not found"}), 404

    verified_vitals = {
        "temperature": float(data.get("temperature", case.get("temperature", 36.5))),
        "spo2":        int(data.get("spo2",        case.get("spo2", 98))),
        "heart_rate":  int(data.get("heart_rate",  case.get("heart_rate", 70))),
    }
    age         = int(data.get("age", case.get("age", 30)))
    symptoms    = case.get("symptoms", "")
    nurse_notes = data.get("nurse_notes", "")
    if nurse_notes:
        symptoms = symptoms + f"\n[Nurse Notes]: {nurse_notes}"

    start = time.time()
    triage_result         = triage_agent.run(symptoms, verified_vitals, age)
    diagnosis_result      = diagnosis_agent.run(symptoms, verified_vitals, age, triage_result)
    routing_result        = routing_agent.run(triage_result, diagnosis_result, age)
    recommendation_result = recommendation_agent.run(
        symptoms, verified_vitals, age, triage_result, diagnosis_result, routing_result
    )

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE cases SET
            temperature=?, spo2=?, heart_rate=?,
            severity=?, score=?, confidence=?, triage_reason=?,
            possible_conditions=?, risk_flags=?,
            department=?, urgency=?, routing_reason=?, care_level=?, estimated_wait=?,
            steps=?, medications=?, home_care=?, follow_up=?,
            emergency_flag=?
        WHERE id=?
    """, (
        verified_vitals["temperature"], verified_vitals["spo2"], verified_vitals["heart_rate"],
        triage_result.get("severity", "LOW"),
        triage_result.get("score", 0),
        triage_result.get("confidence", 0),
        triage_result.get("reason", ""),
        json.dumps(diagnosis_result.get("possible_conditions", [])),
        json.dumps(diagnosis_result.get("risk_flags", [])),
        routing_result.get("department", ""),
        routing_result.get("urgency", ""),
        routing_result.get("routing_reason", ""),
        routing_result.get("care_level", ""),
        routing_result.get("estimated_wait", ""),
        json.dumps(recommendation_result.get("steps", [])),
        json.dumps(recommendation_result.get("medications", [])),
        json.dumps(recommendation_result.get("home_care", [])),
        recommendation_result.get("follow_up", ""),
        1 if triage_result.get("severity") == "HIGH" else 0,
        case_id,
    ))
    conn.commit()
    conn.close()

    return jsonify({
        "status":            "verified",
        "case_id":           case_id,
        "latency_ms":        round((time.time() - start) * 1000),
        "verified_vitals":   verified_vitals,
        "severity":          triage_result.get("severity"),
        "score":             triage_result.get("score"),
        "confidence":        triage_result.get("confidence"),
        "triage_reason":     triage_result.get("reason", ""),
        "possible_conditions": diagnosis_result.get("possible_conditions", []),
        "risk_flags":        diagnosis_result.get("risk_flags", []),
        "department":        routing_result.get("department", ""),
        "urgency":           routing_result.get("urgency", ""),
        "steps":             recommendation_result.get("steps", []),
        "medications":       recommendation_result.get("medications", []),
        "follow_up":         recommendation_result.get("follow_up", ""),
    }), 200


@hospital_bp.route("/hospital/cases", methods=["GET"])
def all_cases():
    """
    Returns all cases for the hospital portal case browser.
    Optional ?severity=HIGH&limit=50
    """
    from models.db import get_all_cases
    severity = request.args.get("severity")
    limit    = int(request.args.get("limit", 100))
    cases    = get_all_cases(limit)
    if severity:
        cases = [c for c in cases if c.get("severity") == severity.upper()]
    return jsonify(cases), 200


@hospital_bp.route("/hospital/incoming", methods=["GET"])
def incoming_transfers():
    from services.sms_service import pop_transfers
    pending = pop_transfers()
    results = []
    for case_id in pending:
        result = _auto_assign(case_id)
        if "error" not in result:
            results.append(result)
    return jsonify({"transfers": results}), 200


@hospital_bp.route("/hospital/queue/<doctor_id>", methods=["GET"])
def queue(doctor_id):
    return jsonify(get_doctor_queue(doctor_id)), 200


@hospital_bp.route("/hospital/global-stats", methods=["GET"])
def stats():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as total FROM appointments WHERE status='SCHEDULED'")
    scheduled = cursor.fetchone()["total"]
    cursor.execute("SELECT COUNT(*) as total FROM appointments WHERE status='RESCHEDULED'")
    rescheduled = cursor.fetchone()["total"]
    cursor.execute("SELECT COUNT(*) as total FROM cases WHERE severity='HIGH'")
    critical = cursor.fetchone()["total"]
    conn.close()
    return jsonify({
        "active_appointments": scheduled,
        "emergency_pushbacks": rescheduled,
        "critical_cases":      critical,
    }), 200


@hospital_bp.route("/hospital/bed-status", methods=["GET"])
def bed_status():
    """Real-time department bed occupancy."""
    from agents.bed_management_agent import get_summary
    return jsonify(get_summary()), 200


@hospital_bp.route("/hospital/watchdog-log", methods=["GET"])
def watchdog_log():
    """Recent escalation events from the Watchdog Agent."""
    from agents.watchdog_agent import get_escalation_log
    return jsonify({"events": get_escalation_log()}), 200


@hospital_bp.route("/hospital/auto-assign/<case_id>", methods=["POST"])
def auto_assign_case(case_id):
    """
    Manually trigger SchedulingAgent for a specific case.
    Useful for cases that were missed or need reassignment.
    """
    from agents.scheduling_agent import run as schedule_run
    from models.db import get_available_doctors

    case = get_case(case_id.upper())
    if not case:
        return jsonify({"error": "Case not found"}), 404

    doctors = get_available_doctors()
    result  = schedule_run(case_id.upper(), case, doctors)
    if "error" in result:
        return jsonify(result), 400
    return jsonify(result), 201
