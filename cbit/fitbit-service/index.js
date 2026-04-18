require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");

const app = express();
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

const {
  FITBIT_CLIENT_ID,
  FITBIT_CLIENT_SECRET,
  FITBIT_REDIRECT_URI = "http://localhost:3001/fitbit/callback",
  PORT = 3001,
} = process.env;

// In-memory token store (keyed by state param, cleared after use)
const pendingTokens = new Map();

// ── Step 1: Redirect user to Fitbit OAuth consent screen ─────────────────────
app.get("/fitbit/auth", (req, res) => {
  if (!FITBIT_CLIENT_ID) {
    return res.status(500).json({ error: "FITBIT_CLIENT_ID not configured" });
  }

  const state = Math.random().toString(36).slice(2);
  const scope = "heartrate profile";
  const url =
    `https://www.fitbit.com/oauth2/authorize` +
    `?response_type=code` +
    `&client_id=${FITBIT_CLIENT_ID}` +
    `&redirect_uri=${encodeURIComponent(FITBIT_REDIRECT_URI)}` +
    `&scope=${encodeURIComponent(scope)}` +
    `&state=${state}`;

  // Store state so callback can verify it
  pendingTokens.set(state, null);
  res.json({ auth_url: url, state });
});

// ── Step 2: Fitbit redirects here with ?code=... ──────────────────────────────
app.get("/fitbit/callback", async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`http://localhost:5173/intake?fitbit_error=${error}`);
  }

  if (!pendingTokens.has(state)) {
    return res.status(400).send("Invalid or expired state");
  }

  try {
    // Exchange code for access token
    const credentials = Buffer.from(
      `${FITBIT_CLIENT_ID}:${FITBIT_CLIENT_SECRET}`
    ).toString("base64");

    const tokenRes = await axios.post(
      "https://api.fitbit.com/oauth2/token",
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: FITBIT_REDIRECT_URI,
      }),
      {
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    const accessToken = tokenRes.data.access_token;

    // Fetch profile (for age/DOB) and today's heart rate in parallel
    const today = new Date().toISOString().split("T")[0];
    const [profileRes, hrRes] = await Promise.all([
      axios.get("https://api.fitbit.com/1/user/-/profile.json", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      axios.get(
        `https://api.fitbit.com/1/user/-/activities/heart/date/${today}/1d/1min.json`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      ),
    ]);

    const dob = profileRes.data.user?.dateOfBirth; // "YYYY-MM-DD"
    const age = dob ? calcAge(dob) : null;

    // Latest resting heart rate from intraday data
    // NOTE: Fitbit SpO2 is intentionally excluded — consumer optical PPG
    // has ±3-6% error, not suitable for clinical triage decisions.
    const intradayDataset =
      hrRes.data["activities-heart-intraday"]?.dataset || [];
    const latestHR =
      intradayDataset.length > 0
        ? intradayDataset[intradayDataset.length - 1].value
        : hrRes.data["activities-heart"]?.[0]?.value?.restingHeartRate || null;

    // Store result — data_source tag tells the triage engine to apply
    // reduced weight and skip SpO2 clinical thresholds
    pendingTokens.set(state, {
      age,
      heart_rate: latestHR,
      data_source: "fitbit",   // SpO2 intentionally omitted
    });

    // Notify opener and close popup
    res.send(`
      <html><body>
        <p style="font-family:sans-serif;text-align:center;margin-top:40px;color:#333">
          ✅ Fitbit connected! Closing...
        </p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'fitbit_done', state: '${state}' }, 'http://localhost:5173');
          }
          setTimeout(() => window.close(), 800);
        </script>
      </body></html>
    `);
  } catch (err) {
    console.error("[Fitbit] Token exchange failed:", err.response?.data || err.message);
    res.redirect(`http://localhost:5173/intake?fitbit_error=token_exchange_failed`);
  }
});

// ── Step 3: Frontend polls this to get the result after OAuth ─────────────────
app.get("/fitbit/data", (req, res) => {
  const { state } = req.query;
  if (!state || !pendingTokens.has(state)) {
    return res.status(404).json({ error: "No data for this state" });
  }

  const data = pendingTokens.get(state);
  if (data === null) {
    // OAuth not completed yet
    return res.json({ ready: false });
  }

  // Return and clean up
  pendingTokens.delete(state);
  res.json({ ready: true, ...data });
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "fitbit-service", port: PORT });
});

function calcAge(dob) {
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age;
}

app.listen(PORT, () => {
  console.log(`Fitbit service running on http://localhost:${PORT}`);
  console.log(`OAuth callback: ${FITBIT_REDIRECT_URI}`);
});
