import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, FileText, Activity, ShieldAlert, Pill, ListChecks,
  Clock, Download, ClipboardCheck, UserCheck, Calendar,
  CheckCircle2, AlertTriangle, RefreshCw, Stethoscope
} from 'lucide-react';
import axios from 'axios';

const API = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:5000`;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ── Helpers ───────────────────────────────────────────────────────────────────
function VitalBox({ label, value, unit, color = 'text-white' }) {
  return (
    <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800 text-center">
      <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">{label}</p>
      <p className={`text-lg font-bold ${color}`}>
        {value ?? '—'}{value != null && <span className="text-[10px] ml-0.5 text-slate-500">{unit}</span>}
      </p>
    </div>
  );
}

function SeverityBadge({ severity }) {
  const map = {
    HIGH:     'bg-red-500/20 text-red-400 border-red-500/40',
    MODERATE: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    LOW:      'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  };
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-black border uppercase tracking-widest ${map[severity] || 'bg-slate-800 text-slate-400 border-slate-700'}`}>
      {severity}
    </span>
  );
}

// ── Tab 1: Patient Data ───────────────────────────────────────────────────────
function PatientDataTab({ data, onDownload }) {
  return (
    <div className="space-y-6">
      {/* Vitals */}
      <section>
        <h3 className="section-title"><Activity size={13} className="text-cyan-500" /> Vitals on Arrival</h3>
        <div className="grid grid-cols-4 gap-3">
          <VitalBox label="Temp"  value={data.temperature} unit="°C" />
          <VitalBox label="SpO2"  value={data.spo2}        unit="%" color={data.spo2 < 94 ? 'text-red-400' : 'text-emerald-400'} />
          <VitalBox label="HR"    value={data.heart_rate}  unit="bpm" color={data.heart_rate > 120 ? 'text-red-400' : 'text-white'} />
          <VitalBox label="Age"   value={data.age}         unit="y" />
        </div>
      </section>

      {/* Symptoms */}
      <section>
        <h3 className="section-title"><Stethoscope size={13} className="text-purple-400" /> Reported Symptoms</h3>
        <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 text-sm text-slate-300 italic leading-relaxed">
          "{data.symptoms}"
        </div>
      </section>

      {/* AI Verdict */}
      <section>
        <h3 className="section-title"><ShieldAlert size={13} className="text-red-400" /> AI Triage Verdict</h3>
        <div className={`p-4 rounded-2xl border ${data.severity === 'HIGH' ? 'bg-red-500/10 border-red-500/30' : data.severity === 'MODERATE' ? 'bg-amber-500/10 border-amber-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
          <div className="flex items-center justify-between mb-2">
            <SeverityBadge severity={data.severity} />
            <span className="text-sm font-bold text-slate-400">Score: {data.score}/100 · {Math.round((data.confidence || 0) * 100)}% confidence</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{data.triage_reason}</p>
        </div>
      </section>

      {/* Conditions + Risk flags */}
      <div className="grid grid-cols-2 gap-4">
        <section>
          <h3 className="section-title"><ListChecks size={13} className="text-indigo-400" /> Possible Conditions</h3>
          <div className="space-y-1.5">
            {data.possible_conditions?.map((c, i) => (
              <div key={i} className="flex items-center gap-2 text-xs text-slate-300 bg-slate-900/50 px-3 py-2 rounded-xl border border-slate-800">
                <span className="text-indigo-400 font-bold">{i + 1}.</span> {c}
              </div>
            ))}
          </div>
        </section>
        <section>
          <h3 className="section-title"><AlertTriangle size={13} className="text-red-400" /> Risk Flags</h3>
          <div className="space-y-1.5">
            {data.risk_flags?.length > 0 ? data.risk_flags.map((f, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-red-300 bg-red-500/10 px-3 py-2 rounded-xl border border-red-500/20">
                <AlertTriangle size={10} className="text-red-400 mt-0.5 shrink-0" /> {f}
              </div>
            )) : <p className="text-xs text-slate-600 italic">No critical flags</p>}
          </div>
        </section>
      </div>

      {/* Steps + Medications */}
      <div className="grid grid-cols-2 gap-4">
        <section>
          <h3 className="section-title"><CheckCircle2 size={13} className="text-emerald-400" /> Immediate Steps</h3>
          <ul className="space-y-1.5">
            {data.steps?.map((s, i) => (
              <li key={i} className="flex gap-2 text-xs text-slate-300">
                <span className="text-emerald-400 font-bold shrink-0">{i + 1}.</span> {s}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="section-title"><Pill size={13} className="text-purple-400" /> Medications</h3>
          <div className="flex flex-wrap gap-2">
            {data.medications?.length > 0 ? data.medications.map((m, i) => (
              <span key={i} className="px-2 py-1 bg-purple-500/10 border border-purple-500/30 text-purple-400 rounded-lg text-[10px] font-bold">{m}</span>
            )) : <span className="text-xs text-slate-600 italic">None specified</span>}
          </div>
        </section>
      </div>

      {/* Routing */}
      <section>
        <h3 className="section-title"><Clock size={13} className="text-amber-400" /> Routing</h3>
        <div className="grid grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Department', value: data.department },
            { label: 'Urgency',    value: data.urgency },
            { label: 'Wait Time',  value: data.estimated_wait || '—' },
          ].map(({ label, value }) => (
            <div key={label} className="bg-slate-900/50 p-3 rounded-xl border border-slate-800">
              <p className="text-slate-500 uppercase text-[10px] font-bold mb-1">{label}</p>
              <p className="text-white font-bold">{value}</p>
            </div>
          ))}
        </div>
        {data.routing_reason && (
          <p className="text-xs text-slate-500 italic mt-2 px-1">{data.routing_reason}</p>
        )}
      </section>

      <button onClick={onDownload}
        className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-bold transition-all active:scale-95 w-fit">
        <Download size={14} /> Export PDF
      </button>
    </div>
  );
}

// ── Tab 2: Nurse Verification ─────────────────────────────────────────────────
function NurseVerifyTab({ caseId, originalData, onVerified }) {
  const [form, setForm] = useState({
    temperature: originalData.temperature ?? '',
    spo2:        originalData.spo2 ?? '',
    heart_rate:  originalData.heart_rate ?? '',
    age:         originalData.age ?? '',
    nurse_notes: '',
  });
  const [loading, setLoading]   = useState(false);
  const [result,  setResult]    = useState(null);
  const [error,   setError]     = useState('');

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const handleVerify = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await axios.post(`${API}/hospital/verify-vitals`, {
        case_id:     caseId,
        temperature: parseFloat(form.temperature),
        spo2:        parseInt(form.spo2),
        heart_rate:  parseInt(form.heart_rate),
        age:         parseInt(form.age),
        nurse_notes: form.nurse_notes,
      });
      setResult(res.data);
      onVerified(res.data);
    } catch (e) {
      setError(e.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-start gap-2">
        <ClipboardCheck size={14} className="shrink-0 mt-0.5" />
        <span>Nurse: re-enter the patient's actual bedside readings. The AI will re-run diagnostics with verified data and update the case.</span>
      </div>

      {/* Vitals inputs */}
      <div className="grid grid-cols-2 gap-4">
        {[
          { key: 'temperature', label: 'Temperature', unit: '°C', step: '0.1', hint: 'Normal: 36–37.5' },
          { key: 'spo2',        label: 'SpO₂',        unit: '%',  step: '1',   hint: 'Normal: 95–100' },
          { key: 'heart_rate',  label: 'Heart Rate',  unit: 'bpm',step: '1',   hint: 'Normal: 60–100' },
          { key: 'age',         label: 'Age',         unit: 'yrs',step: '1',   hint: 'Confirm patient age' },
        ].map(({ key, label, unit, step, hint }) => (
          <div key={key}>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              {label} <span className="text-slate-600 normal-case font-normal">({unit})</span>
            </label>
            <input
              type="number" step={step} value={form[key]} onChange={set(key)}
              className="w-full bg-slate-950/60 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-cyan-500 transition-colors"
            />
            <p className="text-[10px] text-slate-600 mt-1">{hint}</p>
          </div>
        ))}
      </div>

      {/* Nurse notes */}
      <div>
        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
          Nurse Notes <span className="text-slate-600 normal-case font-normal">(optional)</span>
        </label>
        <textarea
          value={form.nurse_notes} onChange={set('nurse_notes')} rows={3}
          placeholder="e.g. Patient is conscious, complaining of chest tightness, BP 140/90..."
          className="w-full bg-slate-950/60 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-cyan-500 transition-colors resize-none"
        />
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">{error}</div>
      )}

      <button onClick={handleVerify} disabled={loading}
        className="flex items-center gap-2 px-5 py-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold rounded-xl transition-all active:scale-95 text-sm">
        {loading
          ? <><RefreshCw size={14} className="animate-spin" /> Running AI Re-diagnosis...</>
          : <><RefreshCw size={14} /> Verify & Re-run Diagnostics</>}
      </button>

      {/* Result */}
      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="space-y-4 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-400" />
              <span className="text-emerald-400 font-bold text-sm">Diagnostics updated · {result.latency_ms}ms</span>
            </div>

            <div className={`p-4 rounded-2xl border ${result.severity === 'HIGH' ? 'bg-red-500/10 border-red-500/30' : result.severity === 'MODERATE' ? 'bg-amber-500/10 border-amber-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
              <div className="flex items-center justify-between mb-2">
                <SeverityBadge severity={result.severity} />
                <span className="text-xs text-slate-400">Score: {result.score}/100</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{result.triage_reason}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-2">Updated Conditions</p>
                {result.possible_conditions?.map((c, i) => (
                  <div key={i} className="text-xs text-slate-300 py-1 border-b border-slate-800/50">{i + 1}. {c}</div>
                ))}
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-2">Updated Steps</p>
                {result.steps?.slice(0, 3).map((s, i) => (
                  <div key={i} className="text-xs text-slate-300 py-1 border-b border-slate-800/50">{i + 1}. {s}</div>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-900/50 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-500">Routed to: </span>
              <span className="text-white font-bold">{result.department}</span>
              <span className="text-slate-500 ml-3">Urgency: </span>
              <span className="text-white font-bold">{result.urgency}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Tab 3: Doctor Assignment ──────────────────────────────────────────────────
function DoctorAssignTab({ caseId, severity, emergencyFlag, onAssigned }) {
  const [doctors,   setDoctors]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [selected,  setSelected]  = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [done,      setDone]      = useState(null);
  const [error,     setError]     = useState('');
  const [phone,     setPhone]     = useState('');
  const [selDate,   setSelDate]   = useState('');

  const isCritical = !!emergencyFlag;

  // Build next-7-days options for HIGH non-emergency
  const today     = new Date();
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d.toISOString().split('T')[0];
  });

  useEffect(() => {
    axios.get(`${API}/hospital/doctors`)
      .then(r => { setDoctors(r.data); setLoading(false); })
      .catch(() => setLoading(false));
    // Default date
    setSelDate(today.toISOString().split('T')[0]);
  }, []);

  const handleAssign = async () => {
    if (!selected) return;
    setAssigning(true);
    setError('');
    try {
      const res = await axios.post(`${API}/hospital/assign`, {
        case_id:        caseId,
        doctor_id:      selected,
        scheduled_date: isCritical ? today.toISOString().split('T')[0] : selDate,
        patient_phone:  phone || undefined,
      });
      setDone(res.data);
      onAssigned(res.data);
    } catch (e) {
      setError(e.response?.data?.error || 'Assignment failed');
    } finally {
      setAssigning(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-40">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-500" />
    </div>
  );

  const sorted = [...doctors].sort((a, b) => {
    if (a.on_shift && !b.on_shift) return -1;
    if (!a.on_shift && b.on_shift) return 1;
    return a.current_load - b.current_load;
  });

  return (
    <div className="space-y-5">
      {done ? (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
          <CheckCircle2 size={36} className="text-emerald-400 mx-auto" />
          <p className="text-emerald-400 font-black text-lg">Doctor Assigned</p>
          <p className="text-white font-bold text-xl">{done.doctor_name}</p>
          <p className="text-slate-400 text-sm">{done.doctor_specialty}</p>
          <div className="flex items-center justify-center gap-2 mt-2">
            <Calendar size={14} className="text-cyan-400" />
            <span className="text-cyan-400 font-bold">
              {isCritical ? 'TODAY — Immediate' : done.scheduled_date}
            </span>
          </div>
          <p className="text-xs text-slate-500">Appointment #{done.appointment_id} · Case #{caseId}</p>
          {done.sms_sent && (
            <p className="text-xs text-emerald-500 flex items-center justify-center gap-1">
              <CheckCircle2 size={11} /> Confirmation SMS sent to patient
            </p>
          )}
        </motion.div>
      ) : (
        <>
          {/* Severity rule banner */}
          <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
            isCritical
              ? 'bg-red-500/10 border-red-500/30 text-red-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          }`}>
            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
            {isCritical
              ? 'CRITICAL — Doctor must be assigned for TODAY. Patient needs immediate care.'
              : 'HIGH severity — Select any available date within the next 7 days.'}
          </div>

          {/* Date picker — today only for critical, week for HIGH */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              Appointment Date
            </label>
            {isCritical ? (
              <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 font-bold text-sm flex items-center gap-2">
                <Calendar size={14} /> Today — {today.toISOString().split('T')[0]}
              </div>
            ) : (
              <div className="flex gap-2 flex-wrap">
                {weekDates.map(d => {
                  const label = new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                  return (
                    <button key={d} onClick={() => setSelDate(d)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                        selDate === d
                          ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-400'
                          : 'bg-slate-900/50 border-slate-700 text-slate-400 hover:border-slate-500'
                      }`}>
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Patient phone for SMS */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              Patient Phone <span className="text-slate-600 normal-case font-normal">(for SMS confirmation)</span>
            </label>
            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)}
              placeholder="+91XXXXXXXXXX"
              className="w-full bg-slate-950/60 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-cyan-500 transition-colors" />
            <p className="text-[10px] text-slate-600 mt-1">
              Patient will receive: appointment confirmation + ability to reply RESCHEDULE / CHANGE DOCTOR / CANCEL
            </p>
          </div>

          {/* Doctor list */}
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
              Select Doctor
            </label>
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {sorted.map(doc => (
                <button key={doc.doctor_id} onClick={() => setSelected(doc.doctor_id)}
                  className={`w-full p-4 rounded-2xl border text-left transition-all ${
                    selected === doc.doctor_id
                      ? 'bg-cyan-500/15 border-cyan-500/60 ring-1 ring-cyan-500/30'
                      : 'bg-slate-900/40 border-slate-800 hover:border-slate-700'
                  }`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-white text-sm">{doc.full_name}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                          doc.on_shift
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                            : 'bg-slate-700/50 text-slate-500 border-slate-700'
                        }`}>
                          {doc.on_shift ? '● ON SHIFT' : '○ OFF SHIFT'}
                        </span>
                        {doc.on_shift && doc.shift_start && (
                          <span className="text-[10px] text-slate-500">{doc.shift_start}–{doc.shift_end}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span className="font-semibold text-slate-400">{doc.specialty}</span>
                        <span>·</span>
                        <span className={`font-bold ${doc.current_load > 3 ? 'text-amber-400' : 'text-emerald-400'}`}>
                          {doc.current_load} in queue
                        </span>
                      </div>
                    </div>
                    {/* Weekly schedule mini-grid */}
                    <div className="flex gap-1 shrink-0">
                      {DAYS.map((day, i) => {
                        const shift = doc.schedule?.find(s => s.day_of_week === i);
                        return (
                          <div key={day} title={shift ? `${shift.shift_start}–${shift.shift_end}` : 'Off'}
                            className={`w-6 h-6 rounded-md flex items-center justify-center text-[9px] font-bold ${
                              shift ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' : 'bg-slate-800 text-slate-600'
                            }`}>
                            {day[0]}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs">{error}</div>
          )}

          <button onClick={handleAssign} disabled={!selected || assigning}
            className="w-full flex items-center justify-center gap-2 py-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all active:scale-95 text-sm">
            {assigning
              ? <><RefreshCw size={14} className="animate-spin" /> Assigning...</>
              : <><UserCheck size={14} /> Confirm Assignment {phone ? '+ Send SMS' : ''}</>}
          </button>
        </>
      )}
    </div>
  );
}

// ── Main Modal ────────────────────────────────────────────────────────────────
export default function ClinicalFileModal({ caseId, onClose }) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState(0); // 0=Patient, 1=Verify, 2=Assign

  useEffect(() => {
    if (caseId) fetchFile();
  }, [caseId]);

  const fetchFile = async () => {
    try {
      const res = await axios.get(`${API}/cases/${caseId}`);
      setData(res.data);
      setLoading(false);
    } catch (e) {
      console.error('Failed to fetch clinical file', e);
    }
  };

  const downloadPdf = async () => {
    try {
      const res = await axios.post(`${API}/report`, { case_id: caseId }, { responseType: 'blob' });
      const url  = window.URL.createObjectURL(new Blob([res.data]));
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `triage_report_${caseId}.pdf`;
      a.click();
    } catch { alert('PDF download failed'); }
  };

  const TABS = [
    { label: 'Patient Data',    icon: FileText },
    { label: 'Nurse Verify',    icon: ClipboardCheck },
    { label: 'Assign Doctor',   icon: UserCheck },
  ];

  if (!caseId) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-slate-950 border border-slate-800 w-full max-w-4xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 flex items-center justify-center">
              <FileText className="text-red-500" size={18} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white leading-none">Clinical Patient File</h2>
              <p className="text-[10px] text-slate-500 font-mono tracking-widest mt-0.5">CASE #{caseId}</p>
            </div>
            {data && <SeverityBadge severity={data.severity} />}
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 transition-colors">
            <X size={22} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 shrink-0 bg-slate-900/30">
          {TABS.map(({ label, icon: Icon }, i) => (
            <button key={i} onClick={() => setTab(i)}
              className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 ${
                tab === i
                  ? 'border-cyan-500 text-cyan-400 bg-cyan-500/5'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}>
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-grow overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500" />
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div key={tab}
                initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                {tab === 0 && <PatientDataTab data={data} onDownload={downloadPdf} />}
                {tab === 1 && (
                  <NurseVerifyTab
                    caseId={caseId}
                    originalData={data}
                    onVerified={(updated) => {
                      setData(prev => ({ ...prev, ...updated }));
                      setTimeout(() => setTab(2), 1200); // auto-advance to assign
                    }}
                  />
                )}
                {tab === 2 && (
                  <DoctorAssignTab
                    caseId={caseId}
                    severity={data?.severity}
                    emergencyFlag={data?.emergency_flag}
                    onAssigned={() => {}}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-900/60 border-t border-slate-800 shrink-0 text-center">
          <p className="text-[10px] text-slate-600 font-bold uppercase tracking-widest">
            AHTA Clinical Record System v2.0 · Confidential · AI-Assisted
          </p>
        </div>
      </motion.div>
    </div>
  );
}
