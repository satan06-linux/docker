from flask import Blueprint, request, jsonify, send_file
from models.db import get_case
from services.pdf_service import generate_triage_pdf
import io

report_bp = Blueprint("report", __name__)


@report_bp.route("/report", methods=["POST"])
def generate_report():
    """
    POST /report
    Body: { "case_id": "ABC123" }
    Returns: PDF file download
    """
    data = request.get_json()
    if not data or "case_id" not in data:
        return jsonify({"error": "case_id is required"}), 400

    case_id = str(data["case_id"]).upper()
    case = get_case(case_id)

    if not case:
        return jsonify({"error": f"Case {case_id} not found"}), 404

    case["case_id"] = case_id

    try:
        pdf_bytes = generate_triage_pdf(case)
        return send_file(
            io.BytesIO(pdf_bytes),
            mimetype="application/pdf",
            as_attachment=True,
            download_name=f"triage_report_{case_id}.pdf"
        )
    except Exception as e:
        return jsonify({"error": f"PDF generation failed: {str(e)}"}), 500
