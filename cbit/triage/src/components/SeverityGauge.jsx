import React from 'react';
import { motion } from 'framer-motion';

export default function SeverityGauge({ score, confidence, severity }) {
  // Gauge fills based on risk score (0-100); confidence shown as a subtitle
  const percentage = score ?? (confidence * 100);
  const isHigh = severity === 'HIGH';
  const isModerate = severity === 'MODERATE';
  const strokeColor = isHigh ? '#ef4444' : isModerate ? '#f97316' : '#22c55e';
  
  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <motion.div 
      className="glass-card p-6 flex flex-col items-center justify-center relative h-full"
      whileHover={{ scale: 1.03, rotateX: 5, rotateY: -5 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      <h3 className="text-lg font-semibold text-white mb-6">Risk Score</h3>
      <div className="relative flex items-center justify-center mt-2">
        {/* Background circle */}
        <svg className="transform -rotate-90 w-40 h-40">
          <circle
            cx="80"
            cy="80"
            r={radius}
            stroke="currentColor"
            strokeWidth="12"
            fill="transparent"
            className="text-white/10"
          />
          {/* Animated progress circle */}
          <motion.circle
            cx="80"
            cy="80"
            r={radius}
            stroke={strokeColor}
            strokeWidth="12"
            fill="transparent"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1.5, ease: "easeOut", delay: 0.2 }}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 10px ${strokeColor}80)` }}
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="text-3xl font-bold text-white tracking-tighter">{percentage.toFixed(0)}</span>
          <span className="text-xs text-gray-400 mt-0.5">/ 100</span>
        </div>
      </div>
      {confidence !== undefined && (
        <p className="text-xs text-gray-500 mt-4">
          AI Certainty: <span className="text-gray-300 font-medium">{(confidence * 100).toFixed(0)}%</span>
        </p>
      )}
    </motion.div>
  );
}
