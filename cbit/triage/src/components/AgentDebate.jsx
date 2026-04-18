import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Stethoscope, MapPin, FileText, CheckCircle2 } from 'lucide-react';

export default function AgentDebate({ trace }) {
  const [messages, setMessages] = useState([]);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!trace || trace.length === 0) return;
    
    // Convert the clinical JSON outputs into a "Debate/Conversation" format
    const debateScript = [];
    
    trace.forEach((t) => {
      if (!t || !t.output) return;
      
      if (t.agent === 'TriageAgent') {
        debateScript.push({
          agent: 'Triage Agent',
          icon: ActivityIcon,
          color: 'text-primary',
          bg: 'bg-primary/20 border-primary/30',
          text: `Initial assessment completed. Patient exhibits a Severity Score of ${t.output.score} (${t.output.severity}). Confidence level: ${(t.output.confidence * 100).toFixed(0)}%.`
        });
        if (t.output.severity === "HIGH") {
            debateScript.push({
                agent: 'Triage Agent', icon: ActivityIcon, color: 'text-primary', bg: 'bg-primary/20 border-primary/30',
                text: `CRITICAL ALERT: ${t.output.reason}`
            });
        }
      } else if (t.agent === 'DiagnosisAgent') {
        debateScript.push({
          agent: 'Diagnosis Agent',
          icon: Brain,
          color: 'text-indigo-400',
          bg: 'bg-indigo-500/20 border-indigo-500/30',
          text: `Analyzing symptoms... I suspect ${t.output.possible_conditions?.join(', ')}. Noted risk flags: ${t.output.risk_flags?.join(', ')}.`
        });
      } else if (t.agent === 'RoutingAgent') {
        debateScript.push({
          agent: 'Routing Agent',
          icon: MapPin,
          color: 'text-moderate',
          bg: 'bg-moderate/20 border-moderate/30',
          text: `Routing patient to ${t.output.department}. Current Urgency: ${t.output.urgency}. Estimated wait: ${t.output.estimated_wait}.`
        });
      } else if (t.agent === 'RecommendationAgent') {
        debateScript.push({
          agent: 'Recommendation Agent',
          icon: FileText,
          color: 'text-low',
          bg: 'bg-low/20 border-low/30',
          text: `Starting critical interventions: ${t.output.tests?.join(', ')}. Priority steps: ${t.output.steps?.join(', ')}.`
        });
      } else {
        console.warn('Unknown agent in trace:', t.agent);
      }
    });

    debateScript.push({
      agent: 'System Consensus',
      icon: CheckCircle2,
      color: 'text-white',
      bg: 'bg-white/20 border-white/30',
      text: 'Debate concluded. Treatment protocols locked.'
    });

    // Animate typing out the debate
    let idx = 0;
    setMessages([]);
    const interval = setInterval(() => {
      if (idx < debateScript.length) {
        setMessages(prev => [...prev, debateScript[idx]]);
        idx++;
        // scroll to bottom
        if (containerRef.current) containerRef.current.scrollTop = containerRef.current.scrollHeight;
      } else {
        clearInterval(interval);
      }
    }, 1200);

    return () => clearInterval(interval);
  }, [trace]);

  if (!trace || trace.length === 0) return null;

  return (
    <motion.div
      className="glass-card p-0 overflow-hidden flex flex-col"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
    >
      <div className="flex items-center gap-3 p-4 border-b border-white/10 bg-black/40">
        <Brain className="w-5 h-5 text-indigo-400" />
        <h3 className="text-lg font-bold text-white">Live Agent Debate Terminal</h3>
        <div className="ml-auto w-2 h-2 rounded-full bg-primary animate-pulse" />
      </div>

      <div ref={containerRef} className="p-4 space-y-4 max-h-[300px] overflow-y-auto font-mono text-sm">
        <AnimatePresence>
          {messages.map((m, i) => {
            if (!m || !m.icon) return null;
            const Icon = m.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-start gap-3"
              >
                <div className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${m.bg}`}>
                  <Icon className={`w-4 h-4 ${m.color}`} />
                </div>
                <div className="flex-1 mt-1">
                  <span className={`font-bold mr-2 uppercase text-xs tracking-wider ${m.color}`}>{m.agent || 'Agent'}:</span>
                  <span className="text-gray-300 leading-relaxed">{m.text || '...'}</span>
                </div>
              </motion.div>
            );
          })}
          {messages.length < 5 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-full border border-white/10 bg-white/5 flex items-center justify-center shrink-0">
                <span className="w-1 h-1 rounded-full bg-gray-500 animate-ping" />
              </div>
              <div className="flex-1 mt-1 flex gap-1">
                 <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                 <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                 <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function ActivityIcon(props) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>;
}
