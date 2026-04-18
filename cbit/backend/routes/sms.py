from flask import Blueprint, request, jsonify
from services.sms_service import send_emergency_sms, is_configured, acknowledge_case, get_ack_info
from models.db import get_case

sms_bp = Blueprint("sms", __name__)


@sms_bp.route("/sms/emergency", methods=["POST"])
def trigger_emergency_sms():
    data = request.get_json()
    if not data or "case_id" not in data:
        return jsonify({"error": "case_id required"}), 400

    case_id = str(data["case_id"]).upper()
    case    = get_case(case_id)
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
    return jsonify(result), 200 if result.get("success") or result.get("simulated") else 500


@sms_bp.route("/sms/ack", methods=["POST"])
def receive_ack():
    """
    Twilio webhook — called when a hospital replies to the SMS.
    Twilio sends form data: From, Body
    Hospital should reply: ACK #CASE123
    """
    from_number = request.form.get("From", "")
    body        = request.form.get("Body", "").strip().upper()

    # Parse "ACK #ABC123" or "ACK ABC123"
    if body.startswith("ACK"):
        parts   = body.replace("#", "").split()
        case_id = parts[1] if len(parts) >= 2 else None
        if case_id:
            acknowledged = acknowledge_case(case_id, from_number)
            print(f"[SMS/ACK] {from_number} -> #{case_id} | acknowledged={acknowledged}")
            # Twilio expects TwiML response
            return (
                '<?xml version="1.0" encoding="UTF-8"?>'
                '<Response><Message>✅ ACK received for case #'
                + case_id +
                '. Emergency team notified. Thank you.</Message></Response>'
            ), 200, {"Content-Type": "text/xml"}

    # Unknown message
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<Response></Response>'
    ), 200, {"Content-Type": "text/xml"}


@sms_bp.route("/sms/ack/<case_id>", methods=["GET"])
def check_ack(case_id):
    """Frontend polls this to check if a hospital has acknowledged."""
    info = get_ack_info(case_id.upper())
    return jsonify(info), 200


@sms_bp.route("/sms/status", methods=["GET"])
def sms_status():
    return jsonify({
        "configured":   is_configured(),
        "provider":     "Twilio",
        "ack_timeout":  f"{int(__import__('os').getenv('SMS_ACK_TIMEOUT_MINUTES', 3))} minutes",
        "message":      "Ready" if is_configured() else "Add TWILIO_* vars to .env",
    }), 200
