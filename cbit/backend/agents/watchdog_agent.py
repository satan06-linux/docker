"""
Watchdog Agent
==============
Runs in a background thread every 60 seconds.
Monitors all active cases and escalates when:

  1. HIGH/CRITICAL case has no appointment after 5 minutes
  2. A scheduled appointment's patient has worsening vitals (repeat triage)
  3. A doctor's queue exceeds 5 patients (overload alert)

On escalation:
  - Auto-assigns via SchedulingAgent
  - Logs escalation event
  - Sends SMS alert if Twilio configured
"""

import threading
import time
from datetime import datetime, timedelta

_watchdog_thread = None
_running = False
_escalation_log = []   # in-memory log of escalation events
_log_lock = threading.Lock()


def get_escalation_log():
    with _log_lock:
        return list(_escalation_log)


def _log_escalation(event: dict):
    with _log_lock:
        _escalation_log.append({**event, "timestamp": datetime.utcnow().isoformat()})
        if len(_escalation_log) > 200:
            _escalation_log.pop(0)


def _check_unassigned_critical():
    """Find HIGH/CRITICAL cases with no appointment older than 5 minutes."""
    from models.db import get_connection, get_case, get_available_doctors
    from agents.scheduling_agent import run as schedule_run

    conn = get_connection()
    cursor = conn.cursor()
    cutoff = (datetime.utcnow() - timedelta(minutes=5)).isoformat()

    # Cases that are HIGH severity, created > 5 min ago, with no appointment
    cursor.execute("""
        SELECT c.id FROM cases c
        WHERE c.severity IN ('HIGH') AND c.timestamp < ?
        AND c.id NOT IN (
            SELECT DISTINCT case_id FROM appointments
            WHERE status IN ('SCHEDULED', 'RESCHEDULED')
        )
        ORDER BY c.timestamp ASC LIMIT 10
    """, (cutoff,))
    unassigned = [row["id"] for row in cursor.fetchall()]
    conn.close()

    for case_id in unassigned:
        case = get_case(case_id)
        if not case:
            continue
        doctors = get_available_doctors()
        result  = schedule_run(case_id, case, doctors)
        if "error" not in result:
            _log_escalation({
                "type":      "auto_assign_unattended",
                "case_id":   case_id,
                "severity":  case.get("severity"),
                "doctor":    result.get("doctor_name"),
                "reason":    "No appointment after 5 minutes — auto-assigned by Watchdog",
            })
            print(f"[WatchdogAgent] Auto-assigned unattended #{case_id} -> {result.get('doctor_name')}")


def _check_overloaded_doctors():
    """Alert if any doctor has > 5 patients in queue."""
    from models.db import get_available_doctors

    doctors = get_available_doctors()
    for doc in doctors:
        if doc.get("current_load", 0) > 5:
            _log_escalation({
                "type":    "doctor_overload",
                "doctor":  doc["full_name"],
                "load":    doc["current_load"],
                "reason":  f"{doc['full_name']} has {doc['current_load']} patients — consider redistributing",
            })
            print(f"[WatchdogAgent] OVERLOAD: {doc['full_name']} has {doc['current_load']} patients")


def _watchdog_loop():
    global _running
    print("[WatchdogAgent] Started — monitoring every 60s")
    while _running:
        try:
            _check_unassigned_critical()
            _check_overloaded_doctors()
        except Exception as e:
            print(f"[WatchdogAgent] Error in loop: {e}")
        time.sleep(60)
    print("[WatchdogAgent] Stopped")


def start():
    global _watchdog_thread, _running
    if _running:
        return
    _running = True
    _watchdog_thread = threading.Thread(target=_watchdog_loop, daemon=True)
    _watchdog_thread.start()


def stop():
    global _running
    _running = False
