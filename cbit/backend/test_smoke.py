"""
AHTA Smoke Tests
================
Fast sanity checks — no external API calls, no LLM.
Tests rule engine, ensemble safety overrides, ML predictor, threshold system.

Run: python test_smoke.py
"""

import sys, os
sys.path.insert(0, os.path.dirname(__file__))

PASS = 0
FAIL = 0

def check(name, condition, detail=""):
    global PASS, FAIL
    if condition:
        print(f"  ✅ {name}")
        PASS += 1
    else:
        print(f"  ❌ {name}{' — ' + detail if detail else ''}")
        FAIL += 1

print("\n" + "="*55)
print("  AHTA Smoke Tests")
print("="*55)

# ── 1. Config & Thresholds ────────────────────────────────────────
print("\n[1] Config & Thresholds")
from config import load_thresholds, save_thresholds, _DEFAULTS

t = load_thresholds()
check("Thresholds load",          isinstance(t, dict))
check("SPO2_CRITICAL present",    "SPO2_CRITICAL" in t)
check("SPO2_CRITICAL default=92", t["SPO2_CRITICAL"] == 92)
check("All defaults present",     all(k in t for k in _DEFAULTS))

# Test save/restore
save_thresholds({"SPO2_CRITICAL": 94})
t2 = load_thresholds()
check("Threshold update persists", t2["SPO2_CRITICAL"] == 94)
save_thresholds({"SPO2_CRITICAL": 92})   # restore
check("Threshold restore works",   load_thresholds()["SPO2_CRITICAL"] == 92)

# ── 2. Rule Engine ────────────────────────────────────────────────
print("\n[2] Rule Engine")
from agents.triage_agent import _rule_based_triage

# LOW patient
r = _rule_based_triage("mild headache", {"heart_rate": 72, "spo2": 98, "temperature": 37.1}, 28)
check("LOW patient -> LOW severity",   r["severity"] == "LOW")
check("LOW confidence > 0.5",         r["confidence"] > 0.5)

# HIGH patient — critical SpO2
r = _rule_based_triage("chest pain", {"heart_rate": 128, "spo2": 88, "temperature": 38.5}, 65)
check("Critical SpO2 -> HIGH",         r["severity"] == "HIGH")
check("HIGH score ≥ 70",              r["score"] >= 70)

# MODERATE patient
r = _rule_based_triage("fever vomiting", {"heart_rate": 105, "spo2": 96, "temperature": 39.1}, 45)
check("Moderate patient -> MODERATE",  r["severity"] in ["MODERATE", "HIGH"])

# SpO2 excluded when None (Fitbit source)
r = _rule_based_triage("chest pain", {"heart_rate": 128, "spo2": None, "temperature": 38.5}, 65)
check("None SpO2 doesn't crash",      r["severity"] in ["HIGH", "MODERATE", "LOW"])

# ── 3. Ensemble Safety Override ───────────────────────────────────
print("\n[3] Ensemble Safety Override")
from agents.triage_agent import _merge, _merge_three

llm_low  = {"severity": "LOW",  "score": 25, "confidence": 0.7, "reason": "test"}
llm_high = {"severity": "HIGH", "score": 85, "confidence": 0.9, "reason": "test"}
rules_high = {"severity": "HIGH", "score": 80, "confidence": 0.85, "reason": "test"}
rules_low  = {"severity": "LOW",  "score": 20, "confidence": 0.6, "reason": "test"}

# Max disagreement -> HIGH
m = _merge(llm_low, rules_high, "manual")
check("LLM=LOW vs Rules=HIGH -> HIGH (safety)", m["severity"] == "HIGH")

# Agreement -> stays
m = _merge(llm_high, rules_high, "manual")
check("Both HIGH -> HIGH",                       m["severity"] == "HIGH")

# 3-way: 2 HIGH votes -> HIGH
ml_high = {"severity": "HIGH", "score": 75, "confidence": 0.75, "reason": "test"}
m3 = _merge_three(llm_high, rules_high, ml_high, "manual")
check("3-way all HIGH -> HIGH",                  m3["severity"] == "HIGH")
check("3-way agreement boosts confidence",       m3["confidence"] >= 0.85)

# 3-way: 2 HIGH votes even with 1 LOW
m3 = _merge_three(llm_high, rules_high, llm_low, "manual")
check("3-way 2/3 HIGH -> HIGH (safety)",         m3["severity"] == "HIGH")

# ── 4. ML Predictor ───────────────────────────────────────────────
print("\n[4] ML Predictor")
from ml.predictor import is_model_available, predict as ml_predict

if is_model_available():
    r = ml_predict("chest pain", {"heart_rate": 128, "spo2": 89, "temperature": 38.5}, 65)
    check("ML predict returns result",     r is not None)
    check("ML severity valid",             r["severity"] in ["HIGH", "MODERATE", "LOW"])
    check("ML score 0-100",                0 <= r["score"] <= 100)
    check("ML confidence 0-1",             0.0 <= r["confidence"] <= 1.0)
    check("ML scores dict present",        "scores" in r)
    check("ML rule override fires (SpO2)", r["severity"] == "HIGH")  # SpO2=89 -> rule override

    r2 = ml_predict("mild headache", {"heart_rate": 72, "spo2": 98, "temperature": 37.1}, 28)
    check("ML LOW patient score < HIGH",   r2["score"] < r["score"])
else:
    print("  ⚠️  ML models not available — skipping ML tests")

# ── 5. Vitals Sanitization ────────────────────────────────────────
print("\n[5] Vitals Sanitization")
from agents.triage_agent import _sanitize_vitals

v_fitbit = {"heart_rate": 80, "spo2": 95, "temperature": 37.0, "data_source": "fitbit"}
clean = _sanitize_vitals(v_fitbit, "fitbit")
check("Fitbit SpO2 excluded",          "spo2" not in clean)
check("Fitbit HR preserved",           clean["heart_rate"] == 80)

v_manual = {"heart_rate": 80, "spo2": 95, "temperature": 37.0, "data_source": "manual"}
clean2 = _sanitize_vitals(v_manual, "manual")
check("Manual SpO2 preserved",         clean2["spo2"] == 95)

# ── 6. Database ───────────────────────────────────────────────────
print("\n[6] Database")
from models.db import init_db, save_case, get_case

init_db()
case_id = save_case({
    "symptoms": "smoke test", "age": 30, "temperature": 37.0,
    "spo2": 98, "heart_rate": 72, "severity": "LOW", "score": 25,
    "confidence": 0.7, "triage_reason": "test", "possible_conditions": [],
    "risk_flags": [], "department": "General", "urgency": "Routine",
    "steps": [], "medications": [], "home_care": [], "emergency_flag": False,
})
check("Case saved",                    len(case_id) > 0)
case = get_case(case_id)
check("Case retrieved",                case is not None)
check("Case severity correct",         case["severity"] == "LOW")

# ── Summary ───────────────────────────────────────────────────────
print("\n" + "="*55)
total = PASS + FAIL
print(f"  Results: {PASS}/{total} passed  |  {FAIL} failed")
if FAIL == 0:
    print("  ✅ All smoke tests passed — safe to demo!")
else:
    print("  ⚠️  Fix failures before demo")
print("="*55 + "\n")

sys.exit(0 if FAIL == 0 else 1)
