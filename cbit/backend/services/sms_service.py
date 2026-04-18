"""
SMS Emergency Alert Service — Twilio with Escalation Chain
===========================================================
Sends to nearest hospital first. If no ACK in 3 minutes -> escalates
to next hospital. Continues until ACK received or all hospitals exhausted.

ACK protocol: Hospital replies "ACK #CASE123" to the Twilio number.
Twilio webhook -> POST /sms/ack -> marks case as acknowledged.

Setup (.env):
  TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
  TWILIO_AUTH_TOKEN=your_auth_token
  TWILIO_FROM_NUMBER=+1xxxxxxxxxx
  EMERGENCY_ALERT_TO=+91xxxxxxxxxx   (doctor/admin fallback)
  SMS_ACK_TIMEOUT_MINUTES=3          (default: 3)
"""

import os
import threading
import time
from datetime import datetime

TWILIO_SID    = os.getenv("TWILIO_ACCOUNT_SID", "")
TWILIO_TOKEN  = os.getenv("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM   = os.getenv("TWILIO_FROM_NUMBER", "")
ALERT_TO      = os.getenv("EMERGENCY_ALERT_TO", "")
ACK_TIMEOUT   = int(os.getenv("SMS_ACK_TIMEOUT_MINUTES", "3")) * 60  # seconds

# In-memory ACK tracker: { case_id: { "acked": bool, "acked_by": str } }
_ack_store: dict = {}
_ack_lock = threading.Lock()


# ── ACK management ────────────────────────────────────────────────────────────

def register_case(case_id: str):
    with _ack_lock:
        _ack_store[case_id] = {"acked": False, "acked_by": None}


def acknowledge_case(case_id: str, from_number: str):
    """Called by the Twilio webhook when a hospital replies ACK."""
    with _ack_lock:
        if case_id in _ack_store:
            _ack_store[case_id] = {"acked": True, "acked_by": from_number}
            print(f"[SMS] ACK received for #{case_id} from {from_number}")
            return True
    return False


def is_acknowledged(case_id: str) -> bool:
    with _ack_lock:
        return _ack_store.get(case_id, {}).get("acked", False)


def get_ack_info(case_id: str) -> dict:
    with _ack_lock:
        return _ack_store.get(case_id, {"acked": False, "acked_by": None})


# ── Phone normalizer ──────────────────────────────────────────────────────────

def _normalize_phone(phone: str):
    if not phone or phone in ("N/A", "108", ""):
        return None
    p = phone.strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if not p.startswith("+"):
        p = "+91" + p.lstrip("0")
    # Basic validation: must be 10-15 digits after +
    digits = p[1:]
    if not digits.isdigit() or not (10 <= len(digits) <= 15):
        return None
    return p


# ── Build hospital list from OSM ──────────────────────────────────────────────

def _get_hospital_chain(lat: float, lon: float) -> list:
    """
    Returns ordered list of hospitals with valid phone numbers from OSM.
    Max 5 hospitals for the escalation chain.
    """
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

def _build_hospital_msg(case_id, severity, department, age, vitals, attempt, total, time_str):
    spo2 = vitals.get("spo2", "N/A")
    hr   = vitals.get("heart_rate", "N/A")
    return (
        f"[AHTA EMERGENCY] {time_str} - Attempt {attempt}/{total}\n"
        f"Case: #{case_id} | {severity}\n"
        f"Age: {age}y | Dept: {department}\n"
        f"Vitals: SpO2={spo2}% HR={hr}bpm\n"
        f"Reply 'ACK #{case_id}' to confirm. No reply in {ACK_TIMEOUT//60}min = next hospital alerted."
    )


def _build_desk_msg(case_id, severity, department, symptoms, age, vitals, time_str):
    spo2 = vitals.get("spo2", "N/A")
    hr   = vitals.get("heart_rate", "N/A")
    temp = vitals.get("temperature", "N/A")
    return (
        f"[AHTA EMERGENCY ALERT] {time_str}\n"
        f"Case: #{case_id} | Severity: {severity}\n"
        f"Age: {age}y | Dept: {department}\n"
        f"Vitals: SpO2={spo2}% HR={hr}bpm Temp={temp}C\n"
        f"Symptoms: {symptoms[:80]}{'...' if len(symptoms) > 80 else ''}\n"
        f"IMMEDIATE intervention required. Call 108."
    )


# ── Escalation chain (runs in background thread) ──────────────────────────────

def _escalation_chain(client, case_id: str, severity: str, department: str,
                       symptoms: str, age: int, vitals: dict,
                       hospital_chain: list, time_str: str):
    """
    Sends SMS to hospitals one by one, waiting ACK_TIMEOUT between each.
    Stops as soon as one acknowledges. Falls back to desk if all fail.
    """
    total = len(hospital_chain)

    for i, hospital in enumerate(hospital_chain, start=1):
        if is_acknowledged(case_id):
            print(f"[SMS] Case #{case_id} already ACKed — stopping escalation")
            return

        msg_body = _build_hospital_msg(
            case_id, severity, department, age, vitals, i, total, time_str
        )
        try:
            msg = client.messages.create(
                body=msg_body, from_=TWILIO_FROM, to=hospital["phone"]
            )
            print(f"[SMS] Attempt {i}/{total} -> {hospital['name']} "
                  f"({hospital['phone']}) | SID: {msg.sid}")
        except Exception as e:
            print(f"[SMS] Failed to send to {hospital['name']}: {e}")
            continue

        # Wait for ACK
        waited = 0
        while waited < ACK_TIMEOUT:
            time.sleep(10)
            waited += 10
            if is_acknowledged(case_id):
                print(f"[SMS] ✅ #{case_id} ACKed by {hospital['name']} "
                      f"after {waited}s")
                return

        print(f"[SMS] No ACK from {hospital['name']} after {ACK_TIMEOUT}s — escalating")

    # All hospitals exhausted — alert the emergency desk as final fallback
    print(f"[SMS] All {total} hospitals exhausted for #{case_id} — alerting emergency desk")
    if ALERT_TO:
        try:
            fallback_body = (
                f"[AHTA ESCALATION] No hospital responded!\n"
                f"Case: #{case_id} | {severity}\n"
                f"All {total} nearby hospitals contacted - no ACK received.\n"
                f"Manual intervention required. Call 108."
            )
            client.messages.create(body=fallback_body, from_=TWILIO_FROM, to=ALERT_TO)
            print(f"[SMS] Escalation fallback sent to desk {ALERT_TO}")
        except Exception as e:
            print(f"[SMS] Desk fallback failed: {e}")


# ── Main entry point ──────────────────────────────────────────────────────────

def send_emergency_sms(case_id: str, severity: str, department: str,
                       symptoms: str, age: int, vitals: dict,
                       lat: float = None, lon: float = None) -> dict:
    """
    Initiates the SMS escalation chain.
    1. Immediately sends to emergency desk (always)
    2. Starts background escalation to nearest hospitals (if location available)
    """
    if not all([TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM]):
        print("[SMS] Twilio not configured — simulating")
        return {"success": False, "simulated": True,
                "error": "Add TWILIO_* vars to .env"}

    try:
        from twilio.rest import Client
        client  = Client(TWILIO_SID, TWILIO_TOKEN)
        time_str = datetime.now().strftime("%H:%M")

        register_case(case_id)
        results = []

        # ── Step 1: Immediate alert to configured desk ────────────
        if ALERT_TO:
            try:
                desk_body = _build_desk_msg(
                    case_id, severity, department, symptoms, age, vitals, time_str
                )
                msg = client.messages.create(
                    body=desk_body, from_=TWILIO_FROM, to=ALERT_TO
                )
                print(f"[SMS] Desk alert -> {ALERT_TO} | SID: {msg.sid}")
                results.append({"to": ALERT_TO, "type": "desk", "sid": msg.sid})
            except Exception as e:
                print(f"[SMS] Desk alert failed: {e}")

        # ── Step 2: Start hospital escalation chain in background ─
        if lat and lon:
            hospital_chain = _get_hospital_chain(lat, lon)
            if hospital_chain:
                print(f"[SMS] Starting escalation chain: "
                      f"{len(hospital_chain)} hospitals, "
                      f"{ACK_TIMEOUT//60}min timeout each")
                t = threading.Thread(
                    target=_escalation_chain,
                    args=(client, case_id, severity, department,
                          symptoms, age, vitals, hospital_chain, time_str),
                    daemon=True,
                )
                t.start()
                results.append({
                    "type":      "escalation_chain",
                    "hospitals": [h["name"] for h in hospital_chain],
                    "timeout_min": ACK_TIMEOUT // 60,
                })
            else:
                print("[SMS] No hospitals with phone numbers found nearby")
        else:
            print("[SMS] No location provided — skipping hospital chain")

        return {
            "success":     True,
            "message_sid": results[0].get("sid") if results else None,
            "messages":    results,
            "escalation":  lat is not None and lon is not None,
        }

    except ImportError:
        return {"success": False,
                "error": "pip install twilio"}
    except Exception as e:
        print(f"[SMS] Error: {e}")
        return {"success": False, "error": str(e)}


def is_configured() -> bool:
    return all([TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM, ALERT_TO])
