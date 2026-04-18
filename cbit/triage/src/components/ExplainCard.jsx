import React from 'react';
import { motion } from 'framer-motion';
import { BrainCircuit, CheckCircle2 } from 'lucide-react';

export default function ExplainCard({ reasons }) {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.2 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { opacity: 1, x: 0 }
  };

  return (
    <motion.div 
      className="glass-card p-6 h-full"
      whileHover={{ scale: 1.02 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-4">
        <BrainCircuit className="w-6 h-6 text-primary" />
        <h3 className="text-xl font-semibold text-white">Why this decision?</h3>
      </div>
      
      <motion.ul 
        className="space-y-4"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {reasons.map((reason, idx) => (
          <motion.li key={idx} variants={itemVariants} className="flex items-start gap-3 bg-white/5 p-4 rounded-xl border border-white/5 hover:bg-white/10 transition-colors">
            <CheckCircle2 className="w-5 h-5 text-primary mt-0.5 shrink-0" />
            <span className="text-gray-300 font-medium">{reason}</span>
          </motion.li>
        ))}
      </motion.ul>
    </motion.div>
  );
}
