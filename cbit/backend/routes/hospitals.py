from flask import Blueprint, request, jsonify
from services.osm_service import get_nearby_hospitals, geocode_city

hospitals_bp = Blueprint("hospitals", __name__)


@hospitals_bp.route("/hospitals", methods=["GET"])
def nearby_hospitals():
    """
    GET /hospitals?lat=17.3850&lon=78.4867&radius=5000
    OR  GET /hospitals?city=Hyderabad&radius=5000
    """
    lat = request.args.get("lat", type=float)
    lon = request.args.get("lon", type=float)
    city = request.args.get("city", type=str)
    radius = request.args.get("radius", default=5000, type=int)

    # Clamp radius
    radius = max(500, min(radius, 20000))

    if not lat or not lon:
        if city:
            lat, lon = geocode_city(city)
            if not lat:
                return jsonify({"error": f"Could not geocode city: {city}"}), 400
        else:
            # Default to Hyderabad for demo
            lat, lon = 17.3850, 78.4867

    hospitals = get_nearby_hospitals(lat, lon, radius)

    return jsonify({
        "query": {"lat": lat, "lon": lon, "radius_m": radius},
        "count": len(hospitals),
        "hospitals": hospitals
    }), 200
