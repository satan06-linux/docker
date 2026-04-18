import sys
import os
import io
import time
import traceback
from flask import Flask, jsonify, request
from flask_cors import CORS

# --- Windows UTF-8 Stabilization ---
if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# Ensure backend root is on path
sys.path.insert(0, os.path.dirname(__file__))

from models.db import init_db
from routes.triage import triage_bp
from routes.hospitals import hospitals_bp
from routes.report import report_bp
from routes.feedback import feedback_bp
from routes.hospital import hospital_bp
from routes.voice import voice_bp
from routes.sms import sms_bp
from routes.auth import auth_bp
from routes.learning import learning_bp
from routes.scan import scan_bp
from routes.sos import sos_bp

app = Flask(__name__)

# Super-permissive CORS for hackathon stability
CORS(app, supports_credentials=True, origins="*")

@app.errorhandler(Exception)
def handle_exception(e):
    """Global error handler to prevent process death."""
    error_msg = traceback.format_exc()
    with open("fatal_error.log", "a", encoding="utf-8") as f:
        f.write(f"\n[{time.ctime()}] FATAL CRASH PREVENTED: \n{error_msg}\n")
    return jsonify({"error": "Global Server Error", "detail": str(e)}), 500

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "UP", "timestamp": time.time()}), 200

# Minimal logging to avoid console crashes
@app.before_request
def log_request_basic():
    if request.path != "/hospital/global-stats": # Don't spam stats
        print(f"[REQ] {request.method} {request.path}")

# Register all systems
app.register_blueprint(triage_bp)
app.register_blueprint(hospitals_bp)
app.register_blueprint(report_bp)
app.register_blueprint(feedback_bp)
app.register_blueprint(hospital_bp)
app.register_blueprint(voice_bp)
app.register_blueprint(sms_bp)
app.register_blueprint(auth_bp)
app.register_blueprint(learning_bp)
app.register_blueprint(scan_bp)
app.register_blueprint(sos_bp)

if __name__ == "__main__":
    print("Initializing AHTA database...")
    init_db()

    # Start autonomous background agents
    from agents.watchdog_agent import start as start_watchdog
    start_watchdog()
    print("[AHTA] WatchdogAgent started — monitoring every 60s")

    print("Starting AHTA Backend on http://localhost:5000")
    app.run(host="0.0.0.0", port=int(__import__(\"os\").getenv(\"PORT\", 5000)), debug=False, threaded=True, use_reloader=False)
