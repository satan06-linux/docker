import os
import json
from dotenv import load_dotenv

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
JWT_SECRET   = os.getenv("JWT_SECRET", "fallback-secret-change-me")
JWT_EXPIRY_HOURS = 24

PRIMARY_MODEL  = "llama-3.3-70b-versatile"
FALLBACK_MODEL = "llama-3.1-8b-instant"

DATABASE_PATH    = os.getenv("DATABASE_PATH", "triage.db")
THRESHOLDS_PATH  = os.path.join(os.path.dirname(__file__), "thresholds.json")

# ── Hardcoded defaults (used if thresholds.json is missing/corrupt) ───────────
_DEFAULTS = {
    "SPO2_CRITICAL":            92,
    "HEART_RATE_CRITICAL":      120,
    "TEMP_CRITICAL":            39.5,
    "HIGH_SCORE_THRESHOLD":     70,
    "MODERATE_SCORE_THRESHOLD": 40,
}


def load_thresholds() -> dict:
    """Load thresholds from JSON file, falling back to hardcoded defaults."""
    try:
        with open(THRESHOLDS_PATH, "r") as f:
            data = json.load(f)
        # Merge with defaults so missing keys always have a value
        return {**_DEFAULTS, **{k: v for k, v in data.items() if not k.startswith("_")}}
    except Exception:
        return dict(_DEFAULTS)


def save_thresholds(updates: dict) -> dict:
    """Persist threshold updates to JSON. Returns the full updated thresholds."""
    from datetime import datetime
    current = load_thresholds()
    current.update({k: v for k, v in updates.items() if k in _DEFAULTS})

    # Preserve/update meta
    try:
        with open(THRESHOLDS_PATH, "r") as f:
            raw = json.load(f)
        meta = raw.get("_meta", {})
    except Exception:
        meta = {}

    meta["last_updated"] = datetime.utcnow().isoformat()
    meta["updated_by"]   = "feedback-engine"
    meta["version"]      = meta.get("version", 1) + 1

    payload = {**current, "_meta": meta}
    with open(THRESHOLDS_PATH, "w") as f:
        json.dump(payload, f, indent=2)

    return current


# ── Live threshold accessors (re-read on every triage call) ──────────────────
def get_thresholds():
    return load_thresholds()


# ── Module-level constants for backward compatibility ─────────────────────────
# These are read once at import time — agents that need live values should
# call get_thresholds() directly.
_t = load_thresholds()
SPO2_CRITICAL            = _t["SPO2_CRITICAL"]
HEART_RATE_CRITICAL      = _t["HEART_RATE_CRITICAL"]
TEMP_CRITICAL            = _t["TEMP_CRITICAL"]
HIGH_SCORE_THRESHOLD     = _t["HIGH_SCORE_THRESHOLD"]
MODERATE_SCORE_THRESHOLD = _t["MODERATE_SCORE_THRESHOLD"]
