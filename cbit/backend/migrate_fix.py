import sqlite3
from config import DATABASE_PATH

def migrate():
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    
    print("Dropping legacy hospital tables for clean migration...")
    cursor.execute("DROP TABLE IF EXISTS appointments")
    cursor.execute("DROP TABLE IF EXISTS doctors")
    
    conn.commit()
    conn.close()
    print("Migration cleanup done.")

if __name__ == "__main__":
    migrate()
