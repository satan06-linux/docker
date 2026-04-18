import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, Users, AlertTriangle, CheckCircle, Clock, Search, ArrowRight, UserPlus, ShieldAlert, FileText } from 'lucide-react';
import axios from 'axios';
import ClinicalFileModal from '../components/ClinicalFileModal';

const API_BASE = `http://${window.location.hostname}:5000/hospital`;

const HospitalDashboard = () => {
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [queue, setQueue] = useState([]);
  const [stats, setStats] = useState({ active_appointments: 0, emergency_pushbacks: 0, critical_cases: 0 });
  const [loading, setLoading] = useState(true);
  const [checkInId, setCheckInId] = useState('');
  const [checkInResult, setCheckInResult] = useState(null);
  const [viewingCaseId, setViewingCaseId] = useState(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000); // 10s auto-refresh
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [docsRes, statsRes] = await Promise.all([
        axios.get(`${API_BASE}/doctors`),
        axios.get(`${API_BASE}/global-stats`)
      ]);
      setDoctors(docsRes.data);
      setStats(statsRes.data);
      if (!selectedDoctor && docsRes.data.length > 0) {
        setSelectedDoctor(docsRes.data[0]);
      }
      setLoading(false);
    } catch (err) {
      console.error("Fetch failed", err);
    }
  };

  useEffect(() => {
    if (selectedDoctor) {
      fetchQueue(selectedDoctor.doctor_id);
    }
  }, [selectedDoctor]);

  const fetchQueue = async (id) => {
    try {
      const res = await axios.get(`${API_BASE}/queue/${id}`);
      setQueue(res.data);
    } catch (err) {
      console.error("Queue fetch failed", err);
    }
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    if (!checkInId) return;
    try {
      // For Demo: we assume the ID is the case_id. 
      // In a real app we'd search for the user first.
      const res = await axios.post(`${API_BASE}/check-in`, { 
        case_id: checkInId.toUpperCase(), 
        user_id: "PATIENT" // Default for demo if not logged in
      });
      setCheckInResult(res.data);
      fetchData();
      if (selectedDoctor) fetchQueue(selectedDoctor.doctor_id);
      setCheckInId('');
    } catch (err) {
      alert("Check-in failed: " + (err.response?.data?.error || err.message));
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-500"></div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      {/* ── Left Column: Global Stats & Check-in ───────────────────── */}
      <div className="lg:col-span-4 space-y-6">
        
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="hospital-card flex flex-col items-center">
            <span className="text-red-500 mb-1"><AlertTriangle size={20} /></span>
            <span className="text-2xl font-bold">{stats.critical_cases}</span>
            <span className="text-[10px] text-slate-500 font-semibold tracking-wider">CRITICAL CASES</span>
          </div>
          <div className="hospital-card flex flex-col items-center">
            <span className="text-amber-500 mb-1"><Activity size={20} /></span>
            <span className="text-2xl font-bold">{stats.emergency_pushbacks}</span>
            <span className="text-[10px] text-slate-500 font-semibold tracking-wider">PREEMPTIONS</span>
          </div>
        </div>

        {/* Patient Check-in */}
        <div className="hospital-card">
          <div className="flex items-center gap-2 mb-6 text-white font-bold">
            <UserPlus size={18} className="text-red-500" />
            <h3>Patient Check-in</h3>
          </div>
          <form onSubmit={handleCheckIn} className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input 
                type="text" 
                value={checkInId}
                onChange={(e) => setCheckInId(e.target.value)}
                placeholder="Enter Case ID (e.g. 5A2B1C)..."
                className="w-full bg-slate-950/50 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-red-500 transition-colors"
              />
            </div>
            <button className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-2.5 rounded-xl transition-all shadow-lg shadow-red-600/20 active:scale-95">
              Confirm Arrival
            </button>
          </form>

          <AnimatePresence>
            {checkInResult && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 space-y-2 text-xs"
              >
                <div className="flex justify-between font-bold">
                  <span className="text-red-400">ASSIGNED DOCTOR</span>
                  <span className="text-white">Dr. Miller</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">PRIORITY</span>
                  <span className="text-red-500">LEVEL 1 (EMERGENCY)</span>
                </div>
                <div className="flex justify-between font-mono bg-black/30 p-2 rounded">
                  <span className="text-slate-500">SHOCK INDEX</span>
                  <span className={checkInResult.is_critical_shock ? "text-red-500" : "text-emerald-500"}>
                    {checkInResult.shock_index}
                  </span>
                </div>
                {checkInResult.is_critical_shock && (
                  <button 
                    onClick={() => setViewingCaseId(checkInResult.case_id)}
                    className="w-full flex items-center justify-between gap-1.5 text-red-500 font-bold animate-pulse hover:bg-white/5 p-2 rounded-lg transition-colors text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <ShieldAlert size={14} /> ALERT: REVIEW CLINICAL FILE
                    </div>
                    <ArrowRight size={14} />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Doctor Selector */}
        <div className="hospital-card">
          <div className="flex items-center gap-2 mb-4 text-white font-bold">
            <Users size={18} className="text-cyan-500" />
            <h3>Medical Staff</h3>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
            {doctors.map(doc => (
              <button
                key={doc.doctor_id}
                onClick={() => setSelectedDoctor(doc)}
                className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${
                  selectedDoctor?.doctor_id === doc.doctor_id 
                  ? 'bg-cyan-500/10 border-cyan-500/50' 
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                }`}
              >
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

      {/* ── Right Column: Doctor Queue ───────────────────────────── */}
      <div className="lg:col-span-8 flex flex-col h-full">
        <div className="hospital-card flex-grow overflow-hidden flex flex-col">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                {selectedDoctor?.full_name}
                <span className="status-indicator status-low text-[10px]">active_session</span>
              </h2>
              <p className="text-slate-500 text-sm mt-1">{selectedDoctor?.specialty} Queue | High Priority First</p>
            </div>
          </div>

          <div className="space-y-4 overflow-y-auto pr-2 custom-scrollbar flex-grow">
            {queue.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center border-2 border-dashed border-slate-800 rounded-2xl text-slate-600">
                <CheckCircle size={48} className="mb-4 opacity-20" />
                <p className="font-bold">QUEUE IS EMPTY</p>
                <p className="text-xs">No active patients scheduled</p>
              </div>
            ) : (
              queue.map((appt, index) => (
                <motion.div
                  layout
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  key={appt.appointment_id}
                  className={`relative p-5 rounded-2xl border flex items-center justify-between transition-all ${
                    appt.priority === 1 ? 'bg-red-500/5 border-red-500/30' : 'bg-slate-900/40 border-slate-800'
                  } ${appt.status === 'RESCHEDULED' ? 'border-amber-500/50 ring-1 ring-amber-500/20' : ''}`}
                >
                  <div className="flex items-center gap-6">
                    <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center font-bold text-slate-500">
                      #{index + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg font-bold text-white">{appt.patient_name}</span>
                        <span className={`status-indicator ${
                          appt.priority === 1 ? 'status-high' : 
                          appt.priority === 2 ? 'status-moderate' : 'status-low'
                        }`}>
                          {appt.severity}
                        </span>
                        {appt.status === 'RESCHEDULED' && (
                          <span className="status-indicator status-rescheduled">
                            <Clock size={10} className="inline mr-1" /> DELAYED
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500 italic max-w-md truncate">"{appt.symptoms}"</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right mr-4 h-full border-r border-slate-800 pr-4">
                      <p className="text-[10px] text-slate-500 font-bold uppercase leading-none mb-1">Score</p>
                      <p className={`text-xl font-bold ${appt.score > 70 ? 'text-red-500' : 'text-slate-300'}`}>
                        {appt.score}
                      </p>
                    </div>
                    <button 
                      onClick={() => setViewingCaseId(appt.case_id)}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2.5 rounded-xl transition-all active:scale-95 group"
                    >
                      <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {viewingCaseId && (
          <ClinicalFileModal 
            caseId={viewingCaseId} 
            onClose={() => setViewingCaseId(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default HospitalDashboard;
