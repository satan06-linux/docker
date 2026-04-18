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

if __name__ == "__main__":
    print("Initializing AHTA database...")
    init_db()
    
    # Run with threaded=True to handle parallel polling from Patient and Hospital portals
    print("Starting AHTA Backend on http://localhost:5000")
    # Disable reloader for production-like demo stability on Windows
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True, use_reloader=False)
