"""
SMS Emergency Alert Service — Escalation Chain with Any-Reply ACK
==================================================================
Flow:
  1. Emergency triage fires → SMS sent to nearest hospital
  2. Hospital replies with ANYTHING (ok, done, yes, send details, etc.)
  3. That reply triggers patient data push to hospital portal immediately
  4. If no reply in ACK_TIMEOUT minutes → escalate to next hospital
  5. Repeat until someone replies or all hospitals exhausted
  6. Final fallback → alert EMERGENCY_ALERT_TO number

The hospital portal polls GET /hospital/incoming every 5s.
When a hospital replies, their case appears on the portal instantly.

Setup (.env):
  TWILIO_ACCOUNT_SID=ACxxxxxxxx
  TWILIO_AUTH_TOKEN=your_auth_token
  TWILIO_FROM_NUMBER=+1xxxxxxxxxx
  EMERGENCY_ALERT_TO=+91xxxxxxxxxx   (fallback number)
  SMS_ACK_TIMEOUT_MINUTES=3
"""

import os
import threading
import time
from datetime import datetime

TWILIO_SID   = os.getenv("TWILIO_ACCOUNT_SID", "")
TWILIO_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM  = os.getenv("TWILIO_FROM_NUMBER", "")
ALERT_TO     = os.getenv("EMERGENCY_ALERT_TO", "")
ACK_TIMEOUT  = int(os.getenv("SMS_ACK_TIMEOUT_MINUTES", "3")) * 60  # seconds


def get_all_alert_numbers() -> list:
    """Returns all configured emergency contact numbers (primary + extras)."""
    numbers = []
    for key in ["EMERGENCY_ALERT_TO", "EMERGENCY_ALERT_TO_2", "EMERGENCY_ALERT_TO_3",
                "EMERGENCY_ALERT_TO_4", "EMERGENCY_ALERT_TO_5"]:
        val = os.getenv(key, "").strip()
        if val and val not in numbers:
            numbers.append(val)
    return numbers


def blast_sms(client, body: str) -> list:
    """Send the same SMS to ALL configured emergency numbers simultaneously."""
    numbers = get_all_alert_numbers()
    results = []
    for number in numbers:
        try:
            msg = client.messages.create(body=body, from_=TWILIO_FROM, to=number)
            print(f"[SMS] Sent to {number} | SID: {msg.sid}")
            results.append({"to": number, "sid": msg.sid, "success": True})
        except Exception as e:
            print(f"[SMS] Failed to send to {number}: {e}")
            results.append({"to": number, "success": False, "error": str(e)})
    return results

# ── State stores ──────────────────────────────────────────────────────────────

# { case_id: { "replied": bool, "replied_by": str, "reply_text": str } }
_reply_store: dict = {}
_reply_lock = threading.Lock()

# Cases pushed here when a hospital replies → hospital portal drains this
_transfer_queue: list = []
_transfer_lock = threading.Lock()

# Active escalation chains: { case_id: { "active": bool, "current_hospital": str } }
_escalation_state: dict = {}
_escalation_lock = threading.Lock()


# ── Reply store management ────────────────────────────────────────────────────

def register_case(case_id: str):
    with _reply_lock:
        _reply_store[case_id] = {"replied": False, "replied_by": None, "reply_text": None}
    with _escalation_lock:
        _escalation_state[case_id] = {"active": True, "current_hospital": None}


def record_reply(case_id: str, from_number: str, reply_text: str) -> bool:
    """
    Called when ANY SMS reply is received for a case.
    Accepts any reply — ok, done, yes, send details, anything.
    Pushes the case to hospital portal immediately.
    """
    with _reply_lock:
        entry = _reply_store.get(case_id)
        if entry and not entry["replied"]:
            _reply_store[case_id] = {
                "replied": True,
                "replied_by": from_number,
                "reply_text": reply_text,
            }
            print(f"[SMS] Reply received for #{case_id} from {from_number}: '{reply_text}'")
            # Stop escalation chain
            with _escalation_lock:
                if case_id in _escalation_state:
                    _escalation_state[case_id]["active"] = False
            # Push to hospital portal
            _push_transfer(case_id)
            return True
    return False


def has_replied(case_id: str) -> bool:
    with _reply_lock:
        return _reply_store.get(case_id, {}).get("replied", False)


def get_reply_info(case_id: str) -> dict:
    with _reply_lock:
        return _reply_store.get(case_id, {"replied": False, "replied_by": None, "reply_text": None})


# ── Hospital portal transfer queue ────────────────────────────────────────────

def _push_transfer(case_id: str):
    with _transfer_lock:
        if case_id not in _transfer_queue:
            _transfer_queue.append(case_id)
            print(f"[SMS] Case #{case_id} pushed to hospital portal")


def pop_transfers() -> list:
    """Hospital portal drains this on each poll."""
    with _transfer_lock:
        items = list(_transfer_queue)
        _transfer_queue.clear()
        return items


# ── Phone normalizer ──────────────────────────────────────────────────────────

def _normalize_phone(phone: str):
    if not phone or phone in ("N/A", "108", ""):
        return None
    p = phone.strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if not p.startswith("+"):
        p = "+91" + p.lstrip("0")
    digits = p[1:]
    if not digits.isdigit() or not (10 <= len(digits) <= 15):
        return None
    return p


# ── Hospital chain from OSM ───────────────────────────────────────────────────

def _get_hospital_chain(lat: float, lon: float) -> list:
    try:
        from services.osm_service import get_nearby_hospitals
        hospitals = get_nearby_hospitals(lat, lon, radius_m=10000)
        chain = []
        for h in hospitals:
            phone = _normalize_phone(h.get("phone") or h.get("contact:phone", ""))
            if phone:
                chain.append({
                    "name":     h.get("name", "Hospital"),
                    "phone":    phone,
                    "distance": h.get("distance_km", 0),
                })
            if len(chain) >= 5:
                break
        return chain
    except Exception as e:
        print(f"[SMS] OSM lookup failed: {e}")
        return []


