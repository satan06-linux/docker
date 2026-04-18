import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, Users, AlertTriangle, CheckCircle, Clock,
  ArrowRight, AlertOctagon, X, UserCheck, Zap,
  Search, RefreshCw, BedDouble, Bot, TrendingUp
} from 'lucide-react';
import axios from 'axios';
import ClinicalFileModal from '../components/ClinicalFileModal';

const API = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:5000`;

const SEV_STYLE = {
  HIGH:     'bg-red-500/20 text-red-400 border-red-500/40',
  MODERATE: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
  LOW:      'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
};

export default function HospitalDashboard() {
  const [doctors,       setDoctors]       = useState([]);
  const [selectedDoctor,setSelectedDoctor]= useState(null);
  const [queue,         setQueue]         = useState([]);
  const [stats,         setStats]         = useState({ active_appointments: 0, emergency_pushbacks: 0, critical_cases: 0 });
  const [loading,       setLoading]       = useState(true);
  const [viewingCaseId, setViewingCaseId] = useState(null);

  // Incoming SMS transfers
  const [incoming,  setIncoming]  = useState([]);
  const [dismissed, setDismissed] = useState(new Set());

  // Case browser
  const [allCases,     setAllCases]     = useState([]);
  const [caseSearch,   setCaseSearch]   = useState('');
  const [sevFilter,    setSevFilter]    = useState('ALL');
  const [casesLoading, setCasesLoading] = useState(false);

  // Bed status + watchdog
  const [bedStatus,    setBedStatus]    = useState(null);
  const [watchdogLog,  setWatchdogLog]  = useState([]);

  const queuePollRef    = useRef(null);
  const incomingPollRef = useRef(null);

  useEffect(() => {
    fetchBase();
    fetchCases();
    const t = setInterval(fetchBase, 10000);
    incomingPollRef.current = setInterval(pollIncoming, 5000);
    // Bed status every 30s, watchdog log every 15s
    const bedT = setInterval(fetchBedStatus, 30000);
    const wdT  = setInterval(fetchWatchdogLog, 15000);
    fetchBedStatus();
    fetchWatchdogLog();
    return () => { clearInterval(t); clearInterval(incomingPollRef.current); clearInterval(bedT); clearInterval(wdT); };
  }, []);

  useEffect(() => {
    if (!selectedDoctor) return;
    fetchQueue(selectedDoctor.doctor_id);
    clearInterval(queuePollRef.current);
    queuePollRef.current = setInterval(() => fetchQueue(selectedDoctor.doctor_id), 5000);
    return () => clearInterval(queuePollRef.current);
  }, [selectedDoctor]);

  const fetchBase = async () => {
    try {
      const [docsRes, statsRes] = await Promise.all([
        axios.get(`${API}/hospital/doctors`),
        axios.get(`${API}/hospital/global-stats`),
      ]);
      setDoctors(docsRes.data);
      setStats(statsRes.data);
      if (!selectedDoctor && docsRes.data.length > 0) setSelectedDoctor(docsRes.data[0]);
      setLoading(false);
    } catch (e) { console.error('Base fetch failed', e); }
  };

  const fetchQueue = async (id) => {
    try {
      const res = await axios.get(`${API}/hospital/queue/${id}`);
      setQueue(res.data);
    } catch (e) { console.error('Queue fetch failed', e); }
  };

  const fetchCases = async () => {
    setCasesLoading(true);
    try {
      const res = await axios.get(`${API}/hospital/cases?limit=100`);
      setAllCases(res.data);
    } catch (e) { console.error('Cases fetch failed', e); }
    finally { setCasesLoading(false); }
  };

  const fetchBedStatus = async () => {
    try {
      const res = await axios.get(`${API}/hospital/bed-status`);
      setBedStatus(res.data);
    } catch (e) { /* silent */ }
  };

  const fetchWatchdogLog = async () => {
    try {
      const res = await axios.get(`${API}/hospital/watchdog-log`);
      setWatchdogLog(res.data.events || []);
    } catch (e) { /* silent */ }
  };

  const pollIncoming = async () => {
    try {
      const res = await axios.get(`${API}/hospital/incoming`);
      const transfers = res.data.transfers || [];
      if (transfers.length > 0) {
        setIncoming(prev => {
          const existingIds = new Set(prev.map(t => t.case_id));
          const newOnes = transfers.filter(t => !existingIds.has(t.case_id) && !dismissed.has(t.case_id));
          return newOnes.length > 0 ? [...newOnes, ...prev] : prev;
        });
        fetchBase();
        fetchCases();
        if (selectedDoctor) fetchQueue(selectedDoctor.doctor_id);
      }
    } catch (e) { /* silent */ }
  };

  const dismissIncoming = (case_id) => {
    setDismissed(prev => new Set([...prev, case_id]));
    setIncoming(prev => prev.filter(t => t.case_id !== case_id));
  };

  const openCase = (case_id) => setViewingCaseId(case_id);

  // Filtered cases
  const filteredCases = allCases.filter(c => {
    const matchSev = sevFilter === 'ALL' || c.severity === sevFilter;
    const q = caseSearch.toLowerCase();
    const matchSearch = !q || c.id?.toLowerCase().includes(q) || c.symptoms?.toLowerCase().includes(q);
    return matchSev && matchSearch;
  });

  if (loading) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-500" />
    </div>
  );

  return (
    <div className="space-y-6">

      {/* ── Incoming SMS Alerts ────────────────────────────────────────── */}
      <AnimatePresence>
        {incoming.map((transfer) => (
          <motion.div key={transfer.case_id}
            initial={{ opacity: 0, y: -30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, scale: 0.95 }}
            className="relative rounded-2xl border border-red-500/60 bg-red-500/10 p-5 shadow-[0_0_40px_rgba(239,68,68,0.2)]">
            <div className="absolute -inset-px rounded-2xl border border-red-500/30 animate-pulse pointer-events-none" />
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center shrink-0">
                  <AlertOctagon className="text-red-500 w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-red-400 font-black text-sm uppercase tracking-widest">Incoming Emergency</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${SEV_STYLE[transfer.severity]}`}>{transfer.severity}</span>
                    <span className="text-xs text-slate-500 font-mono">#{transfer.case_id}</span>
                  </div>
                  <p className="text-slate-300 text-sm italic max-w-xl">"{transfer.symptoms}"</p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono">
                {[['HR', transfer.vitals?.heart_rate, 'bpm', 'text-red-400'],
                  ['SpO2', transfer.vitals?.spo2, '%', 'text-emerald-400'],
                  ['Score', transfer.score, '', 'text-red-400'],
                  ['Age', transfer.vitals?.age, 'y', 'text-white']].map(([l, v, u, c]) => (
                  <div key={l} className="text-center">
                    <p className="text-slate-500 uppercase text-[10px]">{l}</p>
                    <p className={`font-bold text-base ${c}`}>{v ?? '—'}{u}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2 text-xs">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400 font-bold">{transfer.assignment_info}</span>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => { openCase(transfer.case_id); dismissIncoming(transfer.case_id); }}
                  className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl transition-all active:scale-95">
                  <Zap className="w-3.5 h-3.5" /> Open Clinical File
                </button>
                <button onClick={() => dismissIncoming(transfer.case_id)}
                  className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-xl transition-all">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* ── Main Grid ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Left column */}
        <div className="lg:col-span-4 space-y-5">

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="hospital-card flex flex-col items-center">
              <AlertTriangle size={20} className="text-red-500 mb-1" />
              <span className="text-2xl font-bold">{stats.critical_cases}</span>
              <span className="text-[10px] text-slate-500 font-semibold tracking-wider">CRITICAL</span>
            </div>
            <div className="hospital-card flex flex-col items-center">
              <Activity size={20} className="text-amber-500 mb-1" />
              <span className="text-2xl font-bold">{stats.emergency_pushbacks}</span>
              <span className="text-[10px] text-slate-500 font-semibold tracking-wider">PREEMPTIONS</span>
            </div>
          </div>

          {/* Bed Status */}
          {bedStatus && (
            <div className="hospital-card space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-white font-bold flex items-center gap-2 text-sm">
                  <BedDouble size={15} className="text-cyan-500" /> Bed Capacity
                </h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  bedStatus.overall_percent > 80 ? 'text-red-400 bg-red-500/10 border-red-500/30' :
                  bedStatus.overall_percent > 60 ? 'text-amber-400 bg-amber-500/10 border-amber-500/30' :
                  'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                }`}>{bedStatus.overall_percent}% full</span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {Object.entries(bedStatus.departments || {})
                  .filter(([, v]) => v.current > 0 || v.status !== 'OK')
                  .sort((a, b) => b[1].percent - a[1].percent)
                  .slice(0, 6)
                  .map(([dept, v]) => (
                  <div key={dept} className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 truncate flex-1">{dept}</span>
                    <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${
                        v.status === 'FULL' ? 'bg-red-500' :
                        v.status === 'HIGH' ? 'bg-amber-500' : 'bg-emerald-500'
                      }`} style={{ width: `${v.percent}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-500 w-8 text-right">{v.current}/{v.capacity}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Watchdog Log */}
          {watchdogLog.length > 0 && (
            <div className="hospital-card space-y-2">
              <h3 className="text-white font-bold flex items-center gap-2 text-sm">
                <Bot size={15} className="text-purple-400" /> Watchdog Events
              </h3>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {watchdogLog.slice(-5).reverse().map((ev, i) => (
                  <div key={i} className={`text-[10px] px-2 py-1.5 rounded-lg border ${
                    ev.type === 'doctor_overload' ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' :
                    'bg-purple-500/10 border-purple-500/20 text-purple-300'
                  }`}>
                    <span className="font-bold">{ev.type === 'doctor_overload' ? '⚠ ' : '🤖 '}</span>
                    {ev.reason}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Case Browser ── */}
          <div className="hospital-card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-white font-bold flex items-center gap-2">
                <Search size={16} className="text-cyan-500" /> All Cases
              </h3>
              <button onClick={fetchCases} className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-500 hover:text-white transition-colors">
                <RefreshCw size={13} className={casesLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input type="text" value={caseSearch} onChange={e => setCaseSearch(e.target.value)}
                placeholder="Search case ID or symptoms..."
                className="w-full bg-slate-950/60 border border-slate-700 rounded-xl py-2 pl-8 pr-3 text-xs text-white focus:outline-none focus:border-cyan-500 transition-colors" />
            </div>

            {/* Severity filter */}
            <div className="flex gap-1.5">
              {['ALL', 'HIGH', 'MODERATE', 'LOW'].map(s => (
                <button key={s} onClick={() => setSevFilter(s)}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                    sevFilter === s
                      ? s === 'HIGH'     ? 'bg-red-500/30 text-red-400 border border-red-500/50'
                      : s === 'MODERATE' ? 'bg-amber-500/30 text-amber-400 border border-amber-500/50'
                      : s === 'LOW'      ? 'bg-emerald-500/30 text-emerald-400 border border-emerald-500/50'
                      : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
                      : 'bg-slate-800/50 text-slate-500 border border-slate-700 hover:border-slate-600'
                  }`}>
                  {s}
                </button>
              ))}
            </div>

            {/* Case list */}
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {casesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-cyan-500" />
                </div>
              ) : filteredCases.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs">
                  No cases found
                </div>
              ) : filteredCases.map(c => (
                <motion.button key={c.id} layout
                  onClick={() => openCase(c.id)}
                  whileHover={{ scale: 1.01 }}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    c.severity === 'HIGH'
                      ? 'bg-red-500/5 border-red-500/30 hover:border-red-500/60'
                      : 'bg-slate-900/40 border-slate-800 hover:border-slate-600'
                  }`}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400">#{c.id}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${SEV_STYLE[c.severity] || 'bg-slate-800 text-slate-500 border-slate-700'}`}>
                        {c.severity}
                      </span>
                      {c.emergency_flag ? <span className="text-[9px] text-red-400 font-bold">🚨 EMERGENCY</span> : null}
                    </div>
                    <span className="text-[9px] text-slate-600">{c.age}y</span>
                  </div>
                  <p className="text-xs text-slate-400 truncate italic">"{c.symptoms}"</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[9px] text-slate-600 font-mono">
                    <span>HR {c.heart_rate}</span>
                    <span>SpO2 {c.spo2}%</span>
                    <span>Score {c.score}</span>
                    <span className="ml-auto">{c.timestamp?.slice(11, 16)}</span>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

          {/* Doctor selector */}
          <div className="hospital-card">
            <div className="flex items-center gap-2 mb-4 text-white font-bold">
              <Users size={18} className="text-cyan-500" />
              <h3>Medical Staff</h3>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {doctors.map(doc => (
                <button key={doc.doctor_id} onClick={() => setSelectedDoctor(doc)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${
                    selectedDoctor?.doctor_id === doc.doctor_id
                      ? 'bg-cyan-500/10 border-cyan-500/50'
                      : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                  }`}>
                  <div className="text-left">
                    <p className="text-sm font-bold text-white leading-none">{doc.full_name}</p>
                    <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">{doc.specialty}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500">LOAD</p>
                    <p className={`text-sm font-bold ${doc.current_load > 3 ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {doc.current_load}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right column — queue */}
        <div className="lg:col-span-8">
          <div className="hospital-card flex flex-col" style={{ minHeight: '500px' }}>
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                  {selectedDoctor?.full_name}
                  <span className="status-indicator status-low text-[10px]">live</span>
                </h2>
                <p className="text-slate-500 text-sm mt-1">{selectedDoctor?.specialty} · High Priority First</p>
              </div>
            </div>

            <div className="space-y-3 overflow-y-auto flex-grow">
              {queue.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center border-2 border-dashed border-slate-800 rounded-2xl text-slate-600">
                  <CheckCircle size={40} className="mb-3 opacity-20" />
                  <p className="font-bold text-sm">QUEUE EMPTY</p>
                  <p className="text-xs mt-1">Open a case from the left panel to assign this doctor</p>
                </div>
              ) : (
                queue.map((appt, index) => (
                  <motion.div layout key={appt.appointment_id}
                    initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.04 }}
                    className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                      appt.priority === 1 ? 'bg-red-500/5 border-red-500/30' : 'bg-slate-900/40 border-slate-800'
                    } ${appt.status === 'RESCHEDULED' ? 'border-amber-500/50 ring-1 ring-amber-500/20' : ''}`}>
                    <div className="flex items-center gap-4">
                      <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center font-bold text-slate-500 text-sm shrink-0">
                        #{index + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-bold text-white">{appt.patient_name}</span>
                          <span className={`status-indicator ${appt.priority === 1 ? 'status-high' : appt.priority === 2 ? 'status-moderate' : 'status-low'}`}>
                            {appt.severity}
                          </span>
                          {appt.status === 'RESCHEDULED' && (
                            <span className="status-indicator status-rescheduled">
                              <Clock size={9} className="inline mr-1" />DELAYED
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 italic max-w-sm truncate">"{appt.symptoms}"</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right border-r border-slate-800 pr-3">
                        <p className="text-[10px] text-slate-500 uppercase">Score</p>
                        <p className={`text-xl font-bold ${appt.score > 70 ? 'text-red-500' : 'text-slate-300'}`}>{appt.score}</p>
                      </div>
                      <button onClick={() => openCase(appt.case_id)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2.5 rounded-xl transition-all active:scale-95 group">
                        <ArrowRight size={18} className="group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Clinical file modal */}
      <AnimatePresence>
        {viewingCaseId && (
          <ClinicalFileModal
            caseId={viewingCaseId}
            onClose={() => {
              setViewingCaseId(null);
              fetchCases();
              if (selectedDoctor) fetchQueue(selectedDoctor.doctor_id);
              fetchBase();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
