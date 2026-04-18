# Fitbit Service

Node.js microservice that handles Fitbit OAuth 2.0 and fetches **age** and **heart rate** from the user's Fitbit device.

## Setup

### 1. Register a Fitbit App
1. Go to https://dev.fitbit.com/apps/new
2. Set **OAuth 2.0 Application Type** → `Personal`
3. Set **Callback URL** → `http://localhost:3001/fitbit/callback`
4. Copy your **Client ID** and **Client Secret**

### 2. Configure environment
```bash
cp .env.example .env
# Fill in FITBIT_CLIENT_ID and FITBIT_CLIENT_SECRET
```

### 3. Install & run
```bash
npm install
npm run dev      # development (nodemon)
npm start        # production
```

Service runs on **http://localhost:3001**

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/fitbit/auth` | Returns Fitbit OAuth URL + state token |
| GET | `/fitbit/callback` | Fitbit redirects here after user authorizes |
| GET | `/fitbit/data?state=<state>` | Frontend polls this to get `{ age, heart_rate }` |
| GET | `/health` | Health check |

## Flow

```
Frontend → GET /fitbit/auth → opens popup to Fitbit
Fitbit   → redirects to /fitbit/callback with ?code=
Service  → exchanges code for token → fetches profile + heart rate
Frontend → polls GET /fitbit/data?state=... → gets { age, heart_rate }
Frontend → auto-fills intake form fields
```

## Data fetched

- `age` — calculated from `dateOfBirth` in Fitbit profile
- `heart_rate` — latest intraday heart rate reading from today
