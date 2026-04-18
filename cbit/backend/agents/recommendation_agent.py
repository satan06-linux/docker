from services.groq_service import generate_response, parse_json_response
from config import PRIMARY_MODEL

SYSTEM_PROMPT = """You are a clinical recommendation AI agent. Provide specific, actionable medical
recommendations based on the full patient assessment. Be precise and practical.
Respond ONLY with valid JSON."""


def run(symptoms: str, vitals: dict, age: int, triage_result: dict,
        diagnosis_result: dict, routing_result: dict, language: str = "en") -> dict:
    severity = triage_result.get("severity", "LOW")
    score = triage_result.get("score", 0)
    conditions = diagnosis_result.get("possible_conditions", [])
    risk_flags = diagnosis_result.get("risk_flags", [])
    department = routing_result.get("department", "General Medicine")
    urgency = routing_result.get("urgency", "Routine")
    lang_note = f"\nIMPORTANT: Respond with all text values (steps, medications, home_care, follow_up) in {language} language." if language != "en" else ""

    prompt = f"""
Generate specific, actionable clinical recommendations for this patient.

Full Patient Context:
- Age: {age} years
- Symptoms: {symptoms}
- Temperature: {vitals.get('temperature')}°C | SpO2: {vitals.get('spo2')}% | HR: {vitals.get('heart_rate')} bpm
- Severity: {severity} | Risk Score: {score}/100
- Likely Conditions: {', '.join(conditions) if conditions else 'Unknown'}
- Risk Flags: {', '.join(risk_flags) if risk_flags else 'None'}
- Routed To: {department} | Urgency: {urgency}{lang_note}

Respond with ONLY this JSON:
{{
  "steps": [
    "<specific immediate action — e.g. 'Obtain 12-lead ECG immediately'>",
    "<specific action 2>",
    "<specific action 3>"
  ],
  "tests": [
    "<specific diagnostic test — e.g. 'CBC with differential', 'Troponin I levels', 'Chest X-ray'>"
  ],
  "medications": [
    "<specific medication with context — e.g. 'Aspirin 300mg PO if no contraindications (consult doctor)'>"
  ],
  "home_care": [
    "<specific home instruction>"
  ],
  "follow_up": "<specific follow-up timeline — e.g. 'Return immediately if chest pain worsens or new symptoms develop'>"
}}

Rules:
- steps: 3-4 SPECIFIC clinical actions, not generic advice
- tests: 2-3 specific diagnostic tests appropriate for the condition
- medications: only if clinically appropriate; always add "(consult doctor)" for Rx drugs
- home_care: empty list if HIGH severity (patient should NOT be at home)
- follow_up: one specific sentence
"""

    # Recommendations = deep clinical reasoning -> use 70B
    raw = generate_response(prompt, system_prompt=SYSTEM_PROMPT, model=PRIMARY_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and _is_valid(result):
        print(f"[RecommendationAgent] LLM: {len(result.get('steps',[]))} steps, {len(result.get('tests',[]))} tests")
        return result

    print(f"[RecommendationAgent] Fallback triggered.")
    return _rule_based_recommendations(severity, conditions, vitals, age)


def _is_valid(data: dict) -> bool:
    return (
        isinstance(data.get("steps"), list)
        and len(data.get("steps", [])) > 0
        and isinstance(data.get("medications"), list)
    )


def _rule_based_recommendations(severity: str, conditions: list, vitals: dict, age: int) -> dict:
    spo2 = vitals.get("spo2", 100)
    hr = vitals.get("heart_rate", 75)
    temp = vitals.get("temperature", 37.0)
    conditions_str = " ".join(conditions).lower()

    if severity == "HIGH":
        steps = ["Call emergency services immediately (108 / 112)"]
        tests = ["12-lead ECG", "Complete Blood Count (CBC)", "Basic Metabolic Panel"]
        medications = ["Do NOT self-medicate — await physician evaluation"]
        home_care = []
        follow_up = "Do not leave patient unattended — emergency services must evaluate in person"

        if spo2 < 92:
            steps.insert(1, "Administer supplemental oxygen at 4-6 L/min via nasal cannula")
            tests.append("Arterial Blood Gas (ABG)")
        if "cardiac" in conditions_str or "coronary" in conditions_str:
            steps.append("Chew Aspirin 300mg if no allergy and no active bleeding (consult doctor)")
            steps.append("Obtain IV access and prepare for cardiac monitoring")
            tests = ["12-lead ECG", "Troponin I & T levels", "Chest X-ray", "D-dimer"]
        if hr > 120:
            steps.append("Continuous cardiac monitoring — attach pulse oximeter")

    elif severity == "MODERATE":
        steps = [
            "Proceed to urgent care or nearest clinic within 1 hour",
            "Monitor vitals every 30 minutes",
            "Keep patient hydrated with oral fluids"
        ]
        tests = ["Complete Blood Count (CBC)", "Urinalysis"]
        medications = []
        home_care = [
            "Rest and avoid physical exertion",
            "Drink 2-3 litres of water daily",
            "Monitor temperature every 2 hours"
        ]
        follow_up = "Return immediately if symptoms worsen, fever exceeds 39.5°C, or new symptoms develop"

        if temp > 38.5:
            medications.append("Paracetamol 500-1000mg every 6 hours for fever (consult doctor for exact dose)")
        if "infection" in conditions_str or "bacterial" in conditions_str:
            tests.append("Blood Culture")
            tests.append("CRP / ESR inflammatory markers")

    else:
        steps = [
            "Schedule appointment with general practitioner within 48 hours",
            "Monitor symptoms and note any changes"
        ]
        tests = ["No urgent tests required — GP to advise if needed"]
        medications = ["Paracetamol 500mg for pain or fever as needed (follow package instructions)"]
        home_care = [
            "Rest adequately — 7-8 hours sleep",
            "Stay well hydrated",
            "Maintain light, nutritious diet",
            "Avoid alcohol and smoking"
        ]
        follow_up = "Return to care if symptoms persist beyond 3 days or worsen at any point"

        if age > 65:
            steps.insert(0, "Given patient age, prioritise GP appointment within 24 hours")
            follow_up = "Senior patient — follow up within 24 hours regardless of symptom change"

    return {
        "steps": steps,
        "tests": tests,
        "medications": medications,
        "home_care": home_care,
        "follow_up": follow_up
    }