# ── Message builders ──────────────────────────────────────────────────────────

def _build_alert_msg(case_id, severity, department, symptoms, age, vitals, attempt, total, time_str):
    spo2 = vitals.get("spo2", "N/A")
    hr   = vitals.get("heart_rate", "N/A")
    temp = vitals.get("temperature", "N/A")
    return (
        f"[AHTA EMERGENCY] {time_str} ({attempt}/{total})\n"
        f"Case: #{case_id} | {severity}\n"
        f"Age: {age}y | Dept: {department}\n"
        f"Vitals: SpO2={spo2}% HR={hr}bpm Temp={temp}C\n"
        f"Symptoms: {symptoms[:80]}{'...' if len(symptoms) > 80 else ''}\n"
        f"Reply anything (ok/yes/done) to receive patient details.\n"
        f"No reply in {ACK_TIMEOUT // 60}min = next hospital alerted."
    )


def _build_fallback_msg(case_id, severity, total, time_str):
    return (
        f"[AHTA ESCALATION ALERT] {time_str}\n"
        f"Case: #{case_id} | {severity}\n"
        f"All {total} nearby hospitals contacted — no reply received.\n"
        f"Manual intervention required. Call 108 immediately."
    )


# ── Escalation chain ──────────────────────────────────────────────────────────

def _escalation_chain(client, case_id: str, severity: str, department: str,
                       symptoms: str, age: int, vitals: dict,
                       hospital_chain: list, time_str: str):
    total = len(hospital_chain)

    for i, hospital in enumerate(hospital_chain, start=1):
        # Check if already replied (from a previous attempt)
        if has_replied(case_id):
            print(f"[SMS] #{case_id} already replied — stopping escalation")
            return

        # Check if escalation was cancelled
        with _escalation_lock:
            if not _escalation_state.get(case_id, {}).get("active", False):
                return
            _escalation_state[case_id]["current_hospital"] = hospital["name"]

        msg_body = _build_alert_msg(
            case_id, severity, department, symptoms, age, vitals, i, total, time_str
        )
        try:
            msg = client.messages.create(
                body=msg_body, from_=TWILIO_FROM, to=hospital["phone"]
            )
            print(f"[SMS] Attempt {i}/{total} -> {hospital['name']} ({hospital['phone']}) | SID: {msg.sid}")
        except Exception as e:
            print(f"[SMS] Failed to send to {hospital['name']}: {e}")
            continue

        # Wait for any reply
        waited = 0
        while waited < ACK_TIMEOUT:
            time.sleep(10)
            waited += 10
            if has_replied(case_id):
                print(f"[SMS] Reply received from {hospital['name']} after {waited}s — transfer triggered")
                return

        print(f"[SMS] No reply from {hospital['name']} after {ACK_TIMEOUT}s — escalating to next")

    # All hospitals exhausted — blast ALL alert numbers
    print(f"[SMS] All {total} hospitals exhausted for #{case_id}")
    alert_numbers = get_all_alert_numbers()
    if alert_numbers:
        try:
            fallback_body = _build_fallback_msg(case_id, severity, total, time_str)
            blast_sms(client, fallback_body)
        except Exception as e:
            print(f"[SMS] Fallback blast failed: {e}")


# ── Main entry point ──────────────────────────────────────────────────────────

def send_emergency_sms(case_id: str, severity: str, department: str,
                       symptoms: str, age: int, vitals: dict,
                       lat: float = None, lon: float = None) -> dict:
    """
    Triggered on every emergency triage.
    Starts the escalation chain in a background thread.
    Hospital portal gets the data the moment any hospital replies.
    """
    if not all([TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM]):
        print("[SMS] Twilio not configured — skipping SMS escalation")
        return {
            "success": False,
            "simulated": True,
            "error": "Add TWILIO_* vars to .env to enable SMS escalation",
        }

    try:
        from twilio.rest import Client
        client   = Client(TWILIO_SID, TWILIO_TOKEN)
        time_str = datetime.now().strftime("%H:%M")

        register_case(case_id)

        if lat and lon:
            hospital_chain = _get_hospital_chain(lat, lon)
        else:
            hospital_chain = []

        # If no nearby hospitals found, fall back to ALL alert numbers directly
        if not hospital_chain:
            alert_numbers = get_all_alert_numbers()
            if alert_numbers:
                msg_body = _build_alert_msg(
                    case_id, severity, department, symptoms, age, vitals, 1, 1, time_str
                )
                results = blast_sms(client, msg_body)
                sent = [r for r in results if r["success"]]
                print(f"[SMS] No hospital chain — blasted to {len(sent)}/{len(alert_numbers)} numbers")
                return {"success": bool(sent), "messages": results, "chain": False}
            return {"success": False, "error": "No location and no ALERT_TO configured"}

        # Start escalation chain in background
        t = threading.Thread(
            target=_escalation_chain,
            args=(client, case_id, severity, department, symptoms, age, vitals, hospital_chain, time_str),
            daemon=True,
        )
        t.start()

        return {
            "success": True,
            "chain_started": True,
            "hospitals": [h["name"] for h in hospital_chain],
            "timeout_per_hospital_min": ACK_TIMEOUT // 60,
        }

    except ImportError:
        return {"success": False, "error": "pip install twilio"}
    except Exception as e:
        print(f"[SMS] Error: {e}")
        return {"success": False, "error": str(e)}


def is_configured() -> bool:
    return all([TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM, ALERT_TO])
