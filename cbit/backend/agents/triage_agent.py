"""
Triage Agent — True Ensemble
Runs LLM and rule-based engine IN PARALLEL (via threads), then merges
results using source-aware confidence weighting.

Data source trust levels
------------------------
  manual   -> full weight (clinician/nurse entered)
  fitbit   -> heart_rate trusted, spo2 EXCLUDED (consumer device, ±3-6% error)
  unknown  -> treated as manual (benefit of the doubt)
"""

import threading
from services.groq_service import generate_response, parse_json_response
from config import get_thresholds, FALLBACK_MODEL
from ml.predictor import predict as ml_predict, is_model_available

SYSTEM_PROMPT = """You are a clinical triage AI agent trained on emergency medicine protocols (ESI/CTAS).
Your job is to assess patient severity based on symptoms and vitals.
Always respond with ONLY valid JSON. No explanation outside the JSON block."""

# Severity numeric mapping for merging
_SEV_RANK = {"LOW": 0, "MODERATE": 1, "HIGH": 2}
_RANK_SEV = {0: "LOW", 1: "MODERATE", 2: "HIGH"}


def run(symptoms: str, vitals: dict, age: int) -> dict:
    """
    3-way ensemble triage: LLM + Rules + CNN-LSTM run in parallel, results merged.
    vitals may contain 'data_source': 'manual' | 'fitbit'
    """
    source       = vitals.get("data_source", "manual")
    clean_vitals = _sanitize_vitals(vitals, source)

    # ── Run all three engines in parallel ────────────────────────────
    llm_result      = {}
    rule_result     = {}
    cnn_lstm_result = {}
    llm_error       = []

    def run_llm():
        try:
            r = _llm_triage(symptoms, clean_vitals, age, source)
            if r:
                llm_result.update(r)
        except Exception as e:
            llm_error.append(str(e))

    def run_rules():
        rule_result.update(_rule_based_triage(symptoms, clean_vitals, age))

    def run_cnn_lstm():
        if not is_model_available():
            return
        try:
            r = ml_predict(symptoms, clean_vitals, age)
            if r:
                cnn_lstm_result.update(r)
        except Exception as e:
            print(f"[MLEnsemble] Prediction error: {e}")

    threads = [
        threading.Thread(target=run_llm),
        threading.Thread(target=run_rules),
        threading.Thread(target=run_cnn_lstm),
    ]
    for t in threads:
        t.start()
    threads[0].join(timeout=12)   # LLM max 12s
    threads[1].join()
    threads[2].join(timeout=5)    # CNN-LSTM max 5s

    # ── Merge all available results ───────────────────────────────────
    llm_valid      = bool(llm_result and _is_valid(llm_result))
    cnn_lstm_valid = bool(cnn_lstm_result and _is_valid(cnn_lstm_result))
    if llm_valid and cnn_lstm_valid:
        merged = _merge_three(llm_result, rule_result, cnn_lstm_result, source)
        print(f"[TriageAgent] 3-way ensemble: "
              f"LLM={llm_result.get('severity')} "
              f"Rules={rule_result.get('severity')} "
              f"CNN-LSTM={cnn_lstm_result.get('severity')} "
              f"-> {merged['severity']}({merged['confidence']})")
        return merged
    elif llm_valid:
        merged = _merge(llm_result, rule_result, source)
        merged["ensemble_mode"] = "llm+rules (cnn_lstm unavailable)"
        print(f"[TriageAgent] 2-way ensemble (no CNN-LSTM): -> {merged['severity']}")
        return merged
    else:
        rule_result["ensemble_mode"] = "rules_only"
        print(f"[TriageAgent] Rules only fallback -> {rule_result.get('severity')}")
        return rule_result


# ── LLM engine ────────────────────────────────────────────────────────────────

def _llm_triage(symptoms: str, vitals: dict, age: int, source: str) -> dict:
    spo2_line = (
        f"- SpO2: {vitals.get('spo2')}%"
        if vitals.get("spo2") is not None
        else "- SpO2: not available (consumer device excluded)"
    )
    source_note = (
        "\nNote: Heart rate is from a consumer Fitbit device (±5 bpm tolerance). "
        "SpO2 from Fitbit is excluded — not clinically reliable."
        if source == "fitbit" else ""
    )

    prompt = f"""
Assess this patient for triage severity.

Patient Data:
- Age: {age} years
- Symptoms: {symptoms}
- Temperature: {vitals.get('temperature')}°C
{spo2_line}
- Heart Rate: {vitals.get('heart_rate')} bpm{source_note}

Using ESI (Emergency Severity Index) guidelines, respond with ONLY this JSON:
{{
  "severity": "HIGH" | "MODERATE" | "LOW",
  "score": <integer 0-100, where 100 is most critical>,
  "confidence": <float 0.0-1.0>,
  "reason": "<1-2 sentence clinical explanation>"
}}

Rules:
- HIGH: life-threatening, needs immediate intervention
- MODERATE: urgent but stable, needs care within 1 hour
- LOW: non-urgent, routine care
"""
    raw    = generate_response(prompt, system_prompt=SYSTEM_PROMPT, model=FALLBACK_MODEL)
    result = parse_json_response(raw) if raw else None

    if result and _is_valid(result):
        result["confidence"] = round(max(0.0, min(1.0, float(result["confidence"]))), 2)
        result["score"]      = int(max(0, min(100, result["score"])))
        return result
    return None


