"""
SOS Emergency Route
====================
Called when user taps the SOS button.
1. Creates an emergency triage case immediately
2. Gets nearest hospitals via OSM
3. Sends SMS with live location Google Maps link to nearest hospital
4. Returns case_id to frontend
"""

from flask import Blueprint, request, jsonify
from models.db import save_case, get_available_doctors
from agents import triage_agent, diagnosis_agent, routing_agent, recommendation_agent
from agents.scheduling_agent import run as schedule_run
from datetime import datetime
import time

sos_bp = Blueprint("sos", __name__)


@sos_bp.route("/sos", methods=["POST"])
def trigger_sos():
    start = time.time()
    data  = request.get_json() or {}

    lat      = data.get("lat")
    lon      = data.get("lon")
    age      = int(data.get("age", 30))
    symptoms = data.get("symptoms",
        "SOS EMERGENCY — Patient triggered emergency button. "
        "Immediate assistance required. Location shared."
    )
    vitals = {
        "temperature": float(data.get("temperature", 37.0)),
        "spo2":        int(data.get("spo2", 95)),
        "heart_rate":  int(data.get("heart_rate", 100)),
    }

    # ── Run triage pipeline (fast — use rules only for speed) ─────────
    triage_result         = triage_agent.run(symptoms, vitals, age)
    diagnosis_result      = diagnosis_agent.run(symptoms, vitals, age, triage_result)
    routing_result        = routing_agent.run(triage_result, diagnosis_result, age)
    recommendation_result = recommendation_agent.run(
        symptoms, vitals, age, triage_result, diagnosis_result, routing_result
    )

    # Force HIGH severity for SOS
    triage_result["severity"] = "HIGH"
    triage_result["score"]    = max(triage_result.get("score", 0), 85)

    dept = routing_result.get("department", "Emergency Room")

    case_payload = {
        "user_id":      data.get("user_id", "SOS_USER"),
        "symptoms":     symptoms,
        "age":          age,
        **vitals,
        **triage_result,
        "triage_reason": "SOS EMERGENCY — Patient-triggered alert",
        **diagnosis_result,
        **routing_result,
        **recommendation_result,
        "emergency_flag": 1,
        "shock_index":  round(vitals["heart_rate"] / max(80, 110 + (vitals["heart_rate"] - 70) * 0.5), 2),
    }

    case_id = save_case(case_payload)

    # ── Auto-schedule doctor ──────────────────────────────────────────
    try:
        doctors = get_available_doctors()
        schedule_run(case_id, case_payload, doctors)
    except Exception as e:
        print(f"[SOS] Scheduling error: {e}")

    # ── Build location message ────────────────────────────────────────
    location_text = ""
    maps_link     = ""
    if lat and lon:
        maps_link     = f"https://maps.google.com/?q={lat},{lon}"
        location_text = f"\nLive Location: {maps_link}"

    # ── Send SMS to ALL configured numbers simultaneously ─────────────
    try:
        import os
        from twilio.rest import Client
        from services.sms_service import blast_sms, get_all_alert_numbers
        sid   = os.getenv("TWILIO_ACCOUNT_SID", "")
        token = os.getenv("TWILIO_AUTH_TOKEN", "")
        frm   = os.getenv("TWILIO_FROM_NUMBER", "")

        if all([sid, token, frm]) and get_all_alert_numbers():
            client   = Client(sid, token)
            time_str = datetime.now().strftime("%H:%M")
            body = (
                f"[AHTA SOS ALERT] {time_str}\n"
                f"Case: #{case_id} | EMERGENCY\n"
                f"Patient triggered SOS button.\n"
                f"Vitals: SpO2={vitals['spo2']}% HR={vitals['heart_rate']}bpm\n"
                f"Dept: {dept}{location_text}\n"
                f"IMMEDIATE response required."
            )
            results = blast_sms(client, body)
            sent = [r for r in results if r["success"]]
            print(f"[SOS] Alert blasted to {len(sent)}/{len(results)} numbers for #{case_id}")

            # Also try nearest hospital via OSM
            if lat and lon:
                from services.sms_service import send_emergency_sms
                import threading
                threading.Thread(
                    target=send_emergency_sms,
                    args=(case_id, "HIGH", dept, symptoms, age, vitals),
                    kwargs={"lat": lat, "lon": lon},
                    daemon=True,
                ).start()
    except Exception as e:
        print(f"[SOS] SMS error: {e}")

    return jsonify({
        "case_id":    case_id,
        "severity":   "HIGH",
        "department": dept,
        "maps_link":  maps_link,
        "latency_ms": round((time.time() - start) * 1000),
        "message":    "SOS received. Emergency services notified.",
    }), 201
