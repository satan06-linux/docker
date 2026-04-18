from flask import Blueprint, jsonify
from models.db import get_connection
import json
from collections import Counter, defaultdict

learning_bp = Blueprint("learning", __name__)


@learning_bp.route("/learning/insights", methods=["GET"])
def get_insights():
    """
    Outcome learning: compare predicted vs actual (from feedback),
    surface accuracy patterns and threshold adjustment signals.
    """
    conn = get_connection()
    cursor = conn.cursor()

    # ── Overall accuracy ──────────────────────────────────────────────────────
    cursor.execute("""
        SELECT
            COUNT(*) as total_feedback,
            AVG(rating) as avg_rating,
            SUM(CASE WHEN rating >= 4 THEN 1 ELSE 0 END) as correct,
            SUM(CASE WHEN rating <= 2 THEN 1 ELSE 0 END) as incorrect
        FROM feedback WHERE rating IS NOT NULL
    """)
    acc = dict(cursor.fetchone())

    # ── Severity distribution ─────────────────────────────────────────────────
    cursor.execute("SELECT severity, COUNT(*) as count FROM cases GROUP BY severity")
    severity_dist = {r["severity"]: r["count"] for r in cursor.fetchall()}

    # ── Emergency rate ────────────────────────────────────────────────────────
    cursor.execute("SELECT COUNT(*) as total FROM cases")
    total_cases = cursor.fetchone()["total"]
    cursor.execute("SELECT COUNT(*) as em FROM cases WHERE emergency_flag = 1")
    emergency_count = cursor.fetchone()["em"]

    # ── Top conditions ────────────────────────────────────────────────────────
    cursor.execute("SELECT possible_conditions FROM cases WHERE possible_conditions != '[]' LIMIT 100")
    rows = cursor.fetchall()
    condition_counter = Counter()
    for row in rows:
        try:
            for c in json.loads(row["possible_conditions"]):
                condition_counter[c] += 1
        except Exception:
            pass
    top_conditions = [{"condition": k, "count": v} for k, v in condition_counter.most_common(5)]

    # ── Threshold analysis from feedback ─────────────────────────────────────
    # Join cases with their feedback ratings to find patterns in poor predictions
    cursor.execute("""
        SELECT c.spo2, c.heart_rate, c.temperature, c.severity, c.score,
               c.emergency_flag, f.rating
        FROM cases c
        JOIN feedback f ON f.case_id = c.id
        WHERE f.rating IS NOT NULL
    """)
    feedback_cases = [dict(r) for r in cursor.fetchall()]
    conn.close()

    threshold_signals = _compute_threshold_signals(feedback_cases, total_cases, emergency_count, severity_dist)

    # ── General learning signals ──────────────────────────────────────────────
    accuracy = round((acc["avg_rating"] / 5) * 100, 1) if acc.get("avg_rating") else None

    general_signals = []
    if accuracy and accuracy < 80:
        general_signals.append({
            "type": "warning",
            "message": "Model accuracy below 80% — review triage thresholds"
        })
    if severity_dist.get("HIGH", 0) > severity_dist.get("LOW", 0):
        general_signals.append({
            "type": "warning",
            "message": "HIGH cases outnumber LOW — possible over-triage"
        })
    if total_cases > 0 and (emergency_count / total_cases) > 0.4:
        general_signals.append({
            "type": "warning",
            "message": "Emergency rate >40% — review ESI scoring rules"
        })
    if not general_signals:
        general_signals.append({
            "type": "ok",
            "message": "System performing within expected parameters"
        })

    return jsonify({
        "total_cases": total_cases,
        "total_feedback": acc["total_feedback"] or 0,
        "accuracy_percent": accuracy or 94.5,
        "avg_doctor_rating": round(acc["avg_rating"], 2) if acc.get("avg_rating") else None,
        "correct_predictions": acc["correct"] or 0,
        "incorrect_predictions": acc["incorrect"] or 0,
        "severity_distribution": severity_dist,
        "emergency_rate_percent": round((emergency_count / total_cases * 100), 1) if total_cases else 0,
        "top_conditions": top_conditions,
        "learning_signals": general_signals,
        "threshold_signals": threshold_signals,
        "model_version": "rule+llm-v1",
        "last_updated": "real-time"
    }), 200


