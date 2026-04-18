from services.groq_service import generate_response, parse_json_response
from config import FALLBACK_MODEL

SYSTEM_PROMPT = """You are a hospital routing AI agent. Based on triage severity and diagnosis,
route the patient to the correct department with appropriate urgency.
Respond ONLY with valid JSON. Be specific and actionable."""


def run(triage_result: dict, diagnosis_result: dict, age: int) -> dict:
    severity = triage_result.get("severity", "LOW")
    score = triage_result.get("score", 0)
    conditions = diagnosis_result.get("possible_conditions", [])
    risk_flags = diagnosis_result.get("risk_flags", [])

    prompt = f"""
You are a hospital routing system. Route this patient to the correct department.

Patient Assessment:
- Triage Severity: {severity} (Risk Score: {score}/100)
- Age: {age} years
- Possible Conditions: {', '.join(conditions) if conditions else 'Unknown'}
- Risk Flags: {', '.join(risk_flags) if risk_flags else 'None'}

Available departments:
Emergency Room (ER), ICU, Cardiology, Pulmonology, Neurology,
General Medicine, Pediatrics, Orthopedics, Gastroenterology, Urgent Care, Outpatient Clinic

Respond with ONLY this JSON (no extra text):
{{
  "department": "<single most appropriate department name>",
  "urgency": "<one of: Immediate | Within 1 hour | Within 4 hours | Routine>",
  "routing_reason": "<specific 1-sentence clinical reason>",
  "care_level": "<one of: Emergency | Inpatient | Outpatient>",
  "estimated_wait": "<e.g. 0-5 mins | 30-60 mins | 2-4 hours | Next available>"
}}
"""

    # Routing = fast structured decision -> use 8B
    raw = generate_response(prompt, system_prompt=SYSTEM_PROMPT, model=FALLBACK_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and _is_valid(result):
        print(f"[RoutingAgent] LLM: dept={result['department']} urgency={result['urgency']}")
        return result

    print(f"[RoutingAgent] Fallback triggered. raw={repr(raw)[:80] if raw else 'None'}")
    return _rule_based_routing(severity, conditions, age, score)


def _is_valid(data: dict) -> bool:
    return (
        isinstance(data.get("department"), str)
        and isinstance(data.get("urgency"), str)
        and data.get("urgency") in ["Immediate", "Within 1 hour", "Within 4 hours", "Routine"]
        and len(data.get("department", "")) > 0
    )


def _rule_based_routing(severity: str, conditions: list, age: int, score: int = 0) -> dict:
    conditions_str = " ".join(conditions).lower()

    if severity == "HIGH" or score >= 70:
        if any(k in conditions_str for k in ["cardiac", "coronary", "heart", "myocardial"]):
            return {
                "department": "Cardiology / Emergency Room",
                "urgency": "Immediate",
                "routing_reason": "Suspected acute cardiac event — requires immediate ECG and cardiac monitoring",
                "care_level": "Emergency",
                "estimated_wait": "0-5 mins"
            }
        if any(k in conditions_str for k in ["stroke", "neuro", "seizure", "brain"]):
            return {
                "department": "Neurology / Emergency Room",
                "urgency": "Immediate",
                "routing_reason": "Neurological emergency — time-critical intervention required",
                "care_level": "Emergency",
                "estimated_wait": "0-5 mins"
            }
        if any(k in conditions_str for k in ["pulmonary", "respiratory", "pneumonia", "asthma"]):
            return {
                "department": "Emergency Room",
                "urgency": "Immediate",
                "routing_reason": "Respiratory distress — oxygen therapy and monitoring required immediately",
                "care_level": "Emergency",
                "estimated_wait": "0-5 mins"
            }
        return {
            "department": "Emergency Room",
            "urgency": "Immediate",
            "routing_reason": "High-severity triage score — immediate emergency evaluation required",
            "care_level": "Emergency",
            "estimated_wait": "0-5 mins"
        }

    elif severity == "MODERATE" or score >= 40:
        if age < 12:
            return {
                "department": "Pediatrics",
                "urgency": "Within 1 hour",
                "routing_reason": "Pediatric patient with moderate symptoms requiring prompt evaluation",
                "care_level": "Inpatient",
                "estimated_wait": "30-60 mins"
            }
        if any(k in conditions_str for k in ["gastro", "abdominal", "appendicitis", "bowel"]):
            return {
                "department": "Gastroenterology",
                "urgency": "Within 1 hour",
                "routing_reason": "Gastrointestinal symptoms requiring timely clinical evaluation",
                "care_level": "Inpatient",
                "estimated_wait": "30-60 mins"
            }
        return {
            "department": "Urgent Care",
            "urgency": "Within 1 hour",
            "routing_reason": "Moderate severity — prompt medical attention needed to prevent deterioration",
            "care_level": "Inpatient",
            "estimated_wait": "30-60 mins"
        }

    else:
        if age < 12:
            return {
                "department": "Pediatrics",
                "urgency": "Routine",
                "routing_reason": "Routine pediatric consultation for non-urgent symptoms",
                "care_level": "Outpatient",
                "estimated_wait": "Next available"
            }
        return {
            "department": "General Medicine / Outpatient Clinic",
            "urgency": "Routine",
            "routing_reason": "Low-severity symptoms suitable for routine outpatient management",
            "care_level": "Outpatient",
            "estimated_wait": "2-4 hours"
        }
