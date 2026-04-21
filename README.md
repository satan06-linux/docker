# AHTA — Agentic Healthcare Triage Assistant

> AI-powered multi-agent triage system with hospital coordination, autonomous scheduling, emergency SOS, and multi-language support.

---

## Quick Start

### Option 1 — Python (local development)
```bash
python start.py
```

### Option 2 — Docker
```bash
docker compose up --build
```

---

## Services & URLs

| Service | Local URL | Description |
|---|---|---|
| Patient Portal | http://localhost:5173 | Patient intake, triage, dashboard |
| Hospital Portal | http://localhost:5174 | Doctor assignment, queue management |
| Backend API | http://localhost:5000 | Flask REST API |
| Fitbit Service | http://localhost:3001 | Fitbit OAuth proxy |

---

## Environment Files Required

### 1. `cbit/backend/.env` ← **Required**

Create this file manually (never committed to git):

```env
# Groq AI — get free key at https://console.groq.com
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# JWT Secret — any random 32+ character string
JWT_SECRET=your_random_secret_here_min_32_chars

# Twilio SMS — sign up free at https://twilio.com
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_FROM_NUMBER=+1xxxxxxxxxx

# Emergency contacts — all receive SOS simultaneously
EMERGENCY_ALERT_TO=+91xxxxxxxxxx        # Primary (required)
EMERGENCY_ALERT_TO_2=+91xxxxxxxxxx      # Secondary (optional)
EMERGENCY_ALERT_TO_3=                   # Optional
EMERGENCY_ALERT_TO_4=                   # Optional
EMERGENCY_ALERT_TO_5=                   # Optional
```

### 2. `cbit/fitbit-service/.env` ← **Required for Fitbit**

```env
# Get from https://dev.fitbit.com/apps/new
FITBIT_CLIENT_ID=your_client_id
FITBIT_CLIENT_SECRET=your_client_secret
FITBIT_REDIRECT_URI=http://localhost:3001/fitbit/callback
PORT=3001
```

**Fitbit App Setup:**
1. Go to https://dev.fitbit.com/apps/new
2. Set **OAuth 2.0 Application Type** → `Personal`
3. Set **Callback URL** → `http://localhost:3001/fitbit/callback`
4. Check scopes: `Heartrate` + `Profile`

---

## Project Structure

