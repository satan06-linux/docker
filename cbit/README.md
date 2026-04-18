# AHTA — Agentic Healthcare Triage Assistant

> AI-powered multi-agent triage system built for the healthcare domain.
> Assesses patient severity, diagnoses conditions, routes to care, and recommends actions — in under 3 seconds.

---

## Architecture

```
Patient Input → TriageAgent → DiagnosisAgent → RoutingAgent → RecommendationAgent → Output
```

Each agent calls Groq LLM (`llama-3.3-70b-versatile`) with rule-based fallback.

---

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19 + Vite + Tailwind + Framer Motion |
| Backend  | Python Flask + SQLite3 |
| AI       | Groq API (llama-3.3-70b-versatile) |
| Map      | Leaflet + OpenStreetMap (Overpass API) |
| Auth     | JWT (HS256, 32-byte secret) |
| PDF      | fpdf2 |

---

## Setup

### Backend
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Add your GROQ_API_KEY and JWT_SECRET to .env
python app.py
```

### Frontend
```bash
cd triage
npm install
npm run dev
```

---

## API Routes

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/auth/login` | Login, returns JWT |
| POST | `/auth/signup` | Register new patient |
| GET  | `/auth/verify` | Validate JWT |
| POST | `/triage` | Run 4-agent pipeline |
| GET  | `/cases` | List all cases |
| GET  | `/hospitals` | Nearby hospitals (OSM) |
| POST | `/report` | Download PDF report |
| POST | `/feedback` | Submit doctor feedback |
| GET  | `/feedback/stats` | Accuracy stats |
| GET  | `/learning/insights` | Outcome learning data |

---

## Demo Accounts

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin123` |
| Doctor | `doctor` | `ahta2024` |
| Patient | `patient` | `patient1` |

---

## Emergency Test Case

```json
{
  "symptoms": "Severe chest pain radiating to left arm, sweating, nausea",
  "age": 58,
  "temperature": 37.1,
  "spo2": 89,
  "heart_rate": 134
}
```
