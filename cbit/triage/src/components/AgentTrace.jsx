import React from 'react';
import { motion } from 'framer-motion';
import { Cpu, Clock } from 'lucide-react';

export default function AgentTrace({ trace }) {
  if (!trace || trace.length === 0) return null;

  return (
    <motion.div
      className="glass-card p-6"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
    >
      <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-4">
        <Cpu className="w-6 h-6 text-primary" />
        <h3 className="text-xl font-semibold text-white">Agent Pipeline Trace</h3>
        <span className="ml-auto text-xs text-gray-500 font-mono">
          {trace.reduce((sum, t) => sum + t.latency_ms, 0)}ms total
        </span>
      </div>

      <div className="space-y-3">
        {trace.map((t, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-start gap-4 p-4 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors"
          >
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/20 border border-primary/30 shrink-0">
              <span className="text-primary text-xs font-bold">{i + 1}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-white font-semibold text-sm">{t.agent}</h4>
                <div className="flex items-center gap-1 text-xs text-gray-400">
                  <Clock className="w-3 h-3" />
                  {t.latency_ms}ms
                </div>
              </div>
              <div className="text-xs text-gray-400 font-mono bg-black/40 p-2 rounded border border-white/5 overflow-x-auto">
                {JSON.stringify(t.output, null, 2)}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
