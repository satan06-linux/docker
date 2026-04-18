import React from 'react';
import { motion } from 'framer-motion';
import { PhoneCall, Ambulance, AlertOctagon } from 'lucide-react';

export default function EmergencyPanel({ isActive }) {
  if (!isActive) return null;

  return (
    <motion.div 
      className="glass-card p-6 border-highRisk/50 relative overflow-hidden"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.02 }}
      transition={{ duration: 0.5 }}
    >
      {/* Pulsing background glow */}
      <motion.div
        className="absolute inset-0 bg-highRisk/20 blur-xl"
        animate={{ opacity: [0.2, 0.5, 0.2] }}
        transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      />
      
      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-4">
            <motion.div
                animate={{ scale: [1, 1.2, 1, 1.2, 1], rotate: [0, -5, 5, -5, 0] }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut", repeatDelay: 1 }}
            >
                <AlertOctagon className="w-8 h-8 text-highRisk drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
            </motion.div>
            <h3 className="text-2xl font-bold text-white tracking-wide">EMERGENCY PROTOCOL ACTIVE</h3>
        </div>
        
        <p className="text-gray-300 mb-6 font-medium">Immediate medical attention is strongly advised based on the AI triage analysis.</p>
        
        <div className="flex flex-col sm:flex-row gap-4">
          <motion.a 
            href="tel:108"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            className="flex-1 flex items-center justify-center gap-2 py-4 bg-highRisk text-white font-bold rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.5)] hover:bg-red-600 transition-colors border border-white/20"
          >
            <PhoneCall className="w-5 h-5" />
            Call Emergency (108)
          </motion.a>
          
          <motion.button 
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            className="flex-1 flex items-center justify-center gap-2 py-4 bg-white/5 text-white font-bold rounded-xl border-2 border-white/30 hover:bg-white/10 transition-colors backdrop-blur-md"
          >
            <Ambulance className="w-5 h-5" />
            Dispatch Ambulance
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}
