import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Info } from 'lucide-react';

export default function RiskCard({ severity, confidence, score }) {
  const isHigh = severity === 'HIGH';
  const isModerate = severity === 'MODERATE';
  
  const colorClass = isHigh ? 'text-highRisk shadow-[0_0_30px_rgba(239,68,68,0.3)] border-highRisk/30' : 
                     isModerate ? 'text-moderate shadow-[0_0_30px_rgba(249,115,22,0.3)] border-moderate/30' : 
                     'text-low shadow-[0_0_30px_rgba(34,197,94,0.3)] border-low/30';

  const bgGlowClass = isHigh ? 'bg-highRisk/10' : isModerate ? 'bg-moderate/10' : 'bg-low/10';

  return (
    <motion.div 
      className={`glass-card p-6 flex flex-col items-center justify-center relative overflow-hidden ${colorClass}`}
      whileHover={{ scale: 1.03, rotateX: 5, rotateY: 5 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      <div className={`absolute inset-0 ${bgGlowClass} blur-xl pointer-events-none`}></div>
      <div className="z-10 flex flex-col items-center text-center">
        <AlertTriangle className={`w-16 h-16 mb-4 ${isHigh ? 'text-highRisk' : isModerate ? 'text-moderate' : 'text-low'}`} />
        <h2 className="text-xl font-semibold text-gray-300 uppercase tracking-widest mb-1">Risk Assessment</h2>
        <h1 className={`text-5xl font-bold tracking-tight mb-2 ${isHigh ? 'text-highRisk' : isModerate ? 'text-moderate' : 'text-low'}`}>
          {severity}
        </h1>
        <div className="flex items-center gap-2 mt-4 px-4 py-2 bg-black/40 rounded-full border border-white/10">
          <Info className="w-4 h-4 text-primary" />
          <span className="text-sm font-medium text-gray-300">
            AI Certainty: <span className="text-white font-bold">{(confidence * 100).toFixed(0)}%</span>
          </span>
        </div>
        {score !== undefined && (
          <div className="flex items-center gap-2 mt-2 px-4 py-2 bg-black/40 rounded-full border border-white/10">
            <span className="text-sm font-medium text-gray-300">
              Risk Score: <span className="text-white font-bold">{score}/100</span>
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
