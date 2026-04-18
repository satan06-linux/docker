import sqlite3
import os

DB_PATH = "triage.db"

def migrate():
    print(f"Connecting to {DB_PATH}...")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Check current columns in 'cases'
    cursor.execute("PRAGMA table_info(cases)")
    columns = [col[1] for col in cursor.fetchall()]
    print(f"Current columns: {columns}")
    
    new_cols = {
        "routing_reason": "TEXT",
        "care_level": "TEXT",
        "estimated_wait": "TEXT",
        "shock_index": "REAL",
        "follow_up": "TEXT"
    }
    
    for col_name, col_type in new_cols.items():
        if col_name not in columns:
            print(f"Adding column: {col_name} ({col_type})")
            try:
                cursor.execute(f"ALTER TABLE cases ADD COLUMN {col_name} {col_type}")
            except Exception as e:
                print(f"Error adding {col_name}: {e}")
        else:
            print(f"Column {col_name} already exists.")
            
    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    if os.path.exists(DB_PATH):
        migrate()
    else:
        print(f"Database {DB_PATH} not found. init_db will handle it.")