# ── Rule engine ───────────────────────────────────────────────────────────────

def _rule_based_triage(symptoms: str, vitals: dict, age: int) -> dict:
    t          = get_thresholds()
    spo2       = vitals.get("spo2")          # may be None if Fitbit source
    hr         = vitals.get("heart_rate", 75)
    temp       = vitals.get("temperature", 37.0)
    symptoms_l = symptoms.lower()

    critical_kw  = ["chest pain", "stroke", "unconscious", "seizure",
                    "difficulty breathing", "shortness of breath", "heart attack"]
    moderate_kw  = ["fever", "vomiting", "dizziness", "abdominal pain",
                    "severe headache", "injury", "fracture"]

    score         = 30
    reasons       = []
    signals_fired = 0

    # SpO2 only scored if available (excluded for Fitbit source)
    if spo2 is not None and spo2 < t["SPO2_CRITICAL"]:
        score         += 40
        reasons.append(f"Critical SpO2: {spo2}%")
        signals_fired += 2

    if hr > t["HEART_RATE_CRITICAL"]:
        score         += 20
        reasons.append(f"Elevated heart rate: {hr} bpm")
        signals_fired += 1

    if temp > t["TEMP_CRITICAL"]:
        score         += 15
        reasons.append(f"High fever: {temp}°C")
        signals_fired += 1

    if any(kw in symptoms_l for kw in critical_kw):
        score         += 30
        reasons.append("Critical symptom detected")
        signals_fired += 2
    elif any(kw in symptoms_l for kw in moderate_kw):
        score         += 15
        reasons.append("Moderate symptom detected")
        signals_fired += 1

    if age > 65 or age < 5:
        score         += 10
        reasons.append("High-risk age group")
        signals_fired += 1

    score    = min(score, 100)
    severity = (
        "HIGH"     if score >= t["HIGH_SCORE_THRESHOLD"]     else
        "MODERATE" if score >= t["MODERATE_SCORE_THRESHOLD"] else
        "LOW"
    )

    confidence_map = {0: 0.55, 1: 0.65, 2: 0.75, 3: 0.82}
    confidence     = confidence_map.get(signals_fired, 0.88)

    return {
        "severity":   severity,
        "score":      score,
        "confidence": confidence,
        "reason":     "; ".join(reasons) if reasons
                      else "Vitals within acceptable range, symptoms appear non-critical.",
    }


# ── Ensemble merger ───────────────────────────────────────────────────────────

def _merge_three(llm: dict, rules: dict, cnn_lstm: dict, source: str) -> dict:
    """
    3-way weighted ensemble merge.

    Weights (manual source):
      LLM       0.45  — full clinical context
      Rules     0.30  — deterministic safety net
      CNN+LSTM  0.25  — SpO2+temp pattern specialist

    Weights (fitbit source — SpO2 unreliable):
      LLM       0.40
      Rules     0.40  — rules get more weight (SpO2 excluded from CNN-LSTM)
      CNN+LSTM  0.20  — reduced (SpO2 was estimated)

    Safety-first: any HIGH vote from any model triggers HIGH review.
    """
    if source == "fitbit":
        w_llm, w_rules, w_cnn = 0.40, 0.40, 0.20
    else:
        w_llm, w_rules, w_cnn = 0.45, 0.30, 0.25

    sev_llm  = _SEV_RANK.get(llm["severity"],      0)
    sev_rule = _SEV_RANK.get(rules["severity"],     0)
    sev_cnn  = _SEV_RANK.get(cnn_lstm["severity"],  0)

    # Weighted severity
    weighted = w_llm * sev_llm + w_rules * sev_rule + w_cnn * sev_cnn

    # Safety-first: if any two models say HIGH -> HIGH
    high_votes = sum(1 for s in [sev_llm, sev_rule, sev_cnn] if s == 2)
    if high_votes >= 2:
        final_sev  = "HIGH"
        merge_note = f"Safety consensus: {high_votes}/3 models voted HIGH"
    elif max(sev_llm, sev_rule, sev_cnn) == 2 and min(sev_llm, sev_rule, sev_cnn) == 0:
        # Maximum split — escalate
        final_sev  = "HIGH"
        merge_note = "Safety escalation: maximum disagreement across 3 models"
    else:
        final_sev  = _RANK_SEV[round(weighted)]
        votes      = [llm["severity"], rules["severity"], cnn_lstm["severity"]]
        merge_note = f"3-way weighted vote: LLM={llm['severity']} Rules={rules['severity']} CNN-LSTM={cnn_lstm['severity']} -> {final_sev}"

    # Weighted score
    final_score = int(round(
        w_llm  * llm["score"] +
        w_rules * rules["score"] +
        w_cnn  * cnn_lstm["score"]
    ))
    final_score = max(0, min(100, final_score))

    # Confidence: agreement across 3 models boosts confidence
    base_conf = (
        w_llm  * llm["confidence"] +
        w_rules * rules["confidence"] +
        w_cnn  * cnn_lstm["confidence"]
    )
    unique_verdicts = len(set([llm["severity"], rules["severity"], cnn_lstm["severity"]]))
    agreement_bonus = {1: 0.07, 2: 0.0, 3: -0.07}[unique_verdicts]
    final_conf = round(max(0.0, min(1.0, base_conf + agreement_bonus)), 2)

    # Combine reasons
    reasons = [
        llm.get("reason", ""),
        f"Rules: {rules.get('reason', '')}",
        f"CNN-LSTM: {cnn_lstm.get('reason', '')}",
    ]
    combined_reason = " | ".join(r for r in reasons if r.strip())

    return {
        "severity":       final_sev,
        "score":          final_score,
        "confidence":     final_conf,
        "reason":         combined_reason,
        "ensemble_mode":  "llm+rules+cnn_lstm",
        "ensemble_note":  merge_note,
        "llm_verdict":    {"severity": llm["severity"],      "score": llm["score"],      "confidence": llm["confidence"]},
        "rule_verdict":   {"severity": rules["severity"],    "score": rules["score"],    "confidence": rules["confidence"]},
        "cnn_lstm_verdict": {"severity": cnn_lstm["severity"], "score": cnn_lstm["score"], "confidence": cnn_lstm["confidence"]},
    }