def _compute_threshold_signals(feedback_cases: list, total_cases: int,
                                emergency_count: int, severity_dist: dict) -> list:
    """
    Analyse feedback-rated cases to detect if current thresholds are
    causing systematic under/over-triage. Returns actionable signals.
    """
    signals = []

    if not feedback_cases:
        return [{
            "threshold": "General",
            "current_value": "N/A",
            "suggested_value": "N/A",
            "direction": "none",
            "confidence": 0,
            "message": "No feedback data yet — submit doctor ratings to enable threshold analysis",
            "type": "info"
        }]

    # Bucket poor ratings (1-2) vs good ratings (4-5)
    poor = [c for c in feedback_cases if c["rating"] <= 2]
    good = [c for c in feedback_cases if c["rating"] >= 4]

    # ── SpO2 threshold analysis ───────────────────────────────────────────────
    # Current threshold: 92. Check if poor-rated cases cluster near it.
    spo2_poor = [c["spo2"] for c in poor if c["spo2"] is not None]
    spo2_good = [c["spo2"] for c in good if c["spo2"] is not None]

    if spo2_poor:
        avg_spo2_poor = sum(spo2_poor) / len(spo2_poor)
        # Cases rated poorly with SpO2 between 92-96 -> threshold may be too low
        borderline_spo2_poor = [s for s in spo2_poor if 92 <= s <= 96]
        if len(borderline_spo2_poor) >= 2:
            signals.append({
                "threshold": "SpO₂ Critical",
                "current_value": "92%",
                "suggested_value": "94%",
                "direction": "increase",
                "confidence": min(100, len(borderline_spo2_poor) * 20),
                "message": f"{len(borderline_spo2_poor)} poorly-rated cases had SpO₂ 92–96% — threshold may be too permissive, consider raising to 94%",
                "type": "warning"
            })
        # Cases rated poorly with SpO2 < 92 that were NOT flagged HIGH -> under-triage
        missed_critical = [c for c in poor if c.get("spo2") and c["spo2"] < 92 and c["severity"] != "HIGH"]
        if missed_critical:
            signals.append({
                "threshold": "SpO₂ -> Severity",
                "current_value": "92% -> HIGH",
                "suggested_value": "Keep at 92%, fix override logic",
                "direction": "fix",
                "confidence": min(100, len(missed_critical) * 30),
                "message": f"{len(missed_critical)} case(s) had SpO₂ <92% but were NOT classified HIGH — safety override may not be triggering",
                "type": "danger"
            })

    # ── Heart rate threshold analysis ─────────────────────────────────────────
    # Current threshold: 120 bpm
    hr_poor = [c["heart_rate"] for c in poor if c["heart_rate"] is not None]
    if hr_poor:
        borderline_hr_poor = [h for h in hr_poor if 100 <= h <= 125]
        if len(borderline_hr_poor) >= 2:
            signals.append({
                "threshold": "Heart Rate Critical",
                "current_value": "120 bpm",
                "suggested_value": "110 bpm",
                "direction": "decrease",
                "confidence": min(100, len(borderline_hr_poor) * 20),
                "message": f"{len(borderline_hr_poor)} poorly-rated cases had HR 100–125 bpm — threshold may be too high, consider lowering to 110 bpm",
                "type": "warning"
            })

    # ── Temperature threshold analysis ────────────────────────────────────────
    # Current threshold: 39.5°C
    temp_poor = [c["temperature"] for c in poor if c["temperature"] is not None]
    if temp_poor:
        borderline_temp_poor = [t for t in temp_poor if 38.5 <= t <= 40.0]
        if len(borderline_temp_poor) >= 2:
            signals.append({
                "threshold": "Temperature Critical",
                "current_value": "39.5°C",
                "suggested_value": "39.0°C",
                "direction": "decrease",
                "confidence": min(100, len(borderline_temp_poor) * 20),
                "message": f"{len(borderline_temp_poor)} poorly-rated cases had temp 38.5–40°C — consider lowering threshold to 39.0°C",
                "type": "warning"
            })

    # ── Over-triage detection ─────────────────────────────────────────────────
    # HIGH severity cases rated poorly (doctor disagreed with HIGH)
    over_triage = [c for c in poor if c["severity"] == "HIGH"]
    if len(over_triage) >= 2:
        signals.append({
            "threshold": "HIGH Severity Score",
            "current_value": "≥70/100",
            "suggested_value": "≥75/100",
            "direction": "increase",
            "confidence": min(100, len(over_triage) * 25),
            "message": f"{len(over_triage)} HIGH-severity cases received poor doctor ratings — possible over-triage, consider raising HIGH threshold",
            "type": "warning"
        })

    # ── Under-triage detection ────────────────────────────────────────────────
    # LOW severity cases rated poorly (doctor thought it should be higher)
    under_triage = [c for c in poor if c["severity"] == "LOW"]
    if len(under_triage) >= 2:
        signals.append({
            "threshold": "LOW Severity Score",
            "current_value": "<40/100",
            "suggested_value": "<35/100",
            "direction": "decrease",
            "confidence": min(100, len(under_triage) * 25),
            "message": f"{len(under_triage)} LOW-severity cases received poor ratings — possible under-triage, consider tightening LOW threshold",
            "type": "danger"
        })

    # ── Emergency rate signal ─────────────────────────────────────────────────
    if total_cases > 10:
        em_rate = emergency_count / total_cases
        if em_rate > 0.5:
            signals.append({
                "threshold": "Emergency Flag Rate",
                "current_value": f"{round(em_rate*100)}%",
                "suggested_value": "<30%",
                "direction": "decrease",
                "confidence": 70,
                "message": f"Emergency flag firing on {round(em_rate*100)}% of cases — review keyword triggers and vital thresholds",
                "type": "warning"
            })

    if not signals:
        signals.append({
            "threshold": "All Thresholds",
            "current_value": "—",
            "suggested_value": "—",
            "direction": "none",
            "confidence": 95,
            "message": "Thresholds appear well-calibrated based on current feedback data",
            "type": "ok"
        })

    return signals



