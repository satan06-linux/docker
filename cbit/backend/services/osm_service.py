import requests

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"


def get_nearby_hospitals(lat: float, lon: float, radius_m: int = 5000) -> list:
    """
    Query OpenStreetMap Overpass API for hospitals near given coordinates.
    Returns list of hospital dicts with name, lat, lon, distance.
    """
    query = f"""
    [out:json][timeout:15];
    (
      node["amenity"="hospital"](around:{radius_m},{lat},{lon});
      way["amenity"="hospital"](around:{radius_m},{lat},{lon});
      node["amenity"="clinic"](around:{radius_m},{lat},{lon});
    );
    out center 10;
    """
    try:
        resp = requests.post(OVERPASS_URL, data={"data": query}, timeout=15)
        resp.raise_for_status()
        elements = resp.json().get("elements", [])

        hospitals = []
        for el in elements:
            tags = el.get("tags", {})
            name = tags.get("name") or tags.get("name:en") or "Unnamed Hospital"

            # Get coordinates
            if el["type"] == "node":
                h_lat, h_lon = el.get("lat"), el.get("lon")
            else:
                center = el.get("center", {})
                h_lat, h_lon = center.get("lat"), center.get("lon")

            if not h_lat or not h_lon:
                continue

            distance_km = _haversine(lat, lon, h_lat, h_lon)
            hospitals.append({
                "name": name,
                "lat": h_lat,
                "lon": h_lon,
                "distance_km": round(distance_km, 2),
                "phone": tags.get("phone", tags.get("contact:phone", "N/A")),
                "emergency": tags.get("emergency", "unknown"),
                "type": tags.get("amenity", "hospital")
            })

        hospitals.sort(key=lambda x: x["distance_km"])
        return hospitals[:8]

    except Exception as e:
        print(f"[OSMService] Error fetching hospitals: {e}")
        return _fallback_hospitals(lat, lon)


def geocode_city(city: str) -> tuple:
    """Convert city name to lat/lon using Nominatim."""
    try:
        resp = requests.get(
            NOMINATIM_URL,
            params={"q": city, "format": "json", "limit": 1},
            headers={"User-Agent": "AHTA-Triage/1.0"},
            timeout=10
        )
        results = resp.json()
        if results:
            return float(results[0]["lat"]), float(results[0]["lon"])
    except Exception as e:
        print(f"[OSMService] Geocode failed: {e}")
    return None, None


def _haversine(lat1, lon1, lat2, lon2) -> float:
    """Calculate distance in km between two coordinates."""
    from math import radians, sin, cos, sqrt, atan2
    R = 6371
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat/2)**2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2)**2
    return R * 2 * atan2(sqrt(a), sqrt(1 - a))


def _fallback_hospitals(lat: float, lon: float) -> list:
    """Return mock hospitals if OSM is unreachable."""
    return [
        {"name": "City General Hospital", "lat": lat + 0.01, "lon": lon + 0.01,
         "distance_km": 1.2, "phone": "108", "emergency": "yes", "type": "hospital"},
        {"name": "Apollo Medical Center", "lat": lat - 0.02, "lon": lon + 0.015,
         "distance_km": 2.8, "phone": "N/A", "emergency": "yes", "type": "hospital"},
        {"name": "Community Health Clinic", "lat": lat + 0.03, "lon": lon - 0.01,
         "distance_km": 3.5, "phone": "N/A", "emergency": "no", "type": "clinic"},
    ]
