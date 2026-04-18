import threading

def speak_alert(message: str, rate: int = 160):
    """
    STABILITY PATCH: Voice engine is removed to prevent background deadlocks on Windows.
    Alert will log to the console only.
    """
    print(f"[VOICE ALERT]: {message}")

def announce_emergency(department: str, case_id: str, severity: str):
    """Announces an emergency in the hospital/demo environment."""
    msg = (
        f"Attention, attention. Code Blue Alert. "
        f"Case {case_id}. Severity: {severity}. "
        f"Patient being routed to {department}. "
        f"All available staff, please respond immediately."
    )
    speak_alert(msg, rate=140)

def announce_triage_complete(severity: str, department: str):
    """Announces triage completion for moderate and high severity cases."""
    if severity == "HIGH":
        msg = f"High severity patient identified. Immediate care required in the {department}."
        speak_alert(msg)
    elif severity == "MODERATE":
        msg = f"Moderate severity patient. Please prepare the {department}."
        speak_alert(msg)
