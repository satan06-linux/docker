from flask import Blueprint, request, jsonify
from models.db import create_user, verify_user, get_all_users
from services.jwt_service import create_token, require_admin

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/auth/login", methods=["POST"])
def login():
    data = request.get_json()
    if not data or not data.get("username") or not data.get("password"):
        return jsonify({"error": "Username and password required"}), 400

    user = verify_user(data["username"], data["password"])
    if not user:
        return jsonify({"error": "Invalid username or password"}), 401

    token = create_token(user)
    return jsonify({
        "success": True,
        "token": token,
        "user": {
            "id":        user["id"],
            "username":  user["username"],
            "role":      user["role"],
            "full_name": user["full_name"],
            "email":     user["email"],
        }
    }), 200


@auth_bp.route("/auth/signup", methods=["POST"])
def signup():
    data = request.get_json()
    for f in ["username", "email", "password"]:
        if not data or not data.get(f):
            return jsonify({"error": f"{f} is required"}), 400

    username  = str(data["username"]).strip().lower()
    email     = str(data["email"]).strip().lower()
    password  = str(data["password"])
    full_name = str(data.get("full_name", "")).strip()

    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if len(username) < 3:
        return jsonify({"error": "Username must be at least 3 characters"}), 400
    if "@" not in email:
        return jsonify({"error": "Invalid email address"}), 400

    result = create_user(username, email, password, full_name, "patient")
    if "error" in result:
        return jsonify(result), 409

    # Auto-login: return token immediately
    token = create_token(result)
    return jsonify({
        "success": True,
        "token":   token,
        "user":    result,
        "message": "Account created successfully"
    }), 201


@auth_bp.route("/auth/verify", methods=["GET"])
def verify_token_route():
    """Frontend can call this to check if token is still valid."""
    from services.jwt_service import _extract_token, decode_token
    import jwt as pyjwt
    token = _extract_token()
    if not token:
        return jsonify({"valid": False}), 401
    try:
        payload = decode_token(token)
        return jsonify({"valid": True, "user": payload}), 200
    except pyjwt.ExpiredSignatureError:
        return jsonify({"valid": False, "error": "expired"}), 401
    except pyjwt.InvalidTokenError:
        return jsonify({"valid": False, "error": "invalid"}), 401


@auth_bp.route("/auth/users", methods=["GET"])
@require_admin
def list_users():
    users = get_all_users()
    return jsonify({"users": users, "count": len(users)}), 200
