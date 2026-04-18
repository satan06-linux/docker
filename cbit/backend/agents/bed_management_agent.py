"""
Bed Management Agent
====================
Tracks department capacity and reroutes patients when a department is full.
Also provides real-time department load for the hospital portal.

Department capacity is configurable (defaults below).
When a department hits 80% capacity, new patients are rerouted to the
next best department automatically.
"""

import threading

# Default department capacities (beds)
DEFAULT_CAPACITY = {
    "Emergency Room":              20,
    "ICU":                          8,
    "Cardiology":                  12,
    "Cardiology / Emergency Room": 15,
    "Neurology":                   10,
    "Neurology / Emergency Room":  12,
    "Pulmonology":                 10,
    "General Medicine":            25,
    "Pediatrics":                  15,
    "Orthopedics":                 12,
    "Gastroenterology":            10,
    "Urgent Care":                 20,
    "Outpatient Clinic":           30,
    "Trauma":                      10,
}

# Reroute fallbacks: if dept is full, try these in order
REROUTE_MAP = {
    "Cardiology":                  ["Cardiology / Emergency Room", "Emergency Room", "ICU"],
    "Cardiology / Emergency Room": ["Emergency Room", "ICU"],
    "Neurology":                   ["Neurology / Emergency Room", "Emergency Room"],
    "Neurology / Emergency Room":  ["Emergency Room", "ICU"],
    "ICU":                         ["Emergency Room"],
    "Pulmonology":                 ["Emergency Room", "General Medicine"],
    "Pediatrics":                  ["General Medicine", "Emergency Room"],
    "Orthopedics":                 ["Urgent Care", "General Medicine"],
    "Gastroenterology":            ["General Medicine", "Urgent Care"],
    "Urgent Care":                 ["General Medicine", "Emergency Room"],
    "Outpatient Clinic":           ["General Medicine", "Urgent Care"],
}

_lock = threading.Lock()


def get_department_load() -> dict:
    """
    Returns current occupancy for each department based on active appointments.
    """
    from models.db import get_connection
    conn = get_connection()
    cursor = conn.cursor()

    # Count active appointments per department (via cases)
    cursor.execute("""
        SELECT c.department, COUNT(*) as count
        FROM appointments a
        JOIN cases c ON a.case_id = c.id
        WHERE a.status IN ('SCHEDULED', 'RESCHEDULED')
        GROUP BY c.department
    """)
    rows = cursor.fetchall()
    conn.close()

    load = {}
    for row in rows:
        dept  = row["department"] or "Unknown"
        count = row["count"]
        cap   = DEFAULT_CAPACITY.get(dept, 20)
        load[dept] = {
            "current":    count,
            "capacity":   cap,
            "percent":    round((count / cap) * 100, 1),
            "status":     "FULL" if count >= cap else "HIGH" if count >= cap * 0.8 else "OK",
        }

    # Add empty departments
    for dept, cap in DEFAULT_CAPACITY.items():
        if dept not in load:
            load[dept] = {"current": 0, "capacity": cap, "percent": 0.0, "status": "OK"}

    return load


def check_and_reroute(department: str) -> str:
    """
    Check if a department is at/near capacity.
    Returns the same department if OK, or the best available alternative.
    """
    load = get_department_load()
    dept_load = load.get(department, {})

    if dept_load.get("status") in ("FULL", "HIGH"):
        alternatives = REROUTE_MAP.get(department, [])
        for alt in alternatives:
            alt_load = load.get(alt, {})
            if alt_load.get("status") == "OK":
                print(f"[BedManagementAgent] {department} is {dept_load['status']} "
                      f"({dept_load['percent']}%) — rerouting to {alt}")
                return alt
        # All alternatives full — return original with warning
        print(f"[BedManagementAgent] WARNING: {department} and all alternatives are full")

    return department


def get_summary() -> dict:
    """Returns a summary for the hospital portal dashboard."""
    load = get_department_load()
    full_depts     = [d for d, v in load.items() if v["status"] == "FULL"]
    high_depts     = [d for d, v in load.items() if v["status"] == "HIGH"]
    total_patients = sum(v["current"] for v in load.values())
    total_capacity = sum(v["capacity"] for v in load.values())

    return {
        "departments":     load,
        "full_count":      len(full_depts),
        "high_load_count": len(high_depts),
        "full_departments": full_depts,
        "total_patients":  total_patients,
        "total_capacity":  total_capacity,
        "overall_percent": round((total_patients / total_capacity) * 100, 1) if total_capacity else 0,
    }
