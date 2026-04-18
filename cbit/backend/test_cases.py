"""
Mock test cases for AHTA backend.
Run: python test_cases.py
Make sure the server is running on port 5000 first.
"""
import requests
import json

BASE_URL = "http://localhost:5000"

TEST_CASES = [
    {
        "name": "🟡 Viral Fever",
        "payload": {
            "symptoms": "High fever, body aches, fatigue, sore throat, runny nose for 2 days",
            "age": 28,
            "temperature": 38.9,
            "spo2": 97,
            "heart_rate": 95
        }
    },
    {
        "name": "🔴 Chest Pain (HIGH RISK)",
        "payload": {
            "symptoms": "Severe chest pain radiating to left arm, shortness of breath, sweating, nausea",
            "age": 55,
            "temperature": 37.2,
            "spo2": 90,
            "heart_rate": 128
        }
    },
    {
        "name": "🟢 Mild Headache (LOW)",
        "payload": {
            "symptoms": "Mild headache, slight fatigue, no fever, been staring at screen all day",
            "age": 24,
            "temperature": 36.8,
            "spo2": 99,
            "heart_rate": 72
        }
    }
]


def run_tests():
    print("=" * 60)
    print("  AHTA Backend Test Suite")
    print("=" * 60)

    # Health check
    try:
        r = requests.get(f"{BASE_URL}/health", timeout=5)
        print(f"\n✅ Health Check: {r.json()['status'].upper()}\n")
    except Exception as e:
        print(f"\n❌ Server not reachable: {e}")
        print("   Make sure to run: python app.py\n")
        return

    case_ids = []

    for tc in TEST_CASES:
        print(f"\n{'─' * 50}")
        print(f"  Test: {tc['name']}")
        print(f"{'─' * 50}")

        try:
            r = requests.post(f"{BASE_URL}/triage", json=tc["payload"], timeout=30)
            result = r.json()

            if r.status_code == 200:
                print(f"  Case ID    : {result.get('case_id')}")
                print(f"  Severity   : {result.get('severity')}")
                print(f"  Score      : {result.get('score')}/100")
                print(f"  Confidence : {int(result.get('confidence', 0) * 100)}%")
                print(f"  Emergency  : {'🚨 YES' if result.get('emergency_flag') else '✅ No'}")
                print(f"  Department : {result.get('department')}")
                print(f"  Urgency    : {result.get('urgency')}")
                print(f"  Conditions : {', '.join(result.get('possible_conditions', []))}")
                print(f"  Latency    : {result.get('total_latency_ms')}ms")

                # Agent trace summary
                print(f"\n  Agent Pipeline:")
                for trace in result.get("agent_trace", []):
                    print(f"    [{trace['agent']}] -> {trace['latency_ms']}ms")

                case_ids.append(result.get("case_id"))
            else:
                print(f"  ❌ Error: {result}")

        except Exception as e:
            print(f"  ❌ Request failed: {e}")

    # Test hospital lookup
    print(f"\n{'─' * 50}")
    print("  Test: 🏥 Hospital Lookup (Hyderabad)")
    print(f"{'─' * 50}")
    try:
        r = requests.get(f"{BASE_URL}/hospitals?city=Hyderabad&radius=3000", timeout=15)
        result = r.json()
        print(f"  Found {result.get('count', 0)} hospitals")
        for h in result.get("hospitals", [])[:3]:
            print(f"    • {h['name']} — {h['distance_km']} km")
    except Exception as e:
        print(f"  ❌ Hospital lookup failed: {e}")

    # Test feedback
    if case_ids:
        print(f"\n{'─' * 50}")
        print("  Test: 📝 Feedback Submission")
        print(f"{'─' * 50}")
        try:
            r = requests.post(f"{BASE_URL}/feedback", json={
                "case_id": case_ids[0],
                "doctor_feedback": "AI triage was accurate. Patient had viral fever.",
                "actual_diagnosis": "Viral Upper Respiratory Infection",
                "rating": 5
            }, timeout=10)
            result = r.json()
            print(f"  Feedback ID: {result.get('feedback_id')}")
            print(f"  Message    : {result.get('message')}")
        except Exception as e:
            print(f"  ❌ Feedback failed: {e}")

    print(f"\n{'=' * 60}")
    print("  All tests complete!")
    print(f"{'=' * 60}\n")


if __name__ == "__main__":
    run_tests()
