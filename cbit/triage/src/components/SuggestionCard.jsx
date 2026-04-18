import React from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, ArrowRight } from 'lucide-react';

export default function SuggestionCard({ suggestions }) {
  return (
    <motion.div 
      className="glass-card p-6 h-full"
      whileHover={{ scale: 1.02 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-4">
        <Lightbulb className="w-6 h-6 text-moderate" />
        <h3 className="text-xl font-semibold text-white">Recommended Actions</h3>
      </div>
      
      <div className="space-y-4">
        {suggestions.map((suggestion, idx) => (
          <motion.div 
            key={idx}
            className="group flex flex-col p-4 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 hover:border-white/20 transition-all cursor-pointer"
            whileHover={{ x: 5 }}
          >
            <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                    <div className="mt-1 w-2 h-2 rounded-full bg-moderate shrink-0" />
                    <span className="text-gray-200 font-medium">{suggestion}</span>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-500 group-hover:text-moderate transition-colors shrink-0" />
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
