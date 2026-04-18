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

        agent_trace = []
        
        # ── Agent 1: Triage ──────────────────────────────────────────────
        t0 = time.time()
        triage_result = triage_agent.run(symptoms, vitals, age)
        agent_trace.append({"agent": "TriageAgent", "output": triage_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 2: Diagnosis ───────────────────────────────────────────
        t0 = time.time()
        diagnosis_result = diagnosis_agent.run(symptoms, vitals, age, triage_result)
        agent_trace.append({"agent": "DiagnosisAgent", "output": diagnosis_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 3: Routing ─────────────────────────────────────────────
        t0 = time.time()
        routing_result = routing_agent.run(triage_result, diagnosis_result, age)
        agent_trace.append({"agent": "RoutingAgent", "output": routing_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Agent 4: Recommendation ──────────────────────────────────────
        t0 = time.time()
        recommendation_result = recommendation_agent.run(symptoms, vitals, age, triage_result, diagnosis_result, routing_result)
        agent_trace.append({"agent": "RecommendationAgent", "output": recommendation_result, "latency_ms": round((time.time() - t0) * 1000)})

        # ── Logic ────────────────────────────────────────────────────────
        severity = triage_result.get("severity", "LOW")
        emergency_flag = (severity == "HIGH") or triage_result.get("emergency_flag", False)
        
        case_payload = {
            "user_id": data.get("user_id", "DEMO_USER"),
            "symptoms": symptoms,
            "age": age,
            **vitals,
            **triage_result,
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
            "confidence": triage_result.get("confidence", 0),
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
            "total_latency_ms": round((time.time() - start_time) * 1000)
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

@triage_bp.route("/cases/<case_id>", methods=["GET"])
def get_single_case(case_id):
    case = get_case(case_id.upper())
    if not case:
        return jsonify({"error": "Case not found"}), 404
    return jsonify(case), 200
