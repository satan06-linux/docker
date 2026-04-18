import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HeartPulse, Activity } from 'lucide-react';
import HospitalDashboard from './pages/HospitalDashboard';

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-[#020617] text-slate-200">

        {/* Ambient background */}
        <div className="fixed inset-0 pointer-events-none z-0">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-red-500/5 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-cyan-500/5 rounded-full blur-[100px]" />
          {/* Grid */}
          <div className="absolute inset-0"
            style={{
              backgroundImage: 'linear-gradient(rgba(14,165,233,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(14,165,233,0.03) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }} />
          {/* Slow aurora */}
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] animate-spin-slow"
              style={{
                background: 'conic-gradient(from 0deg, transparent 0deg, rgba(239,68,68,0.03) 60deg, transparent 120deg, rgba(14,165,233,0.03) 180deg, transparent 240deg, rgba(239,68,68,0.03) 300deg, transparent 360deg)',
              }} />
          </div>
        </div>

        {/* Navbar */}
        <nav className="sticky top-0 z-50 w-full border-b border-white/[0.07] bg-[#020617]/85 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-4 md:px-6 h-14 flex items-center justify-between">

            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-red-500/20 border border-red-500/30 flex items-center justify-center">
                <HeartPulse className="w-4 h-4 text-red-400" />
              </div>
              <div>
                <span className="text-sm font-bold text-white tracking-tight">AHTA</span>
                <span className="text-xs text-slate-500 ml-1.5 hidden sm:inline">Hospital Portal</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <motion.div
                animate={{ opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                <span className="hidden sm:block">System Active</span>
              </motion.div>

              <div className="flex items-center gap-1 px-2.5 py-1 bg-white/5 border border-white/8 rounded-lg">
                <Activity className="w-3 h-3 text-slate-500" />
                <span className="text-xs text-slate-400 font-medium">Live</span>
              </div>
            </div>
          </div>
        </nav>

        <main className="relative z-10 p-4 md:p-6 max-w-7xl mx-auto">
          <Routes>
            <Route path="/" element={<HospitalDashboard />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
