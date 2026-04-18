# AHTA Backend — Agentic Healthcare Triage Assistant

## Setup

```bash
cd backend
pip install -r requirements.txt
```

Add your Groq API key to `.env`:
```
GROQ_API_KEY=your_key_here
```

## Run

```bash
python app.py
```

Server starts at `http://localhost:5000`

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/health` | Health check |
| POST | `/triage` | Run full agent pipeline |
| GET | `/cases` | List all cases |
| GET | `/cases/<id>` | Get single case |
| GET | `/hospitals` | Nearby hospitals (OSM) |
| POST | `/report` | Download PDF report |
| POST | `/feedback` | Submit doctor feedback |
| GET | `/feedback/stats` | Accuracy stats |

## Triage Request Example

```json
POST /triage
{
  "symptoms": "Chest pain, shortness of breath",
  "age": 55,
  "temperature": 37.2,
  "spo2": 90,
  "heart_rate": 128
}
```

## Test

```bash
python test_cases.py
```

## Agent Pipeline

```
INPUT → TriageAgent → DiagnosisAgent → RoutingAgent → RecommendationAgent → OUTPUT
```

Each agent calls Groq (llama3-70b-8192) with fallback to llama3-8b-8192, then rule-based fallback.
