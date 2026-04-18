from services.groq_service import generate_response, parse_json_response
from config import PRIMARY_MODEL

SYSTEM_PROMPT = """You are a clinical diagnosis AI agent. Based on patient symptoms, vitals, and triage severity,
generate a differential diagnosis. Respond ONLY with valid JSON."""


def run(symptoms: str, vitals: dict, age: int, triage_result: dict, language: str = "en") -> dict:
    """
    Diagnosis Agent: Generate possible conditions and risk flags.
    Takes triage output as context for better reasoning.
    """
    severity = triage_result.get("severity", "UNKNOWN")
    triage_reason = triage_result.get("reason", "")
    lang_note = f"\nIMPORTANT: Respond with all text values in {language} language." if language != "en" else ""

    prompt = f"""
You are performing differential diagnosis for a patient.

Patient Data:
- Age: {age} years
- Symptoms: {symptoms}
- Temperature: {vitals.get('temperature')}°C
- SpO2: {vitals.get('spo2')}%
- Heart Rate: {vitals.get('heart_rate')} bpm
- Triage Severity: {severity}
- Triage Reason: {triage_reason}{lang_note}

Respond with ONLY this JSON:
{{
  "possible_conditions": [
    "<most likely condition>",
    "<second possibility>",
    "<third possibility>"
  ],
  "risk_flags": [
    "<any red flag symptom or vital sign that needs immediate attention>"
  ]
}}

Rules:
- List 2-4 possible conditions, most likely first
- Risk flags should be specific clinical concerns (e.g., "SpO2 below 92% indicates hypoxia")
- If LOW severity, risk_flags can be empty
"""

    # Diagnosis = clinical reasoning -> use 70B
    raw = generate_response(prompt, system_prompt=SYSTEM_PROMPT, model=PRIMARY_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and _is_valid(result):
        return result

    return _rule_based_diagnosis(symptoms, vitals, severity)


def _is_valid(data: dict) -> bool:
    return (
        isinstance(data.get("possible_conditions"), list)
        and isinstance(data.get("risk_flags"), list)
        and len(data.get("possible_conditions", [])) > 0
    )


def _rule_based_diagnosis(symptoms: str, vitals: dict, severity: str) -> dict:
    """Fallback diagnosis based on keyword matching."""
    symptoms_lower = symptoms.lower()
    conditions = []
    risk_flags = []

    spo2 = vitals.get("spo2", 100)
    hr = vitals.get("heart_rate", 75)
    temp = vitals.get("temperature", 37.0)

    if "chest pain" in symptoms_lower:
        conditions = ["Acute Coronary Syndrome", "Pulmonary Embolism", "Costochondritis"]
        risk_flags.append("Chest pain requires immediate cardiac evaluation")
    elif "fever" in symptoms_lower or temp > 38.5:
        conditions = ["Viral Infection", "Bacterial Infection", "Influenza"]
        if temp > 39.5:
            risk_flags.append(f"High fever ({temp}°C) may indicate serious infection")
    elif "headache" in symptoms_lower:
        conditions = ["Tension Headache", "Migraine", "Hypertensive Headache"]
    elif "shortness of breath" in symptoms_lower or "difficulty breathing" in symptoms_lower:
        conditions = ["Asthma Exacerbation", "Pneumonia", "Anxiety/Panic Attack"]
        risk_flags.append("Respiratory distress requires urgent evaluation")
    elif "vomiting" in symptoms_lower or "nausea" in symptoms_lower:
        conditions = ["Gastroenteritis", "Food Poisoning", "Appendicitis"]
    else:
        conditions = ["Unspecified Illness", "Viral Syndrome", "Stress-related Condition"]

    if spo2 < 92:
        risk_flags.append(f"SpO2 {spo2}% — hypoxia risk, oxygen therapy may be needed")
    if hr > 120:
        risk_flags.append(f"Tachycardia ({hr} bpm) — cardiac monitoring recommended")

    return {
        "possible_conditions": conditions,
        "risk_flags": risk_flags
    }
