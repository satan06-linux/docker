#!/usr/bin/env python3
"""
AHTA — Start All Services
==========================
Runs all 4 services simultaneously with a single command:

    python start.py

Services started:
  [BACKEND]  Flask API          → http://localhost:5000
  [TRIAGE]   Patient Portal     → http://localhost:5173
  [HOSPITAL] Hospital Portal    → http://localhost:5174
  [FITBIT]   Fitbit OAuth proxy → http://localhost:3001

Press Ctrl+C to stop all services cleanly.
"""

import subprocess
import threading
import sys
import os
import signal
import time
import shutil

# ── Color codes ───────────────────────────────────────────────────────────────
COLORS = {
    "BACKEND":  "\033[36m",   # Cyan
    "TRIAGE":   "\033[35m",   # Magenta
    "HOSPITAL": "\033[33m",   # Yellow
    "FITBIT":   "\033[32m",   # Green
    "SYSTEM":   "\033[34m",   # Blue
    "ERROR":    "\033[31m",   # Red
    "RESET":    "\033[0m",
}

def log(name, msg, error=False):
    color = COLORS.get("ERROR" if error else name, COLORS["SYSTEM"])
    reset = COLORS["RESET"]
    prefix = f"{color}[{name:8s}]{reset}"
    print(f"{prefix} {msg}", flush=True)

# ── Service definitions ───────────────────────────────────────────────────────
BASE = os.path.dirname(os.path.abspath(__file__))

SERVICES = [
    {
        "name":    "BACKEND",
        "cwd":     os.path.join(BASE, "cbit", "backend"),
        "cmd":     [sys.executable, "app.py"],
        "check":   "python",
        "url":     "http://localhost:5000",
    },
    {
        "name":    "TRIAGE",
        "cwd":     os.path.join(BASE, "cbit", "triage"),
        "cmd":     ["npm", "run", "dev"],
        "check":   "npm",
        "url":     "http://localhost:5173",
    },
    {
        "name":    "HOSPITAL",
        "cwd":     os.path.join(BASE, "hospital-portal"),
        "cmd":     ["npm", "run", "dev"],
        "check":   "npm",
        "url":     "http://localhost:5174",
    },
    {
        "name":    "FITBIT",
        "cwd":     os.path.join(BASE, "cbit", "fitbit-service"),
        "cmd":     ["node", "index.js"],
        "check":   "node",
        "url":     "http://localhost:3001",
    },
]

processes = []

# ── Dependency check ──────────────────────────────────────────────────────────
def check_deps():
    missing = []
    for tool in ["npm", "node"]:
        if not shutil.which(tool):
            missing.append(tool)
    if missing:
        log("SYSTEM", f"Missing tools: {', '.join(missing)}", error=True)
        log("SYSTEM", "Install Node.js from https://nodejs.org", error=True)
        sys.exit(1)

    # Check node_modules exist
    for svc in SERVICES:
        if svc["check"] == "npm":
            nm = os.path.join(svc["cwd"], "node_modules")
            if not os.path.isdir(nm):
                log("SYSTEM", f"node_modules missing in {svc['cwd']}")
                log("SYSTEM", f"Running npm install for {svc['name']}...")
                result = subprocess.run(
                    ["npm", "install"],
                    cwd=svc["cwd"],
                    capture_output=True, text=True
                )
                if result.returncode != 0:
                    log("SYSTEM", f"npm install failed for {svc['name']}: {result.stderr}", error=True)
                    sys.exit(1)
                log("SYSTEM", f"npm install done for {svc['name']}")

# ── Stream output from a process ──────────────────────────────────────────────
def stream(proc, name):
    for line in iter(proc.stdout.readline, ""):
        line = line.rstrip()
        if line:
            log(name, line)
    for line in iter(proc.stderr.readline, ""):
        line = line.rstrip()
        if line:
            log(name, line, error=True)

# ── Start a service ───────────────────────────────────────────────────────────
def start_service(svc):
    name = svc["name"]
    log("SYSTEM", f"Starting {name} → {svc['url']}")
    try:
        # On Windows, npm needs shell=True
        use_shell = sys.platform == "win32" and svc["check"] == "npm"
        cmd = svc["cmd"]
        if use_shell:
            cmd = " ".join(cmd)

        proc = subprocess.Popen(
            cmd,
            cwd=svc["cwd"],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
            shell=use_shell,
            env={**os.environ, "FORCE_COLOR": "1", "PYTHONUNBUFFERED": "1"},
        )
        processes.append(proc)

        # Stream logs in background thread
        t = threading.Thread(target=stream, args=(proc, name), daemon=True)
        t.start()

        return proc
    except Exception as e:
        log(name, f"Failed to start: {e}", error=True)
        return None

# ── Shutdown handler ──────────────────────────────────────────────────────────
def shutdown(sig=None, frame=None):
    print()
    log("SYSTEM", "Shutting down all services...")
    for proc in processes:
        try:
            if proc.poll() is None:
                proc.terminate()
        except Exception:
            pass

    # Give them 3s to terminate gracefully
    time.sleep(3)
    for proc in processes:
        try:
            if proc.poll() is None:
                proc.kill()
        except Exception:
            pass

    log("SYSTEM", "All services stopped. Goodbye.")
    sys.exit(0)

# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    # Windows: enable ANSI colors
    if sys.platform == "win32":
        os.system("color")

    print()
    print(f"{COLORS['SYSTEM']}{'='*60}")
    print("  AHTA — Agentic Healthcare Triage Assistant")
    print("  Starting all services...")
    print(f"{'='*60}{COLORS['RESET']}")
    print()

    check_deps()

    signal.signal(signal.SIGINT,  shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    # Start all services with a small stagger so logs don't collide
    for i, svc in enumerate(SERVICES):
        start_service(svc)
        if i < len(SERVICES) - 1:
            time.sleep(0.5)

    print()
    log("SYSTEM", "All services started!")
    log("SYSTEM", f"Patient Portal   → http://localhost:5173")
    log("SYSTEM", f"Hospital Portal  → http://localhost:5174")
    log("SYSTEM", f"Backend API      → http://localhost:5000")
    log("SYSTEM", f"Fitbit Service   → http://localhost:3001")
    print()
    log("SYSTEM", "Press Ctrl+C to stop all services")
    print()

    # Keep main thread alive, monitor for crashed processes
    while True:
        time.sleep(5)
        for proc in processes:
            if proc.poll() is not None:
                # A process died — find which one
                for svc in SERVICES:
                    pass  # logs already streamed
        # Check if all processes died
        if all(p.poll() is not None for p in processes):
            log("SYSTEM", "All processes have exited.", error=True)
            break

if __name__ == "__main__":
    main()