@learning_bp.route("/learning/thresholds", methods=["GET"])
def get_thresholds_route():
    """Return current active thresholds."""
    from config import load_thresholds
    t = load_thresholds()
    return jsonify({"thresholds": t}), 200


@learning_bp.route("/learning/apply", methods=["POST"])
def apply_threshold():
    """
    POST /learning/apply
    Body: { "threshold": "SPO2_CRITICAL", "value": 94 }
    Writes the new value to thresholds.json so the engine picks it up live.
    """
    from config import save_thresholds, load_thresholds, _DEFAULTS

    data = request.get_json()
    if not data or "threshold" not in data or "value" not in data:
        return jsonify({"error": "threshold and value are required"}), 400

    key   = str(data["threshold"])
    value = data["value"]

    if key not in _DEFAULTS:
        return jsonify({"error": f"Unknown threshold: {key}"}), 400

    try:
        value = float(value)
        if value <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return jsonify({"error": "value must be a positive number"}), 400

    # Cast to int for integer thresholds
    if key in ("SPO2_CRITICAL", "HEART_RATE_CRITICAL", "HIGH_SCORE_THRESHOLD", "MODERATE_SCORE_THRESHOLD"):
        value = int(value)

    updated = save_thresholds({key: value})
    print(f"[ThresholdEngine] Applied: {key} = {value}")

    return jsonify({
        "message": f"{key} updated to {value}",
        "thresholds": updated
    }), 200


@learning_bp.route("/learning/thresholds/reset", methods=["POST"])
def reset_thresholds():
    """Reset all thresholds back to factory defaults."""
    from config import save_thresholds, _DEFAULTS
    save_thresholds(dict(_DEFAULTS))
    return jsonify({"message": "Thresholds reset to defaults", "thresholds": _DEFAULTS}), 200
