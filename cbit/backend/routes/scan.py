"""
Face Scan Analysis — OpenCV Clinical Signals
=============================================
Receives a base64 JPEG frame from the browser camera.
Analyzes using OpenCV + Haar cascades for:

1. Pallor detection   — skin RGB analysis (low red channel = pallor/anemia)
2. Cyanosis detection — blue-tinted skin (low oxygen)
3. Eye openness ratio — drowsiness / altered consciousness
4. Facial symmetry    — asymmetry can indicate stroke (FAST test)
5. Skin flush         — high red channel = fever/inflammation

Returns clinical signals as JSON.
No ML model needed — pure OpenCV geometry + color analysis.
"""

from flask import Blueprint, request, jsonify
import base64
import numpy as np

scan_bp = Blueprint("scan", __name__)


def _decode_frame(b64_data: str):
    """Decode base64 image to numpy array."""
    # Strip data URL prefix if present
    if "," in b64_data:
        b64_data = b64_data.split(",", 1)[1]
    img_bytes = base64.b64decode(b64_data)
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    try:
        import cv2
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        return img
    except Exception:
        return None


def _analyze_skin_color(face_roi):
    """
    Analyze mean RGB of face region.
    Returns pallor, cyanosis, flush signals.
    """
    import cv2
    # Convert to RGB (OpenCV is BGR)
    rgb = cv2.cvtColor(face_roi, cv2.COLOR_BGR2RGB)
    mean_r = float(np.mean(rgb[:, :, 0]))
    mean_g = float(np.mean(rgb[:, :, 1]))
    mean_b = float(np.mean(rgb[:, :, 2]))

    signals = []
    skin_notes = []

    # Pallor: low red relative to green (normal skin has R > G > B)
    if mean_r < 140 and mean_r < mean_g * 1.05:
        signals.append("pallor")
        skin_notes.append(f"Possible pallor detected (R={mean_r:.0f})")

    # Cyanosis: blue channel elevated relative to red
    if mean_b > mean_r * 0.85 and mean_b > 100:
        signals.append("cyanosis")
        skin_notes.append(f"Possible cyanosis (B={mean_b:.0f} > R={mean_r:.0f})")

    # Flush/fever: very high red channel
    if mean_r > 200 and mean_r > mean_g * 1.3:
        signals.append("flush")
        skin_notes.append(f"Skin flush detected (R={mean_r:.0f}) — possible fever/inflammation")

    return signals, skin_notes, {"r": round(mean_r, 1), "g": round(mean_g, 1), "b": round(mean_b, 1)}


def _eye_openness_ratio(eye_roi):
    """
    Estimate eye openness using pixel intensity variance.
    Closed eye = low variance (uniform dark). Open eye = high variance.
    Returns ratio 0.0 (closed) to 1.0 (fully open).
    """
    if eye_roi is None or eye_roi.size == 0:
        return 0.5
    gray = eye_roi.mean(axis=2) if eye_roi.ndim == 3 else eye_roi
    variance = float(np.var(gray))
    # Normalize: variance < 200 = likely closed, > 800 = open
    ratio = min(1.0, max(0.0, (variance - 200) / 600))
    return round(ratio, 2)


def _facial_symmetry(face_img, left_eye, right_eye):
    """
    Rough symmetry check: compare left vs right half brightness.
    Significant asymmetry can indicate facial droop (stroke indicator).
    Returns asymmetry score 0.0 (symmetric) to 1.0 (very asymmetric).
    """
    import cv2
    h, w = face_img.shape[:2]
    mid = w // 2
    left_half  = cv2.cvtColor(face_img[:, :mid],  cv2.COLOR_BGR2GRAY)
    right_half = cv2.cvtColor(face_img[:, mid:],  cv2.COLOR_BGR2GRAY)
    # Flip right half to compare
    right_flipped = np.fliplr(right_half)
    min_w = min(left_half.shape[1], right_flipped.shape[1])
    diff = np.abs(left_half[:, :min_w].astype(float) - right_flipped[:, :min_w].astype(float))
    asymmetry = float(np.mean(diff)) / 255.0
    return round(asymmetry, 3)


