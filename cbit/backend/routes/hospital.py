from flask import Blueprint, request, jsonify
from models.db import (
    get_case, get_available_doctors, get_patient_history, 
    create_appointment, get_doctor_queue, get_connection
)
from datetime import datetime

hospital_bp = Blueprint("hospital", __name__)

@hospital_bp.route("/hospital/doctors", methods=["GET"])
def doctors():
    return jsonify(get_available_doctors()), 200

@hospital_bp.route("/hospital/check-in", methods=["POST"])
def check_in():
    """
    Scenario 1: Patient Arrival & Smart Assignment
    Inputs: case_id, user_id
    """
    data = request.get_json()
    case_id = data.get("case_id")
    user_id = data.get("user_id")

    if not case_id or not user_id:
        return jsonify({"error": "Missing case_id or user_id"}), 400

    # 1. Fetch case details
    case = get_case(case_id.upper())
    if not case:
        return jsonify({"error": "Case not found"}), 404

    # 2. Check clinical priority
    severity = case.get("severity", "LOW")
    priority = 3
    if severity == "HIGH":     priority = 1
    elif severity == "MODERATE": priority = 2

    # 3. Calculate Clinical Indicators for "More Good" logic
    # Shock Index = HR / Systolic BP (Est)
    hr = case.get("heart_rate", 75)
    est_sbp = 110 + (hr - 70) * 0.5 # Simplified estimation
    shock_index = round(hr / est_sbp, 2)
    
    is_critical_shock = shock_index > 0.9

    # 4. Assignment Logic (Old vs New Patient)
    history = get_patient_history(user_id)
    assigned_doctor_id = None
    
    if history:
        # Old patient: prefer the old doctor
        assigned_doctor_id = history["doctor_id"]
        assignment_info = f"Old patient - Assigned to previous doctor: {history['doctor_name']}"
    else:
        # New patient: assign least busy doctor
        doctors_list = get_available_doctors()
        # Sort by load
        doctors_list.sort(key=lambda x: x["current_load"])
        assigned_doctor_id = doctors_list[0]["doctor_id"]
        assignment_info = f"New patient - Assigned to available doctor: {doctors_list[0]['full_name']}"

    # 5. Create Appointment with Preemption
    appt_id = create_appointment(case_id, user_id, assigned_doctor_id, priority)

    return jsonify({
        "status": "success",
        "case_id": case_id,
        "appointment_id": appt_id,
        "doctor_id": assigned_doctor_id,
        "assignment_info": assignment_info,
        "shock_index": shock_index,
        "is_critical_shock": is_critical_shock,
        "priority": priority
    }), 201

@hospital_bp.route("/hospital/queue/<doctor_id>", methods=["GET"])
def queue(doctor_id):
    return jsonify(get_doctor_queue(doctor_id)), 200

@hospital_bp.route("/hospital/global-stats", methods=["GET"])
def stats():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as total FROM appointments WHERE status = 'SCHEDULED'")
    scheduled = cursor.fetchone()["total"]
    cursor.execute("SELECT COUNT(*) as total FROM appointments WHERE status = 'RESCHEDULED'")
    rescheduled = cursor.fetchone()["total"]
    cursor.execute("SELECT COUNT(*) as total FROM cases WHERE severity = 'HIGH'")
    critical = cursor.fetchone()["total"]
    conn.close()
    
    return jsonify({
        "active_appointments": scheduled,
        "emergency_pushbacks": rescheduled,
        "critical_cases": critical
    }), 200
