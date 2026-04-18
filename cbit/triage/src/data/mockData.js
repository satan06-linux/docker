export const mockData = {
  dashboard: {
    severity: "HIGH",
    confidence: 0.92,
    reasons: ["Chest pain detected", "Low SpO₂", "Abnormal Heart Rate"],
    suggestions: ["Take rest", "Hydrate", "Seek immediate medical attention"],
    emergency: true,
    timestamp: new Date().toISOString()
  },
  admin: [
    { id: "CASE-001", patient: "John Doe", age: 45, severity: "HIGH", status: "Admitted" },
    { id: "CASE-002", patient: "Jane Smith", age: 32, severity: "MODERATE", status: "Waiting" },
    { id: "CASE-003", patient: "Mike Johnson", age: 28, severity: "LOW", status: "Discharged" },
    { id: "CASE-004", patient: "Emily Davis", age: 60, severity: "HIGH", status: "Triage" }
  ],
  stats: {
    totalCases: 142,
    highRiskCount: 28,
    accuracy: 94.5
  }
}