@scan_bp.route("/scan/face", methods=["POST"])
def analyze_face():
    """
    POST { frame: "<base64 JPEG>" }
    Returns clinical signals from face analysis.
    """
    try:
        import cv2
    except ImportError:
        return jsonify({
            "available": False,
            "error": "opencv-python not installed. Run: pip install opencv-python-headless"
        }), 200

    data = request.get_json()
    if not data or not data.get("frame"):
        return jsonify({"error": "frame required"}), 400

    img = _decode_frame(data["frame"])
    if img is None:
        return jsonify({"error": "Could not decode image"}), 400

    h, w = img.shape[:2]

    # ── Face detection ────────────────────────────────────────────────
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    face_cascade = cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    )
    eye_cascade = cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_eye.xml"
    )

    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(80, 80))

    if len(faces) == 0:
        return jsonify({
            "face_detected": False,
            "signals":       [],
            "notes":         ["No face detected — ensure good lighting and face the camera"],
            "clinical_flags": [],
        }), 200

    # Use the largest face
    x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])
    face_roi  = img[y:y+fh, x:x+fw]
    face_gray = gray[y:y+fh, x:x+fw]

    # ── Skin color analysis ───────────────────────────────────────────
    skin_signals, skin_notes, rgb_vals = _analyze_skin_color(face_roi)

    # ── Eye detection + openness ──────────────────────────────────────
    eyes = eye_cascade.detectMultiScale(face_gray, scaleFactor=1.1, minNeighbors=3, minSize=(20, 20))
    eye_ratios = []
    for (ex, ey, ew, eh) in eyes[:2]:
        eye_roi = face_roi[ey:ey+eh, ex:ex+ew]
        eye_ratios.append(_eye_openness_ratio(eye_roi))

    avg_eye_openness = round(sum(eye_ratios) / len(eye_ratios), 2) if eye_ratios else 0.5
    drowsy = avg_eye_openness < 0.35

    # ── Facial symmetry ───────────────────────────────────────────────
    left_eye  = eyes[0] if len(eyes) > 0 else None
    right_eye = eyes[1] if len(eyes) > 1 else None
    asymmetry = _facial_symmetry(face_roi, left_eye, right_eye)
    stroke_flag = asymmetry > 0.18

    # ── Compile signals ───────────────────────────────────────────────
    signals       = list(skin_signals)
    notes         = list(skin_notes)
    clinical_flags = []

    if drowsy:
        signals.append("drowsiness")
        notes.append(f"Low eye openness ({avg_eye_openness:.2f}) — possible drowsiness or altered consciousness")
        clinical_flags.append("Possible altered consciousness — monitor closely")

    if stroke_flag:
        signals.append("facial_asymmetry")
        notes.append(f"Facial asymmetry detected ({asymmetry:.3f}) — possible neurological concern")
        clinical_flags.append("Facial asymmetry — consider stroke screening (FAST test)")

    if "pallor" in signals:
        clinical_flags.append("Pallor detected — possible anemia, shock, or poor perfusion")

    if "cyanosis" in signals:
        clinical_flags.append("Possible cyanosis — check SpO2 immediately")

    if "flush" in signals:
        clinical_flags.append("Skin flush — consistent with fever or hypertension")

    # Severity hint based on signals
    severity_hint = "LOW"
    if "cyanosis" in signals or stroke_flag:
        severity_hint = "HIGH"
    elif "pallor" in signals or drowsy:
        severity_hint = "MODERATE"

    return jsonify({
        "face_detected":      True,
        "signals":            signals,
        "notes":              notes,
        "clinical_flags":     clinical_flags,
        "severity_hint":      severity_hint,
        "metrics": {
            "skin_rgb":          rgb_vals,
            "eye_openness":      avg_eye_openness,
            "facial_asymmetry":  asymmetry,
            "eyes_detected":     len(eyes),
        },
    }), 200
