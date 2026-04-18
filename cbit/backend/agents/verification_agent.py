"""
Symptom Verification Agent
===========================
Generates targeted follow-up questions based on reported symptoms and vitals.
Analyses patient answers to compute a credibility score (0.0 - 1.0).

Credibility score affects the final triage confidence:
  - Consistent answers  → confidence boosted up to +0.10
  - Vague/contradictory → confidence reduced up to -0.15
  - Clearly fabricated  → severity may be downgraded one level

This is NOT about catching liars — it's about distinguishing:
  1. Patients who genuinely have the symptoms they described
  2. Patients who may be exaggerating (over-triage risk)
  3. Patients who may be downplaying (under-triage risk — more dangerous)
"""

from services.groq_service import generate_response, parse_json_response
from config import FALLBACK_MODEL

QUESTION_PROMPT = """You are a clinical triage assistant performing a brief symptom verification interview.

Patient reported:
- Symptoms: {symptoms}
- Age: {age}
- Temperature: {temperature}°C
- SpO2: {spo2}%
- Heart Rate: {heart_rate} bpm

Generate exactly 3 short, specific follow-up questions to verify the reported symptoms are genuine and consistent.

Rules:
- Questions must be directly tied to the specific symptoms reported
- Each question should have 2-4 short answer options (not yes/no only)
- Questions should help distinguish real vs exaggerated symptoms
- Keep questions simple — patient may be unwell
- Do NOT ask about vitals (we already have them)

Respond ONLY with this JSON:
{{
  "questions": [
    {{
      "id": "q1",
      "text": "<question text>",
      "options": ["<option 1>", "<option 2>", "<option 3>"]
    }},
    {{
      "id": "q2",
      "text": "<question text>",
      "options": ["<option 1>", "<option 2>", "<option 3>"]
    }},
    {{
      "id": "q3",
      "text": "<question text>",
      "options": ["<option 1>", "<option 2>", "<option 3>", "<option 4>"]
    }}
  ]
}}"""

ANALYSIS_PROMPT = """You are a clinical triage verification analyst.

Patient originally reported:
- Symptoms: {symptoms}
- Age: {age}, Temp: {temperature}°C, SpO2: {spo2}%, HR: {heart_rate} bpm

Verification questions and patient answers:
{qa_pairs}

Analyse whether the answers are consistent with the reported symptoms and vitals.

Respond ONLY with this JSON:
{{
  "credibility_score": <float 0.0-1.0, where 1.0 = fully consistent>,
  "confidence_adjustment": <float -0.15 to +0.10>,
  "severity_adjustment": <"upgrade" | "downgrade" | "none">,
  "flags": ["<any specific concern>"],
  "summary": "<1 sentence clinical note about answer consistency>"
}}

Scoring guide:
- 0.9-1.0: Answers are highly specific and clinically consistent
- 0.7-0.9: Mostly consistent, minor vagueness
- 0.5-0.7: Some inconsistencies, possible exaggeration
- 0.3-0.5: Significant inconsistencies
- 0.0-0.3: Answers contradict reported symptoms

IMPORTANT: Downplaying symptoms (saying pain is mild when vitals suggest severe) 
should trigger severity_adjustment = "upgrade" — under-triage is more dangerous."""


def generate_questions(symptoms: str, vitals: dict, age: int) -> dict:
    """Generate 3 verification questions based on reported symptoms."""
    prompt = QUESTION_PROMPT.format(
        symptoms=symptoms,
        age=age,
        temperature=vitals.get("temperature", "N/A"),
        spo2=vitals.get("spo2", "N/A"),
        heart_rate=vitals.get("heart_rate", "N/A"),
    )
    raw    = generate_response(prompt, model=FALLBACK_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and isinstance(result.get("questions"), list) and len(result["questions"]) > 0:
        return result

    # Fallback generic questions
    return _fallback_questions(symptoms)


def analyse_answers(symptoms: str, vitals: dict, age: int, qa_pairs: list) -> dict:
    """
    Analyse patient answers against reported symptoms.
    qa_pairs: [{"question": "...", "answer": "..."}, ...]
    Returns credibility analysis with confidence/severity adjustments.
    """
    qa_text = "\n".join(
        f"Q: {qa['question']}\nA: {qa['answer']}" for qa in qa_pairs
    )
    prompt = ANALYSIS_PROMPT.format(
        symptoms=symptoms,
        age=age,
        temperature=vitals.get("temperature", "N/A"),
        spo2=vitals.get("spo2", "N/A"),
        heart_rate=vitals.get("heart_rate", "N/A"),
        qa_pairs=qa_text,
    )
    raw    = generate_response(prompt, model=FALLBACK_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and "credibility_score" in result:
        result["credibility_score"]    = round(max(0.0, min(1.0, float(result["credibility_score"]))), 2)
        result["confidence_adjustment"] = round(max(-0.15, min(0.10, float(result.get("confidence_adjustment", 0)))), 2)
        if result.get("severity_adjustment") not in ("upgrade", "downgrade", "none"):
            result["severity_adjustment"] = "none"
        return result

    # Neutral fallback — don't penalise if LLM fails
    return {
        "credibility_score":     0.75,
        "confidence_adjustment": 0.0,
        "severity_adjustment":   "none",
        "flags":                 [],
        "summary":               "Verification analysis unavailable — neutral score applied.",
    }


def _fallback_questions(symptoms: str) -> dict:
    symptoms_l = symptoms.lower()
    if "chest" in symptoms_l or "heart" in symptoms_l:
        return {"questions": [
            {"id": "q1", "text": "How would you describe the chest pain?",
             "options": ["Sharp stabbing", "Dull pressure/squeezing", "Burning", "No pain, just discomfort"]},
            {"id": "q2", "text": "When did the pain start?",
             "options": ["Just now (minutes ago)", "Within the last hour", "A few hours ago", "Yesterday or earlier"]},
            {"id": "q3", "text": "Does the pain spread anywhere?",
             "options": ["Left arm or shoulder", "Jaw or neck", "Back", "Stays in chest only"]},
        ]}
    elif "fever" in symptoms_l or "temperature" in symptoms_l:
        return {"questions": [
            {"id": "q1", "text": "How long have you had the fever?",
             "options": ["Less than 6 hours", "6–24 hours", "1–3 days", "More than 3 days"]},
            {"id": "q2", "text": "Have you measured your temperature?",
             "options": ["Yes, with a thermometer", "I feel hot but haven't measured", "Someone else said I feel warm", "Not sure"]},
            {"id": "q3", "text": "Any other symptoms with the fever?",
             "options": ["Chills and shaking", "Body aches", "Headache", "None of these"]},
        ]}
    else:
        return {"questions": [
            {"id": "q1", "text": "How severe are your symptoms right now?",
             "options": ["Mild — I can function normally", "Moderate — affecting daily activities", "Severe — I can barely move", "Unbearable"]},
            {"id": "q2", "text": "How long have you had these symptoms?",
             "options": ["Just started", "A few hours", "Since yesterday", "More than 2 days"]},
            {"id": "q3", "text": "Have these symptoms happened before?",
             "options": ["Never before", "Once or twice in the past", "Regularly recurring", "Chronic condition"]},
        ]}
