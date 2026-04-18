# AHTA — Docker Setup

## Prerequisites
- Docker Desktop installed and running
- Your `.env` files filled in (see below)

## Quick Start

```bash
cd aimodel
docker compose up --build
```

That's it. All 4 services start automatically.

| Service          | URL                        |
|------------------|----------------------------|
| Patient Portal   | http://localhost:5173       |
| Hospital Portal  | http://localhost:5174       |
| Backend API      | http://localhost:5000       |
| Fitbit Service   | http://localhost:3001       |

---

## Environment Files

### `cbit/backend/.env`
```
GROQ_API_KEY=your_groq_key
JWT_SECRET=your_jwt_secret
TWILIO_ACCOUNT_SID=ACxxxxxxxx
TWILIO_AUTH_TOKEN=your_token
TWILIO_FROM_NUMBER=+1xxxxxxxxxx
EMERGENCY_ALERT_TO=+91xxxxxxxxxx
EMERGENCY_ALERT_TO_2=+91xxxxxxxxxx   # optional second number
```

### `cbit/fitbit-service/.env`
```
FITBIT_CLIENT_ID=your_client_id
FITBIT_CLIENT_SECRET=your_client_secret
FITBIT_REDIRECT_URI=http://localhost:3001/fitbit/callback
```

---

## Commands

```bash
# Start all services
docker compose up --build

# Start in background
docker compose up --build -d

# Stop all
docker compose down

# View logs
docker compose logs -f

# View specific service logs
docker compose logs -f backend
docker compose logs -f triage

# Rebuild a single service
docker compose up --build backend

# Remove everything including volumes (resets DB)
docker compose down -v
```

---

## Notes

- The SQLite database persists in a Docker volume (`ahta-db`) — data survives restarts
- The `triage` and `hospital-portal` are built as static files served by nginx
- The backend waits for a health check before the frontends start
- Fitbit OAuth redirect URI must be `http://localhost:3001/fitbit/callback` in your Fitbit app settings
