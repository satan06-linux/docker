import sqlite3
import uuid
import hashlib
import secrets
from datetime import datetime
from config import DATABASE_PATH


def get_connection():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'patient',
            full_name TEXT,
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS cases (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            symptoms TEXT,
            age INTEGER,
            temperature REAL,
            spo2 INTEGER,
            heart_rate INTEGER,
            severity TEXT,
            score INTEGER,
            confidence REAL,
            triage_reason TEXT,
            possible_conditions TEXT,
            risk_flags TEXT,
            department TEXT,
            urgency TEXT,
            routing_reason TEXT,
            care_level TEXT,
            estimated_wait TEXT,
            shock_index REAL,
            follow_up TEXT,
            steps TEXT,
            medications TEXT,
            home_care TEXT,
            emergency_flag INTEGER,
            timestamp DATETIME,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS feedback (
            id TEXT PRIMARY KEY,
            case_id TEXT NOT NULL,
            doctor_feedback TEXT,
            actual_diagnosis TEXT,
            rating INTEGER,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (case_id) REFERENCES cases(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS doctors (
            id TEXT PRIMARY KEY,
            user_id TEXT UNIQUE NOT NULL,
            specialty TEXT NOT NULL,
            status TEXT DEFAULT 'AVAILABLE',
            current_load INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS appointments (
            id TEXT PRIMARY KEY,
            case_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            doctor_id TEXT NOT NULL,
            priority INTEGER DEFAULT 3,
            status TEXT DEFAULT 'SCHEDULED',
            vitals_snapshot TEXT,
            scheduled_at TEXT NOT NULL,
            scheduled_date TEXT,
            patient_phone TEXT,
            FOREIGN KEY (case_id) REFERENCES cases(id),
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (doctor_id) REFERENCES doctors(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS doctor_schedules (
            id TEXT PRIMARY KEY,
            doctor_id TEXT NOT NULL,
            day_of_week INTEGER NOT NULL,  -- 0=Mon, 1=Tue, ... 6=Sun
            shift_start TEXT NOT NULL,     -- "HH:MM" 24h
            shift_end TEXT NOT NULL,       -- "HH:MM" 24h
            FOREIGN KEY (doctor_id) REFERENCES doctors(id)
        )
    """)

    # Seed default admin + doctor accounts if not exist
    _seed_default_users(cursor)

    conn.commit()
    conn.close()


def _hash_password(password: str, salt: str) -> str:
    return hashlib.sha256((password + salt).encode()).hexdigest()


def _seed_default_users(cursor):
    defaults = [
        ("admin",   "admin@ahta.ai",   "admin123",  "Admin",   "System Administrator"),
        ("doctor_er", "er@ahta.ai",    "ahta2024",  "doctor",  "Dr. Sarah (ER Specialist)"),
        ("doctor_cardio", "cardio@ahta.ai", "ahta2024", "doctor", "Dr. James (Cardiologist)"),
        ("doctor_gen", "general@ahta.ai", "ahta2024", "doctor", "Dr. Elena (General Physician)"),
        ("doctor_trauma", "trauma@ahta.ai", "ahta2024", "doctor", "Dr. Miller (Trauma Surgeon)"),
        ("patient", "patient@ahta.ai", "patient1",  "patient", "Demo Patient"),
    ]
    for username, email, password, role, full_name in defaults:
        cursor.execute("SELECT id FROM users WHERE username = ? OR email = ?", (username, email))
        user_row = cursor.fetchone()
        
        if not user_row:
            salt = secrets.token_hex(16)
            pw_hash = _hash_password(password, salt)
            user_id = str(uuid.uuid4())[:8].upper()
            cursor.execute("""
                INSERT INTO users (id, username, email, password_hash, salt, role, full_name, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, username, email, pw_hash, salt, role, full_name,
                  datetime.utcnow().isoformat()))
        else:
            user_id = user_row["id"]

        # ── Seed Doctors table if needed ────────────────────────────
        if role == "doctor":
            cursor.execute("SELECT id FROM doctors WHERE user_id = ?", (user_id,))
            if not cursor.fetchone():
                specialty = "Emergency"
                if "cardio" in username: specialty = "Cardiology"
                if "gen" in username:    specialty = "General"
                if "trauma" in username: specialty = "Trauma"
                
                cursor.execute("""
                    INSERT INTO doctors (id, user_id, specialty)
                    VALUES (?, ?, ?)
                """, (str(uuid.uuid4())[:8].upper(), user_id, specialty))

    # Seed schedules after all doctors exist
    _seed_schedules(cursor)


def _seed_schedules(cursor):
    """Seed realistic weekly shift schedules for each doctor."""
    cursor.execute("SELECT id, specialty FROM doctors")
    doctors = cursor.fetchall()

    # Shift templates per specialty
    # day_of_week: 0=Mon 1=Tue 2=Wed 3=Thu 4=Fri 5=Sat 6=Sun
    shift_templates = {
        "Emergency":  [(0,"08:00","20:00"),(1,"08:00","20:00"),(2,"20:00","08:00"),
                       (3,"20:00","08:00"),(4,"08:00","20:00"),(5,"08:00","20:00")],
        "Cardiology": [(0,"09:00","17:00"),(1,"09:00","17:00"),(2,"09:00","17:00"),
                       (3,"09:00","17:00"),(4,"09:00","17:00")],
        "General":    [(0,"08:00","14:00"),(1,"14:00","20:00"),(2,"08:00","14:00"),
                       (3,"14:00","20:00"),(4,"08:00","14:00"),(5,"08:00","14:00")],
        "Trauma":     [(0,"00:00","12:00"),(1,"12:00","00:00"),(2,"00:00","12:00"),
                       (3,"12:00","00:00"),(4,"00:00","12:00"),(5,"00:00","12:00"),
                       (6,"12:00","00:00")],
    }

    for doc in doctors:
        cursor.execute("SELECT COUNT(*) as c FROM doctor_schedules WHERE doctor_id = ?", (doc["id"],))
        if cursor.fetchone()["c"] > 0:
            continue  # already seeded
        shifts = shift_templates.get(doc["specialty"], shift_templates["General"])
        for day, start, end in shifts:
            cursor.execute("""
                INSERT INTO doctor_schedules (id, doctor_id, day_of_week, shift_start, shift_end)
                VALUES (?, ?, ?, ?, ?)
            """, (str(uuid.uuid4())[:8].upper(), doc["id"], day, start, end))


# ── Auth functions ────────────────────────────────────────────────────────────

def create_user(username: str, email: str, password: str, full_name: str = "", role: str = "patient") -> dict:
    conn = get_connection()
    cursor = conn.cursor()
    # Check duplicates
    cursor.execute("SELECT id FROM users WHERE username = ? OR email = ?", (username, email))
    if cursor.fetchone():
        conn.close()
        return {"error": "Username or email already exists"}
    salt = secrets.token_hex(16)
    pw_hash = _hash_password(password, salt)
    user_id = str(uuid.uuid4())[:8].upper()
    cursor.execute("""
        INSERT INTO users (id, username, email, password_hash, salt, role, full_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (user_id, username.lower(), email.lower(), pw_hash, salt, role, full_name,
          datetime.utcnow().isoformat()))
    conn.commit()
    conn.close()
    return {"id": user_id, "username": username, "role": role, "full_name": full_name}


def verify_user(username: str, password: str) -> dict:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE username = ? OR email = ?",
                   (username.lower(), username.lower()))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    user = dict(row)
    pw_hash = _hash_password(password, user["salt"])
    if pw_hash != user["password_hash"]:
        return None
    return {"id": user["id"], "username": user["username"],
            "role": user["role"], "full_name": user["full_name"], "email": user["email"]}


def get_all_users(limit: int = 50) -> list:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, username, email, role, full_name, created_at FROM users LIMIT ?", (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def save_case(data: dict) -> str:
    case_id = str(uuid.uuid4())[:8].upper()
    conn = get_connection()
    cursor = conn.cursor()
    import json
    cursor.execute("""
        INSERT INTO cases (
            id, user_id, symptoms, age, temperature, spo2, heart_rate,
            severity, score, confidence, triage_reason,
            possible_conditions, risk_flags, department, urgency,
            routing_reason, care_level, estimated_wait, shock_index,
            follow_up, steps, medications, home_care, emergency_flag, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        case_id,
        data.get("user_id"),
        data.get("symptoms", ""),
        data.get("age"),
        data.get("temperature"),
        data.get("spo2"),
        data.get("heart_rate"),
        data.get("severity", ""),
        data.get("score", 0),
        data.get("confidence", 0),
        data.get("triage_reason", ""),
        json.dumps(data.get("possible_conditions", [])),
        json.dumps(data.get("risk_flags", [])),
        data.get("department", ""),
        data.get("urgency", ""),
        data.get("routing_reason", ""),
        data.get("care_level", ""),
        data.get("estimated_wait", ""),
        data.get("shock_index"),
        data.get("follow_up", ""),
        json.dumps(data.get("steps", [])),
        json.dumps(data.get("medications", [])),
        json.dumps(data.get("home_care", [])),
        1 if data.get("emergency_flag") else 0,
        datetime.utcnow().isoformat()
    ))
    conn.commit()
    conn.close()
    return case_id


def get_case(case_id: str) -> dict:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM cases WHERE id = ?", (case_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    import json
    result = dict(row)
    for field in ["possible_conditions", "risk_flags", "steps", "medications", "home_care"]:
        try:
            result[field] = json.loads(result[field])
        except Exception:
            result[field] = []
    return result


def save_feedback(case_id: str, doctor_feedback: str, actual_diagnosis: str = "", rating: int = None) -> str:
    feedback_id = str(uuid.uuid4())[:8].upper()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO feedback (id, case_id, doctor_feedback, actual_diagnosis, rating, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        feedback_id, case_id, doctor_feedback,
        actual_diagnosis, rating,
        datetime.utcnow().isoformat()
    ))
    conn.commit()
    conn.close()
    return feedback_id


def get_all_cases(limit: int = 50) -> list:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM cases ORDER BY timestamp DESC LIMIT ?", (limit,))
    rows = cursor.fetchall()
    conn.close()
    import json
    results = []
    for row in rows:
        r = dict(row)
        for field in ["possible_conditions", "risk_flags", "steps", "medications", "home_care"]:
            try:
                r[field] = json.loads(r[field])
            except Exception:
                r[field] = []
        results.append(r)
    return results


def check_repeat_visit(symptoms: str, age: int, hours: int = 24) -> dict:
    """Check if a similar case was submitted in the last N hours."""
    conn = get_connection()
    cursor = conn.cursor()
    from datetime import datetime, timedelta
    cutoff = (datetime.utcnow() - timedelta(hours=hours)).isoformat()
    cursor.execute(
        "SELECT id, severity, timestamp FROM cases WHERE age = ? AND timestamp > ? ORDER BY timestamp DESC LIMIT 3",
        (age, cutoff)
    )
    rows = cursor.fetchall()
    conn.close()
    if rows:
        return {
            "repeat_visit": True,
            "previous_cases": [{"id": r["id"], "severity": r["severity"], "timestamp": r["timestamp"]} for r in rows],
            "warning": f"Patient (age {age}) had {len(rows)} case(s) in the last {hours}h — escalate priority"
        }
    return {"repeat_visit": False, "previous_cases": []}


# ── Hospital Assignment & Logic ───────────────────────────────────────────────

def get_available_doctors():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT d.id as doctor_id, u.full_name, d.specialty, d.status, d.current_load 
        FROM doctors d
        JOIN users u ON d.user_id = u.id
    """)
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_patient_history(user_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.doctor_id, u.full_name as doctor_name, a.scheduled_at
        FROM appointments a
        JOIN doctors d ON a.doctor_id = d.id
        JOIN users u ON d.user_id = u.id
        WHERE a.user_id = ? AND a.status = 'COMPLETED'
        ORDER BY a.scheduled_at DESC LIMIT 1
    """, (user_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def create_appointment(case_id, user_id, doctor_id, priority, scheduled_date=None, patient_phone=None):
    conn = get_connection()
    cursor = conn.cursor()

    # Preemption: critical patient bumps a lower-priority scheduled appointment
    if priority == 1:
        cursor.execute("""
            SELECT id FROM appointments
            WHERE doctor_id = ? AND status = 'SCHEDULED' AND priority > 1
            ORDER BY scheduled_at ASC LIMIT 1
        """, (doctor_id,))
        preempt = cursor.fetchone()
        if preempt:
            cursor.execute("UPDATE appointments SET status = 'RESCHEDULED' WHERE id = ?",
                           (preempt["id"],))

    appt_id = str(uuid.uuid4())[:8].upper()
    cursor.execute("""
        INSERT INTO appointments (id, case_id, user_id, doctor_id, priority, scheduled_at, scheduled_date, patient_phone)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (appt_id, case_id, user_id, doctor_id, priority,
          datetime.utcnow().isoformat(), scheduled_date, patient_phone))
    cursor.execute("UPDATE doctors SET current_load = current_load + 1 WHERE id = ?", (doctor_id,))
    conn.commit()
    conn.close()
    return appt_id


def get_doctor_queue(doctor_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.id as appointment_id, a.priority, a.status, a.scheduled_at,
               c.id as case_id, c.symptoms, c.severity, c.score, u.full_name as patient_name
        FROM appointments a
        JOIN cases c ON a.case_id = c.id
        JOIN users u ON c.user_id = u.id
        WHERE a.doctor_id = ? AND a.status IN ('SCHEDULED', 'RESCHEDULED')
        ORDER BY a.priority ASC, a.scheduled_at ASC
    """, (doctor_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]



def get_appointment_by_case(case_id: str) -> dict:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT a.*, u.full_name as doctor_name, d.specialty
        FROM appointments a
        JOIN doctors d ON a.doctor_id = d.id
        JOIN users u ON d.user_id = u.id
        WHERE a.case_id = ? AND a.status IN ('SCHEDULED','RESCHEDULED')
        ORDER BY a.scheduled_at DESC LIMIT 1
    """, (case_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def reschedule_appointment(case_id: str, new_doctor_id: str = None, new_date: str = None) -> dict:
    """Reschedule or change doctor for an existing appointment."""
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM appointments WHERE case_id = ?
        AND status IN ('SCHEDULED','RESCHEDULED')
        ORDER BY scheduled_at DESC LIMIT 1
    """, (case_id,))
    appt = cursor.fetchone()
    if not appt:
        conn.close()
        return {"error": "No active appointment found"}

    appt = dict(appt)
    update_doctor = new_doctor_id or appt["doctor_id"]
    update_date   = new_date or appt["scheduled_date"]

    cursor.execute("""
        UPDATE appointments SET doctor_id=?, scheduled_date=?, status='RESCHEDULED'
        WHERE id=?
    """, (update_doctor, update_date, appt["id"]))

    if new_doctor_id and new_doctor_id != appt["doctor_id"]:
        cursor.execute("UPDATE doctors SET current_load = MAX(0, current_load - 1) WHERE id=?",
                       (appt["doctor_id"],))
        cursor.execute("UPDATE doctors SET current_load = current_load + 1 WHERE id=?",
                       (new_doctor_id,))

    conn.commit()
    conn.close()
    return {"status": "rescheduled", "appointment_id": appt["id"],
            "new_doctor_id": update_doctor, "new_date": update_date}