```
aimodel/
├── start.py                    # Run all services with one command
├── docker-compose.yml          # Docker orchestration
├── railway.toml                # Railway deployment config
├── DOCKER.md                   # Docker setup guide
│
├── cbit/
│   ├── .gitignore
│   │
│   ├── backend/                # Flask API (Python)
│   │   ├── .env                # ← CREATE THIS (see above)
│   │   ├── .env.example        # Template
│   │   ├── Dockerfile
│   │   ├── requirements.txt
│   │   ├── app.py              # Flask app entry point
│   │   ├── config.py           # Config & thresholds
│   │   ├── thresholds.json     # Dynamic triage thresholds
│   │   │
│   │   ├── agents/             # AI Agent pipeline
│   │   │   ├── triage_agent.py         # Severity scoring (LLM + Rules + ML)
│   │   │   ├── diagnosis_agent.py      # Differential diagnosis
│   │   │   ├── routing_agent.py        # Department routing
│   │   │   ├── recommendation_agent.py # Tests, meds, steps
│   │   │   ├── verification_agent.py   # Symptom credibility check
│   │   │   ├── scheduling_agent.py     # Auto doctor assignment
│   │   │   ├── watchdog_agent.py       # Background monitor
│   │   │   └── bed_management_agent.py # Department capacity
│   │   │
│   │   ├── routes/             # API endpoints
│   │   │   ├── auth.py         # POST /auth/login, /auth/signup
│   │   │   ├── triage.py       # POST /triage, GET /cases/:id
│   │   │   ├── hospital.py     # Hospital portal endpoints
│   │   │   ├── hospitals.py    # GET /hospitals (OSM)
│   │   │   ├── sms.py          # POST /sms/emergency, /sms/reply
│   │   │   ├── sos.py          # POST /sos (emergency button)
│   │   │   ├── scan.py         # POST /scan/face (OpenCV)
│   │   │   ├── report.py       # POST /report (PDF)
│   │   │   ├── feedback.py     # POST /feedback
│   │   │   ├── learning.py     # GET /learning/insights
│   │   │   └── voice.py        # POST /announce
│   │   │
│   │   ├── services/
│   │   │   ├── groq_service.py     # Groq LLM calls
│   │   │   ├── sms_service.py      # Twilio SMS escalation
│   │   │   ├── osm_service.py      # OpenStreetMap hospitals
│   │   │   ├── pdf_service.py      # PDF report generation
│   │   │   ├── jwt_service.py      # JWT auth
│   │   │   └── voice_alert.py      # Voice announcements
│   │   │
│   │   ├── models/
│   │   │   └── db.py           # SQLite schema + queries
│   │   │
│   │   ├── ml/
│   │   │   ├── predictor.py    # 5-model CVD ensemble
│   │   │   └── model/          # Trained model files (.pt, .pkl)
│   │   │
│   │   └── utils/
│   │       └── validators.py
│   │
│   ├── triage/                 # Patient Portal (React + Vite)
│   │   ├── Dockerfile
│   │   ├── nginx.conf
│   │   ├── package.json
│   │   ├── vite.config.js
│   │   ├── tailwind.config.js
│   │   │
│   │   ├── public/
│   │   │   └── models/         # face-api.js model files
│   │   │
│   │   └── src/
│   │       ├── api.js          # Backend API calls
│   │       ├── App.jsx         # Router + AppShell
│   │       ├── main.jsx        # Entry point
│   │       │
│   │       ├── pages/
│   │       │   ├── LandingPage.jsx
│   │       │   ├── LoginPage.jsx
│   │       │   ├── SignupPage.jsx
│   │       │   ├── IntakePage.jsx      # Patient intake form
│   │       │   ├── Dashboard.jsx       # Triage results
│   │       │   ├── AdminPanel.jsx      # Admin/doctor view
│   │       │   ├── PrivacyPolicy.jsx
│   │       │   └── TermsOfService.jsx
│   │       │
│   │       ├── components/
│   │       │   ├── Card3D.jsx          # 3D tilt card
│   │       │   ├── SOSButton.jsx       # Emergency SOS
│   │       │   ├── LanguageSelector.jsx
│   │       │   ├── LanguageWelcome.jsx # First-visit language picker
│   │       │   ├── ThemeToggle.jsx     # Dark/light mode
│   │       │   ├── TTSPlayer.jsx       # Voice readback
│   │       │   ├── SymptomVerifier.jsx # AI verification questions
│   │       │   ├── FaceScanAnalyzer.jsx # OpenCV face scan
│   │       │   ├── LiveVitalsMonitor.jsx # Camera rPPG
│   │       │   ├── PainScoreDetector.jsx # Face expression pain
│   │       │   ├── MultiModalAssessor.jsx # Audio biomarkers
│   │       │   ├── FitbitSync.jsx      # Fitbit OAuth
│   │       │   ├── VoiceButton.jsx     # Speech-to-text
│   │       │   ├── VisionScanner.jsx   # OCR scanner
│   │       │   ├── MapCard.jsx         # Hospital map
│   │       │   ├── AgentDebate.jsx     # Agent trace viewer
│   │       │   ├── Navbar.jsx
│   │       │   ├── SMSAlert.jsx
│   │       │   ├── EmergencyPanel.jsx
│   │       │   ├── RiskCard.jsx
│   │       │   ├── SeverityGauge.jsx
│   │       │   ├── ExplainCard.jsx
│   │       │   ├── SuggestionCard.jsx
│   │       │   ├── TrendChart.jsx
│   │       │   ├── ThresholdPanel.jsx
│   │       │   └── LiveAgentStepper.jsx
│   │       │
│   │       └── hooks/
│   │           ├── useAuth.js
│   │           ├── useLanguage.jsx     # 8-language i18n
│   │           ├── useTheme.js         # Dark/light mode
│   │           └── useTTS.js           # Text-to-speech
│   │
│   └── fitbit-service/         # Fitbit OAuth Proxy (Node.js)
│       ├── .env                # ← CREATE THIS (see above)
│       ├── .env.example
│       ├── Dockerfile
│       ├── index.js
│       └── package.json
│
└── hospital-portal/            # Hospital Portal (React + Vite)
    ├── Dockerfile
    ├── nginx.conf
    ├── package.json
    ├── vite.config.js
    ├── postcss.config.js
    │
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        │
        ├── pages/
        │   └── HospitalDashboard.jsx   # Main hospital view
        │
        └── components/
            └── ClinicalFileModal.jsx   # Patient file (3 tabs)
```

---

## Demo Accounts

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Doctor | `doctor_er` | `ahta2024` |
| Patient | `patient` | `patient1` |

---

## API Endpoints

| Method | Route | Description |
|---|---|---|
| POST | `/auth/login` | Login → JWT |
| POST | `/auth/signup` | Register |
| POST | `/triage` | Run 4-agent pipeline |
| POST | `/triage/questions` | Get verification questions |
| GET | `/cases/:id` | Get single case |
| GET | `/hospitals` | Nearby hospitals (OSM) |
| POST | `/report` | Download PDF |
| POST | `/feedback` | Submit doctor rating |
| GET | `/learning/insights` | Threshold analysis |
| POST | `/sos` | Emergency SOS trigger |
| POST | `/scan/face` | OpenCV face analysis |
| POST | `/sms/emergency` | Trigger emergency SMS |
| POST | `/sms/reply` | Twilio webhook (hospital reply) |
| POST | `/sms/patient-reply` | Patient reschedule via SMS |
| GET | `/hospital/doctors` | List doctors with schedules |
| POST | `/hospital/assign` | Assign doctor to case |
| POST | `/hospital/verify-vitals` | Nurse re-verification + re-diagnose |
| GET | `/hospital/cases` | All cases browser |
| GET | `/hospital/incoming` | Incoming emergency transfers |
| GET | `/hospital/bed-status` | Department occupancy |
| GET | `/hospital/watchdog-log` | Escalation events |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Patient Frontend | React 19 + Vite 5 + Tailwind 4 + Framer Motion |
| Hospital Frontend | React 19 + Vite + Tailwind + Axios |
| Backend | Python Flask + SQLite + Gunicorn |
| AI | Groq API (llama-3.3-70b + llama-3.1-8b) |
| ML | XGBoost + CNN+TCN + DBN + Highway + BiLSTM |
| SMS | Twilio |
| Maps | OpenStreetMap (Overpass API) |
| Auth | JWT (HS256) |
| PDF | fpdf2 |
| Face Analysis | OpenCV + face-api.js |
| Wearable | Fitbit OAuth2 |
| Containerization | Docker + Docker Compose |
