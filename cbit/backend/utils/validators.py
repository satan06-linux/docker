from flask import jsonify


REQUIRED_TRIAGE_FIELDS = ["symptoms", "age", "temperature", "spo2", "heart_rate"]


def validate_triage_input(data: dict):
    """Returns (is_valid, error_response)"""
    if not data:
        return False, (jsonify({"error": "Request body is required"}), 400)

    for field in REQUIRED_TRIAGE_FIELDS:
        if field not in data:
            return False, (jsonify({"error": f"Missing required field: {field}"}), 400)

    try:
        age = int(data["age"])
        if not (0 < age < 130):
            return False, (jsonify({"error": "Age must be between 1 and 130"}), 400)
    except (ValueError, TypeError):
        return False, (jsonify({"error": "Age must be a number"}), 400)

    try:
        temp = float(data["temperature"])
        if not (30.0 <= temp <= 45.0):
            return False, (jsonify({"error": "Temperature must be between 30 and 45°C"}), 400)
    except (ValueError, TypeError):
        return False, (jsonify({"error": "Temperature must be a number"}), 400)

    try:
        spo2 = int(data["spo2"])
        if not (50 <= spo2 <= 100):
            return False, (jsonify({"error": "SpO2 must be between 50 and 100"}), 400)
    except (ValueError, TypeError):
        return False, (jsonify({"error": "SpO2 must be a number"}), 400)

    try:
        hr = int(data["heart_rate"])
        if not (20 <= hr <= 300):
            return False, (jsonify({"error": "Heart rate must be between 20 and 300 bpm"}), 400)
    except (ValueError, TypeError):
        return False, (jsonify({"error": "Heart rate must be a number"}), 400)

    symptoms = str(data["symptoms"]).strip()
    if len(symptoms) < 3:
        return False, (jsonify({"error": "Symptoms description is too short"}), 400)

    return True, None


def validate_feedback_input(data: dict):
    if not data:
        return False, (jsonify({"error": "Request body is required"}), 400)
    if "case_id" not in data:
        return False, (jsonify({"error": "case_id is required"}), 400)
    if "doctor_feedback" not in data:
        return False, (jsonify({"error": "doctor_feedback is required"}), 400)
    return True, None
