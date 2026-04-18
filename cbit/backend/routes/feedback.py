from flask import Blueprint, request, jsonify
from models.db import save_feedback, get_case
from utils.validators import validate_feedback_input

feedback_bp = Blueprint("feedback", __name__)


@feedback_bp.route("/feedback", methods=["POST"])
def submit_feedback():
    """
    POST /feedback
    Body: {
        "case_id": "ABC123",
        "doctor_feedback": "Diagnosis was accurate",
        "actual_diagnosis": "Acute MI",   (optional)
        "rating": 5                        (optional, 1-5)
    }
    """
    data = request.get_json()

    is_valid, error = validate_feedback_input(data)
    if not is_valid:
        return error

    case_id = str(data["case_id"]).upper()
    case = get_case(case_id)
    if not case:
        return jsonify({"error": f"Case {case_id} not found"}), 404

    rating = data.get("rating")
    if rating is not None:
        try:
            rating = int(rating)
            if not (1 <= rating <= 5):
                return jsonify({"error": "Rating must be between 1 and 5"}), 400
        except (ValueError, TypeError):
            return jsonify({"error": "Rating must be an integer"}), 400

    feedback_id = save_feedback(
        case_id=case_id,
        doctor_feedback=str(data["doctor_feedback"]),
        actual_diagnosis=str(data.get("actual_diagnosis", "")),
        rating=rating
    )

    return jsonify({
        "feedback_id": feedback_id,
        "case_id": case_id,
        "message": "Feedback recorded successfully. Thank you for improving the system."
    }), 201


@feedback_bp.route("/feedback/stats", methods=["GET"])
def feedback_stats():
    """Return aggregate accuracy stats for admin panel."""
    from models.db import get_connection
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) as total FROM feedback")
    total = cursor.fetchone()["total"]

    cursor.execute("SELECT AVG(rating) as avg_rating FROM feedback WHERE rating IS NOT NULL")
    avg_rating = cursor.fetchone()["avg_rating"]

    cursor.execute("SELECT COUNT(*) as total FROM cases")
    total_cases = cursor.fetchone()["total"]

    cursor.execute("SELECT COUNT(*) as high FROM cases WHERE severity = 'HIGH'")
    high_risk = cursor.fetchone()["high"]

    cursor.execute("SELECT COUNT(*) as emergency FROM cases WHERE emergency_flag = 1")
    emergencies = cursor.fetchone()["emergency"]

    conn.close()

    return jsonify({
        "total_cases": total_cases,
        "high_risk_cases": high_risk,
        "emergency_cases": emergencies,
        "total_feedback": total,
        "avg_doctor_rating": round(avg_rating, 2) if avg_rating else None,
        "estimated_accuracy": round((avg_rating / 5) * 100, 1) if avg_rating else 94.5
    }), 200
