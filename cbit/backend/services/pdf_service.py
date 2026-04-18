from fpdf import FPDF
from datetime import datetime


class TriageReportPDF(FPDF):
    def header(self):
        self.set_fill_color(2, 6, 23)
        self.rect(0, 0, 210, 30, "F")
        self.set_font("Helvetica", "B", 18)
        self.set_text_color(14, 165, 233)
        self.cell(0, 15, "AHTA - Agentic Healthcare Triage Assistant", new_x="LMARGIN", new_y="NEXT", align="C")
        self.set_font("Helvetica", "", 9)
        self.set_text_color(150, 150, 150)
        self.cell(0, 8, "AI-Powered Patient Triage Report  |  Confidential", new_x="LMARGIN", new_y="NEXT", align="C")
        self.ln(4)

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(150, 150, 150)
        self.cell(
            0, 10,
            f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}  |  Page {self.page_no()}",
            align="C"
        )

    def section_title(self, title: str):
        self.ln(4)
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(14, 165, 233)
        self.cell(0, 8, f"  {title}", new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(14, 165, 233)
        self.set_line_width(0.4)
        self.line(10, self.get_y(), 200, self.get_y())
        self.ln(3)

    def key_value(self, key: str, value: str, color=None):
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(200, 200, 200)
        # Print key on its own line, then value indented
        self.cell(0, 7, f"{key}:", new_x="LMARGIN", new_y="NEXT")
        self.set_font("Helvetica", "", 10)
        if color:
            self.set_text_color(*color)
        else:
            self.set_text_color(255, 255, 255)
        self.cell(10, 7, "")  # indent
        self.multi_cell(0, 7, str(value))
        self.set_text_color(200, 200, 200)

    def bullet_list(self, items: list):
        self.set_font("Helvetica", "", 10)
        self.set_text_color(220, 220, 220)
        for item in items:
            self.set_x(self.l_margin + 8)
            self.cell(5, 7, "-")
            self.multi_cell(0, 7, str(item))
        self.ln(2)


def generate_triage_pdf(case_data: dict) -> bytes:
    """Generate a PDF report for a triage case. Returns bytes."""
    pdf = TriageReportPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    severity = case_data.get("severity", "UNKNOWN")
    severity_colors = {
        "HIGH": (239, 68, 68),
        "MODERATE": (249, 115, 22),
        "LOW": (34, 197, 94),
    }
    sev_color = severity_colors.get(severity, (200, 200, 200))

    # Case Info
    pdf.section_title("Case Information")
    pdf.key_value("Case ID", case_data.get("case_id", "N/A"))
    pdf.key_value("Timestamp", case_data.get("timestamp", datetime.utcnow().isoformat()))
    pdf.key_value(
        "Emergency",
        "YES - CALL 108 IMMEDIATELY" if case_data.get("emergency_flag") else "No",
        color=(239, 68, 68) if case_data.get("emergency_flag") else (34, 197, 94)
    )

    # Patient Vitals
    pdf.section_title("Patient Vitals")
    pdf.key_value("Age", f"{case_data.get('age', 'N/A')} years")
    pdf.key_value("Temperature", f"{case_data.get('temperature', 'N/A')} deg C")
    pdf.key_value("SpO2", f"{case_data.get('spo2', 'N/A')} %")
    pdf.key_value("Heart Rate", f"{case_data.get('heart_rate', 'N/A')} bpm")
    pdf.key_value("Symptoms", case_data.get("symptoms", "N/A"))

    # Triage Result
    pdf.section_title("AI Triage Assessment")
    pdf.key_value("Severity Level", severity, color=sev_color)
    pdf.key_value("Risk Score", f"{case_data.get('score', 0)} / 100")
    pdf.key_value("AI Confidence", f"{int(float(case_data.get('confidence', 0)) * 100)}%")
    pdf.key_value("Triage Reason", case_data.get("triage_reason", "N/A"))

    # Hospital Status & Routing
    pdf.section_title("Hospital Status & Routing")
    pdf.key_value("Target Department", case_data.get("department", "N/A"))
    pdf.key_value("Urgency Level", case_data.get("urgency", "N/A"))
    pdf.key_value("Care Level", case_data.get("care_level", "Standard"))
    pdf.key_value("Est. Wait Time", case_data.get("estimated_wait", "N/A"))
    pdf.key_value("Routing Logic", case_data.get("routing_reason", "N/A"))

    # Clinical Metrics
    if case_data.get("shock_index"):
        pdf.section_title("Clinical Insights")
        si = float(case_data.get("shock_index"))
        status = "CRITICAL (Shock likely)" if si > 0.9 else "Normal"
        pdf.key_value("Shock Index (HR/SBP)", f"{si:.2f} — {status}", 
                      color=(239, 68, 68) if si > 0.9 else (34, 197, 94))

    # Diagnosis
    pdf.section_title("Differential Diagnosis")
    conditions = case_data.get("possible_conditions", [])
    risk_flags = case_data.get("risk_flags", [])
    if conditions:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(200, 200, 200)
        pdf.cell(0, 7, "Possible Conditions:", new_x="LMARGIN", new_y="NEXT")
        pdf.bullet_list(conditions)
    if risk_flags:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(239, 68, 68)
        pdf.cell(0, 7, "Risk Flags:", new_x="LMARGIN", new_y="NEXT")
        pdf.set_text_color(200, 200, 200)
        pdf.bullet_list(risk_flags)

    # Recommendations
    pdf.section_title("Recommendations")
    steps = case_data.get("steps", [])
    meds = case_data.get("medications", [])
    home_care = case_data.get("home_care", [])
    if case_data.get("follow_up"):
        pdf.key_value("Follow-up Instructions", case_data.get("follow_up"))
    
    if steps:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(200, 200, 200)
        pdf.cell(0, 7, "Immediate Clinical Steps:", new_x="LMARGIN", new_y="NEXT")
        pdf.bullet_list(steps)
    if meds:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(200, 200, 200)
        pdf.cell(0, 7, "Suggested Medications:", new_x="LMARGIN", new_y="NEXT")
        pdf.bullet_list(meds)
    if home_care:
        pdf.set_font("Helvetica", "B", 10)
        pdf.set_text_color(200, 200, 200)
        pdf.cell(0, 7, "Home Care & Monitoring:", new_x="LMARGIN", new_y="NEXT")
        pdf.bullet_list(home_care)

    # Disclaimer
    pdf.ln(6)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(120, 120, 120)
    pdf.multi_cell(
        0, 5,
        "DISCLAIMER: This report is generated by an AI triage system and is intended to assist "
        "medical professionals. It does not replace clinical judgment. Always consult a qualified "
        "healthcare provider for diagnosis and treatment."
    )

    return bytes(pdf.output())