def _merge(llm: dict, rules: dict, source: str) -> dict:
    """
    Weighted merge of LLM and rule-based results.

    Weights depend on data source:
      manual -> LLM 0.60 / Rules 0.40  (LLM has full context)
      fitbit -> LLM 0.45 / Rules 0.55  (rules more reliable when SpO2 missing)

    Conflict resolution:
      - If both agree -> use weighted average score, higher confidence
      - If they disagree by 1 level -> weighted vote decides
      - If they disagree by 2 levels (HIGH vs LOW) -> always take HIGH (safety-first)
    """
    llm_w   = 0.60 if source != "fitbit" else 0.45
    rule_w  = 1.0 - llm_w

    llm_sev  = _SEV_RANK.get(llm["severity"],   0)
    rule_sev = _SEV_RANK.get(rules["severity"],  0)

    # Weighted severity score (continuous)
    weighted_sev = llm_w * llm_sev + rule_w * rule_sev

    # Safety-first: if either says HIGH, bias toward HIGH
    if abs(llm_sev - rule_sev) == 2:
        # Maximum disagreement — always escalate
        final_sev = "HIGH"
        merge_note = "Safety escalation: LLM and rules maximally disagreed — HIGH chosen"
    else:
        # Round to nearest integer rank
        final_sev  = _RANK_SEV[round(weighted_sev)]
        merge_note = (
            f"Ensemble agreement: both {llm['severity']}"
            if llm_sev == rule_sev
            else f"Ensemble weighted vote: LLM={llm['severity']} Rules={rules['severity']} -> {final_sev}"
        )

    # Weighted score (0-100)
    final_score = int(round(llm_w * llm["score"] + rule_w * rules["score"]))
    final_score = max(0, min(100, final_score))

    # Confidence: agreement boosts confidence, disagreement reduces it
    base_conf = llm_w * llm["confidence"] + rule_w * rules["confidence"]
    agreement_bonus = 0.05 if llm_sev == rule_sev else -0.05
    final_conf = round(max(0.0, min(1.0, base_conf + agreement_bonus)), 2)

    # Combine reasons
    llm_reason  = llm.get("reason", "")
    rule_reason = rules.get("reason", "")
    if llm_reason and rule_reason and llm_reason != rule_reason:
        combined_reason = f"{llm_reason} | Rules: {rule_reason}"
    else:
        combined_reason = llm_reason or rule_reason

    return {
        "severity":      final_sev,
        "score":         final_score,
        "confidence":    final_conf,
        "reason":        combined_reason,
        "ensemble_mode": "llm+rules",
        "ensemble_note": merge_note,
        "llm_verdict":   {"severity": llm["severity"],   "score": llm["score"],   "confidence": llm["confidence"]},
        "rule_verdict":  {"severity": rules["severity"],  "score": rules["score"],  "confidence": rules["confidence"]},
    }


# ── Helpers ───────────────────────────────────────────────────────────────────

def _sanitize_vitals(vitals: dict, source: str) -> dict:
    """
    Remove SpO2 from Fitbit source — consumer device not clinically reliable.
    Returns a clean vitals dict safe to pass to both engines.
    """
    clean = dict(vitals)
    if source == "fitbit":
        clean.pop("spo2", None)   # excluded — not trustworthy
        print("[TriageAgent] Fitbit source: SpO2 excluded from clinical assessment")
    return clean


def _is_valid(data: dict) -> bool:
    return (
        data.get("severity") in ["HIGH", "MODERATE", "LOW"]
        and isinstance(data.get("score"),      (int, float))
        and isinstance(data.get("confidence"), (int, float))
        and isinstance(data.get("reason"),     str)
    )
