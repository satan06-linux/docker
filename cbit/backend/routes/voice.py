from flask import Blueprint, request, jsonify
from services.voice_alert import speak_alert

voice_bp = Blueprint('voice', __name__)

@voice_bp.route('/announce', methods=['POST'])
def announce():
    """
    Manually trigger a voice announcement.
    Payload: {"message": "Hello world", "rate": 160}
    """
    data = request.json or {}
    message = data.get('message')
    rate = data.get('rate', 160)
    
    if not message:
        return jsonify({"error": "Message is required"}), 400
        
    speak_alert(message, rate=rate)
    return jsonify({"status": "Announcement triggered"}), 200
