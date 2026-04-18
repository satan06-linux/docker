from flask import Blueprint, request, jsonify
from services.sms_service import send_emergency_sms, is_configured, record_reply, get_reply_info
from models.db import get_case

sms_bp = Blueprint("sms", __name__)


@sms_bp.route("/sms/emergency", methods=["POST"])
def trigger_emergency_sms():
    data = request.get_json()
    if not data or "case_id" not in data:
        return jsonify({"error": "case_id required"}), 400

    case_id = str(data["case_id"]).upper()
    case = get_case(case_id)
    if not case:
        return jsonify({"error": f"Case {case_id} not found"}), 404
    if not case.get("emergency_flag"):
        return jsonify({"error": "Case is not flagged as emergency"}), 400

    vitals = {
        "spo2":        case.get("spo2"),
        "heart_rate":  case.get("heart_rate"),
        "temperature": case.get("temperature"),
    }
    result = send_emergency_sms(
        case_id    = case_id,
        severity   = case.get("severity", "HIGH"),
        department = case.get("department", "Emergency"),
        symptoms   = case.get("symptoms", ""),
        age        = case.get("age", 0),
        vitals     = vitals,
        lat        = data.get("lat"),
        lon        = data.get("lon"),
    )
    return jsonify(result), 200


@sms_bp.route("/sms/reply", methods=["POST"])
def receive_reply():
    """
    Twilio webhook — called when a hospital replies to the SMS.
    Accepts ANY reply: ok, yes, done, send details, on our way, etc.
    The moment any reply comes in, patient data is pushed to hospital portal.

    Twilio sends form-encoded: From, Body
    """
    from_number = request.form.get("From", "").strip()
    body        = request.form.get("Body", "").strip()

    if not from_number or not body:
        return _twiml(""), 200

    print(f"[SMS/Reply] From: {from_number} | Message: '{body}'")

    # Find which case this number is currently handling
    # We match by checking active escalation state
    from services.sms_service import _escalation_state, _reply_store, _escalation_lock, _reply_lock

    matched_case = None

    # Find the most recent active case that hasn't been replied to yet
    with _reply_lock:
        for case_id, info in _reply_store.items():
            if not info["replied"]:
                matched_case = case_id
                break  # Take the first unreplied active case

    if matched_case:
        record_reply(matched_case, from_number, body)
        return _twiml(
            f"Thank you. Patient details for Case #{matched_case} are now "
            f"visible on your hospital portal. Please assign a doctor immediately."
        ), 200

    return _twiml("Reply received. No active emergency case found."), 200


@sms_bp.route("/sms/patient-reply", methods=["POST"])
def patient_reply():
    """
    Twilio webhook for patient replies to appointment confirmations.
    Patient can text: RESCHEDULE #CASEID, CHANGE DOCTOR #CASEID, CANCEL #CASEID
    System handles the request and sends back confirmation.
    """
    from_number = request.form.get("From", "").strip()
    body        = request.form.get("Body", "").strip().upper()

    if not body:
        return _twiml(""), 200

    print(f"[SMS/Patient] From: {from_number} | Message: '{body}'")

    # Extract case ID from message e.g. "RESCHEDULE #ABC123" or "RESCHEDULE ABC123"
    import re
    case_match = re.search(r'#?([A-Z0-9]{6,8})', body)
    case_id    = case_match.group(1) if case_match else None

    if not case_id:
        return _twiml(
            "Sorry, we couldn't find your Case ID. "
            "Please reply with your Case ID e.g: RESCHEDULE #ABC123"
        ), 200

    from models.db import get_appointment_by_case, reschedule_appointment, get_available_doctors
    appt = get_appointment_by_case(case_id)

    if not appt:
        return _twiml(f"No active appointment found for Case #{case_id}."), 200

    if "CANCEL" in body:
        from models.db import get_connection
        conn = get_connection()
        conn.execute("UPDATE appointments SET status='CANCELLED' WHERE case_id=?", (case_id,))
        conn.execute("UPDATE doctors SET current_load=MAX(0,current_load-1) WHERE id=?",
                     (appt["doctor_id"],))
        conn.commit()
        conn.close()
        return _twiml(
            f"Your appointment for Case #{case_id} has been cancelled. "
            f"Please visit the hospital if your condition worsens."
        ), 200

    elif "CHANGE DOCTOR" in body or "CHANGEDOCTOR" in body:
        # Auto-assign next available doctor
        doctors = get_available_doctors()
        on_shift = [d for d in doctors if d.get("on_shift") and d["doctor_id"] != appt["doctor_id"]]
        if not on_shift:
            on_shift = [d for d in doctors if d["doctor_id"] != appt["doctor_id"]]
        if not on_shift:
            return _twiml("No other doctors available right now. Please call the hospital."), 200

        on_shift.sort(key=lambda x: x["current_load"])
        new_doc = on_shift[0]
        reschedule_appointment(case_id, new_doctor_id=new_doc["doctor_id"])
        return _twiml(
            f"Doctor changed for Case #{case_id}. "
            f"Your new doctor is {new_doc['full_name']} ({new_doc['specialty']}). "
            f"Appointment date remains {appt.get('scheduled_date', 'today')}."
        ), 200

    elif "RESCHEDULE" in body:
        # Extract a date if provided e.g. "RESCHEDULE #ABC123 2026-04-20"
        date_match = re.search(r'(\d{4}-\d{2}-\d{2})', body)
        if date_match:
            new_date = date_match.group(1)
            reschedule_appointment(case_id, new_date=new_date)
            return _twiml(
                f"Appointment for Case #{case_id} rescheduled to {new_date} "
                f"with {appt.get('doctor_name', 'your doctor')}. "
                f"Reply CHANGE DOCTOR #{case_id} to also change the doctor."
            ), 200
        else:
            return _twiml(
                f"Please include the new date. "
                f"Example: RESCHEDULE #{case_id} 2026-04-20"
            ), 200

    return _twiml(
        f"Hi! For Case #{case_id}, reply:\n"
        f"RESCHEDULE #{case_id} YYYY-MM-DD — to change date\n"
        f"CHANGE DOCTOR #{case_id} — to get another doctor\n"
        f"CANCEL #{case_id} — to cancel"
    ), 200



def reply_status(case_id):
    """Check if a hospital has replied for a given case."""
    info = get_reply_info(case_id.upper())
    return jsonify(info), 200


@sms_bp.route("/sms/status", methods=["GET"])
def sms_status():
    return jsonify({
        "configured": is_configured(),
        "provider":   "Twilio",
        "reply_mode": "Any reply accepted (ok, yes, done, send details, etc.)",
        "message":    "Ready" if is_configured() else "Add TWILIO_* vars to .env",
    }), 200


def _twiml(message: str) -> str:
    """Wrap a message in TwiML Response."""
    safe = message.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        f'<Response><Message>{safe}</Message></Response>'
    )
