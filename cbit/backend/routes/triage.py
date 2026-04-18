from flask import Blueprint, request, jsonify
from utils.validators import validate_triage_input
from agents import triage_agent, diagnosis_agent, routing_agent, recommendation_agent
from models.db import save_case, check_repeat_visit, get_case
from config import get_thresholds
from services.voice_alert import announce_emergency, announce_triage_complete
import time
import sys
import traceback

triage_bp = Blueprint("triage", __name__)

@triage_bp.route("/triage", methods=["POST"])
def run_triage():
    start_time = time.time()
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No JSON payload provided"}), 400

        # Validate input
        is_valid, error = validate_triage_input(data)
        if not is_valid:
            return error

        symptoms = str(data.get("symptoms", "")).strip()
        age = int(data.get("age", 0))
        vitals = {
            "temperature": float(data.get("temperature", 36.5)),
            "spo2": int(data.get("spo2", 98)),
            "heart_rate": int(data.get("heart_rate", 70))
        }
        lat = data.get("lat")
        lon = data.get("lon")
        language = data.get("language", "en")  # default English

        # ── Symptom verification (optional) ─────────────────────────────
        verification_result = None
        verification_answers = data.get("verification_answers", [])
        if verification_answers:
            from agents.verification_agent import analyse_answers
            verification_result = analyse_answers(symptoms, vitals, age, verification_answers)
            print(f"[Verification] credibility={verification_result.get('credibility_score')} "
                  f"adj={verification_result.get('confidence_adjustment')} "
                  f"severity={verification_result.get('severity_adjustment')}")

        agent_trace = []
        
        # ── Agent 1: Triage ──────────────────────────────────────────────
        t0 = time.time()
        triage_result = triage_agent.run(symptoms, vitals, age)
        agent_trace.append({"agent": "TriageAgent", "output": triage_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 2: Diagnosis ───────────────────────────────────────────
        t0 = time.time()
        diagnosis_result = diagnosis_agent.run(symptoms, vitals, age, triage_result, language=language)
        agent_trace.append({"agent": "DiagnosisAgent", "output": diagnosis_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 3: Routing ─────────────────────────────────────────────
        t0 = time.time()
        routing_result = routing_agent.run(triage_result, diagnosis_result, age)
        agent_trace.append({"agent": "RoutingAgent", "output": routing_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 4: Recommendation ──────────────────────────────────────
        t0 = time.time()
        recommendation_result = recommendation_agent.run(symptoms, vitals, age, triage_result, diagnosis_result, routing_result, language=language)
        agent_trace.append({"agent": "RecommendationAgent", "output": recommendation_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Logic ────────────────────────────────────────────────────────
        severity = triage_result.get("severity", "LOW")
        emergency_flag = (severity == "HIGH") or triage_result.get("emergency_flag", False)

        # Apply verification adjustments
        final_confidence = triage_result.get("confidence", 0)
        if verification_result:
            adj = verification_result.get("confidence_adjustment", 0)
            final_confidence = round(max(0.0, min(1.0, final_confidence + adj)), 2)
            sev_adj = verification_result.get("severity_adjustment", "none")
            sev_rank = {"LOW": 0, "MODERATE": 1, "HIGH": 2}
            rank_sev = {0: "LOW", 1: "MODERATE", 2: "HIGH"}
            current_rank = sev_rank.get(severity, 1)
            if sev_adj == "upgrade":
                severity = rank_sev[min(2, current_rank + 1)]
            elif sev_adj == "downgrade":
                severity = rank_sev[max(0, current_rank - 1)]
            emergency_flag = (severity == "HIGH") or triage_result.get("emergency_flag", False)
        
        case_payload = {
            "user_id": data.get("user_id", "DEMO_USER"),
            "symptoms": symptoms,
            "age": age,
            **vitals,
            **triage_result,
            "confidence": final_confidence,
            "triage_reason": triage_result.get("reason", triage_result.get("triage_reason", "AI Analysis")),
            **diagnosis_result,
            **routing_result,
            **recommendation_result,
            "emergency_flag": 1 if emergency_flag else 0,
        }
        
        # Defensive metrics
        hr = vitals.get("heart_rate", 70)
        est_sbp = max(80, 110 + (hr - 70) * 0.5) 
        case_payload["shock_index"] = round(hr / est_sbp, 2)
        
        case_id = save_case(case_payload)

        # ── Agent 5: Autonomous Scheduling ───────────────────────────────
        scheduling_result = None
        try:
            from agents.scheduling_agent import run as schedule_run
            from models.db import get_available_doctors
            from agents.bed_management_agent import check_and_reroute

            # Check bed availability and reroute if needed
            final_dept = check_and_reroute(dept)
            if final_dept != dept:
                dept = final_dept
                case_payload["department"] = dept

            doctors = get_available_doctors()
            scheduling_result = schedule_run(case_id, case_payload, doctors)
            agent_trace.append({
                "agent": "SchedulingAgent",
                "output": scheduling_result,
                "latency_ms": 0
            })
            print(f"[Triage] SchedulingAgent: {scheduling_result.get('doctor_name')} "
                  f"on {scheduling_result.get('scheduled_date')}")
        except Exception as sched_err:
            print(f"[Triage] SchedulingAgent error: {sched_err}")

        # ── Services (Guarded against console non-ASCII crashes) ─────────
        try:
            dept = str(routing_result.get("department", "Emergency"))
            if emergency_flag:
                announce_emergency(dept, case_id, severity)
                from services.sms_service import send_emergency_sms
                import threading
                threading.Thread(
                    target=send_emergency_sms,
                    args=(case_id, severity, dept, symptoms, age, vitals),
                    kwargs={"lat": lat, "lon": lon},
                    daemon=True
                ).start()
            else:
                announce_triage_complete(severity, dept)
        except Exception as alert_err:
            print(f"[Triage] Service background error: {alert_err}")

        # ── Response ─────────────────────────────────────────────────────
        response = {
            "case_id": case_id,
            "severity": severity,
            "score": triage_result.get("score", 0),
            "confidence": final_confidence,
            "emergency_flag": emergency_flag,
            "department": dept,
            "urgency": routing_result.get("urgency", "High"),
            "possible_conditions": diagnosis_result.get("possible_conditions", []),
            "triage_reason": case_payload["triage_reason"],
            "medications": recommendation_result.get("medications", []),
            "steps": recommendation_result.get("steps", []),
            "home_care": recommendation_result.get("home_care", []),
            "follow_up": recommendation_result.get("follow_up", ""),
            "agent_trace": agent_trace,
            "total_latency_ms": round((time.time() - start_time) * 1000),
            "verification": verification_result,
            "scheduling": scheduling_result,
        }
        return jsonify(response), 200

    except Exception as e:
        error_msg = traceback.format_exc()
        try:
            with open("triage_error.log", "a", encoding="utf-8") as f:
                f.write(f"\n[{time.ctime()}] {error_msg}\n")
        except:
            pass
        print(f"TRIAGE PIPELINE CRASH: {e}")
        return jsonify({"error": "Triage Pipeline Error", "detail": str(e)}), 500

@triage_bp.route("/triage/questions", methods=["POST"])
def get_verification_questions():
    """
    Step 1 of verified triage.
    POST { symptoms, age, temperature, spo2, heart_rate }
    Returns 3 AI-generated follow-up questions to verify symptoms.
    """
    data = request.get_json()
    if not data:
        return jsonify({"error": "No payload"}), 400

    symptoms = str(data.get("symptoms", "")).strip()
    if not symptoms:
        return jsonify({"error": "symptoms required"}), 400

    age    = int(data.get("age", 30))
    vitals = {
        "temperature": float(data.get("temperature", 36.5)),
        "spo2":        int(data.get("spo2", 98)),
        "heart_rate":  int(data.get("heart_rate", 70)),
    }

    from agents.verification_agent import generate_questions
    result = generate_questions(symptoms, vitals, age)
    return jsonify(result), 200


@triage_bp.route("/cases/<case_id>", methods=["GET"])
def get_single_case(case_id):
    case = get_case(case_id.upper())
    if not case:
        return jsonify({"error": "Case not found"}), 404
    return jsonify(case), 200
