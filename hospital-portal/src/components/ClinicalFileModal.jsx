import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText, Activity, ShieldAlert, Pill, ListChecks, Clock, Download } from 'lucide-react';
import axios from 'axios';

const ClinicalFileModal = ({ caseId, onClose }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (caseId) fetchFile();
  }, [caseId]);

  const fetchFile = async () => {
    try {
      // Use the existing triage cases endpoint (it's accessible via CORS)
      const res = await axios.get(`http://${window.location.hostname}:5000/cases/${caseId}`);
      setData(res.data);
      setLoading(false);
    } catch (err) {
      console.error("Failed to fetch clinical file", err);
    }
  };

  const downloadPdf = async () => {
    try {
      const response = await axios.post(`http://${window.location.hostname}:5000/report/report`, 
        { case_id: caseId }, 
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `triage_report_${caseId}.pdf`);
      document.body.appendChild(link);
      link.click();
    } catch (err) {
      alert("PDF download failed");
    }
  };

  if (!caseId) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-slate-950 border border-slate-800 w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
              <FileText className="text-red-500" size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Clinical Patient File</h2>
              <p className="text-xs text-slate-500 font-mono tracking-widest uppercase">CASE ID: {caseId}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={downloadPdf}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-bold transition-all active:scale-95"
            >
              <Download size={16} /> Export PDF
            </button>
            <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 transition-colors">
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-grow overflow-y-auto p-8 space-y-8 custom-scrollbar">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500"></div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Vitals Summary */}
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Activity size={14} className="text-cyan-500" /> Vitals Summary
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Temp</p>
                      <p className="text-lg font-bold text-white">{data.temperature}°C</p>
                    </div>
                    <div className="bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">SpO2</p>
                      <p className="text-lg font-bold text-emerald-500">{data.spo2}%</p>
                    </div>
                    <div className="bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">HR</p>
                      <p className="text-lg font-bold text-red-500">{data.heart_rate} <span className="text-[10px]">bpm</span></p>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4">Patient Symptoms</h3>
                  <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 italic text-sm text-slate-300">
                    "{data.symptoms}"
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <ShieldAlert size={14} className="text-red-500" /> AI Severity Verdict
                  </h3>
                  <div className={`p-4 rounded-2xl border ${
                    data.severity === 'HIGH' ? 'bg-red-500/10 border-red-500/30' : 'bg-amber-500/10 border-amber-500/30'
                  }`}>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xl font-black text-white">{data.severity}</span>
                      <span className="text-sm font-bold text-slate-400">Score: {data.score}/100</span>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{data.triage_reason}</p>
                  </div>
                </section>
              </div>

              {/* Clinical Intelligence */}
              <div className="space-y-6">
                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Clock size={14} className="text-amber-500" /> Routing Intelligence
                  </h3>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center py-2 border-b border-slate-800/50">
                      <span className="text-sm text-slate-500">Care Level</span>
                      <span className="text-sm font-bold text-white">{data.care_level || 'Standard'}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-slate-800/50">
                      <span className="text-sm text-slate-500">Est. Wait Time</span>
                      <span className="text-sm font-bold text-white">{data.estimated_wait || 'Calculated on arrival'}</span>
                    </div>
                    <div className="pt-2">
                       <p className="text-[10px] font-bold text-slate-600 mb-1 uppercase tracking-widest">Routing Logic</p>
                       <p className="text-xs text-slate-400 leading-relaxed">{data.routing_reason}</p>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Pill size={14} className="text-purple-500" /> Suggested Medications
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {data.medications?.map((m, i) => (
                      <span key={i} className="px-3 py-1 bg-purple-500/10 border border-purple-500/30 text-purple-400 rounded-lg text-xs font-bold">
                        {m}
                      </span>
                    )) || <span className="text-slate-600 text-xs italic">No specific medications recommended</span>}
                  </div>
                </section>

                <section>
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <ListChecks size={14} className="text-emerald-500" /> Immediate Clinical Steps
                  </h3>
                  <ul className="space-y-2">
                    {data.steps?.map((step, i) => (
                      <li key={i} className="flex gap-3 text-xs text-slate-300">
                        <span className="text-emerald-500 font-bold">{i+1}.</span> {step}
                      </li>
                    )) || <li className="text-slate-600 text-xs italic text-center py-4 border-2 border-dashed border-slate-900 rounded-xl">Standard intake protocol follows</li>}
                  </ul>
                </section>
              </div>

            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 bg-slate-900 border-t border-slate-800 text-center">
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">
            AHTA Clinical Record System v2.0  |  Confidential Medical Data  |  AI-Generated Content
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default ClinicalFileModal;
