const BASE_URL = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:5000`;

function getToken() {
  try { return sessionStorage.getItem("ahta_token") || ""; }
  catch { return ""; }
}

function authHeaders() {
  const t = getToken();
  return {
    "Content-Type": "application/json",
    ...(t ? { Authorization: `Bearer ${t}` } : {}),
  };
}

async function post(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Auth
  login:    (username, password) => post("/auth/login", { username, password }),
  signup:   (data)               => post("/auth/signup", data),
  verify:   ()                   => get("/auth/verify"),

  // Triage
  triage:    (payload) => post("/triage", payload),
  getQuestions: (payload) => post("/triage/questions", payload),
  getCases:  (limit = 50) => get(`/cases?limit=${limit}`),
  getStats: ()           => get("/feedback/stats"),

  // Hospitals
  getHospitals: (lat, lon, radius = 5000) =>
    get(`/hospitals?lat=${lat}&lon=${lon}&radius=${radius}`),

  // Report
  downloadReport: async (caseId) => {
    const res = await fetch(`${BASE_URL}/report`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ case_id: caseId }),
    });
    if (!res.ok) throw new Error("Report generation failed");
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `triage_report_${caseId}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  },

  submitFeedback: (payload) => post("/feedback", payload),
  getLearningInsights: () => get("/learning/insights"),
  getThresholds:       () => get("/learning/thresholds"),
  applyThreshold:      (threshold, value) => post("/learning/apply", { threshold, value }),
  resetThresholds:     () => post("/learning/thresholds/reset", {}),
  sendEmergencySMS:    (caseId) => post("/sms/emergency", { case_id: caseId }),
  getSMSStatus:        () => get("/sms/status"),
};
