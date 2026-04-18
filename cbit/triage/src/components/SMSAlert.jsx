import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, CheckCircle2, AlertTriangle, Loader } from 'lucide-react';
import { api } from '../api';

export default function SMSAlert({ isActive, caseId }) {
  const [visible, setVisible]   = useState(false);
  const [status, setStatus]     = useState('idle');   // idle | sending | sent | failed | simulated
  const [detail, setDetail]     = useState('');

  useEffect(() => {
    if (!isActive || !caseId || caseId === 'DEMO') return;

    const t = setTimeout(async () => {
      setVisible(true);
      setStatus('sending');

      try {
        const res = await api.sendEmergencySMS(caseId);
        if (res.success) {
          setStatus('sent');
          setDetail(`SID: ${res.message_sid?.slice(-8) ?? '—'}`);
        } else if (res.simulated) {
          setStatus('simulated');
          setDetail('Configure Twilio in .env for real SMS');
        } else {
          setStatus('failed');
          setDetail(res.error || 'Unknown error');
        }
      } catch {
        setStatus('simulated');
        setDetail('Backend SMS endpoint unreachable');
      }

      // Auto-hide after 8s
      setTimeout(() => setVisible(false), 8000);
    }, 1500);

    return () => clearTimeout(t);
  }, [isActive, caseId]);

  const CONFIG = {
    sending:   { icon: Loader,        color: 'text-primary',  border: 'border-primary/30',  bg: 'bg-primary/10',  label: 'Sending Emergency SMS...',  spin: true  },
    sent:      { icon: CheckCircle2,  color: 'text-low',      border: 'border-low/30',      bg: 'bg-low/10',      label: 'Emergency SMS Sent ✓',       spin: false },
    simulated: { icon: MessageSquare, color: 'text-moderate', border: 'border-moderate/30', bg: 'bg-moderate/10', label: 'SMS Simulated (no Twilio)',   spin: false },
    failed:    { icon: AlertTriangle, color: 'text-highRisk', border: 'border-highRisk/30', bg: 'bg-highRisk/10', label: 'SMS Failed',                  spin: false },
  };

  const cfg = CONFIG[status] || CONFIG.sending;
  const Icon = cfg.icon;

  return (
    <AnimatePresence>
      {visible && status !== 'idle' && (
        <motion.div
          initial={{ opacity: 0, y: 80, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 80, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className={`fixed bottom-6 right-6 z-50 w-80 glass-card p-4 border ${cfg.border} shadow-[0_0_30px_rgba(34,197,94,0.2)]`}
        >
          <div className="flex items-start gap-3">
            <div className={`p-2 ${cfg.bg} rounded-lg shrink-0`}>
              <Icon className={`w-5 h-5 ${cfg.color} ${cfg.spin ? 'animate-spin' : ''}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`font-semibold text-sm ${cfg.color}`}>{cfg.label}</p>
              <p className="text-gray-400 text-xs mt-1">
                {status === 'sending'
                  ? `Notifying emergency contacts for Case #${caseId}...`
                  : status === 'sent'
                  ? `Alert dispatched to emergency contact. ${detail}`
                  : status === 'simulated'
                  ? detail
                  : `Error: ${detail}`
                }
              </p>
              {status === 'sending' && (
                <motion.div className="mt-2 h-1 bg-white/10 rounded-full overflow-hidden">
                  <motion.div className="h-full bg-primary rounded-full"
                    initial={{ width: '0%' }} animate={{ width: '100%' }}
                    transition={{ duration: 2, ease: 'linear' }} />
                </motion.div>
              )}
            </div>
            <button onClick={() => setVisible(false)}
              className="text-gray-500 hover:text-white transition-colors shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
