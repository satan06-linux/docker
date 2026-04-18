import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertOctagon, MapPin, CheckCircle2, X, Loader } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage.jsx';

const API = `http://${window.location.hostname}:5000`;

/**
 * SOSButton — Floating emergency button
 *
 * On tap:
 *  1. Gets live GPS location
 *  2. Sends emergency triage to backend with SOS symptoms
 *  3. Backend triggers SMS to nearest hospital with Google Maps link
 *  4. Shows status + case ID to user
 *
 * Holds 2s to prevent accidental triggers.
 */
export default function SOSButton() {
  const { t } = useLanguage();
  const [phase,    setPhase]    = useState('idle');  // idle | holding | locating | sending | done | error
  const [holdPct,  setHoldPct]  = useState(0);
  const [caseId,   setCaseId]   = useState(null);
  const [location, setLocation] = useState(null);
  const [error,    setError]    = useState('');
  const holdRef  = useRef(null);
  const timerRef = useRef(null);

  // Hold-to-activate: 2 seconds
  const HOLD_MS = 2000;
  const STEPS   = 40;

  const startHold = () => {
    if (phase !== 'idle') return;
    setPhase('holding');
    setHoldPct(0);
    let step = 0;
    holdRef.current = setInterval(() => {
      step++;
      setHoldPct(Math.round((step / STEPS) * 100));
      if (step >= STEPS) {
        clearInterval(holdRef.current);
        triggerSOS();
      }
    }, HOLD_MS / STEPS);
  };

  const cancelHold = () => {
    if (phase !== 'holding') return;
    clearInterval(holdRef.current);
    setPhase('idle');
    setHoldPct(0);
  };

  const triggerSOS = async () => {
    setPhase('locating');
    let lat = null, lon = null;

    try {
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, {
          timeout: 8000, enableHighAccuracy: true
        })
      );
      lat = pos.coords.latitude;
      lon = pos.coords.longitude;
      setLocation({ lat, lon });
    } catch {
      // Location denied — still send SOS without location
    }

    setPhase('sending');

    try {
      const token = sessionStorage.getItem('ahta_token') || '';
      const res = await fetch(`${API}/sos`, {
        method:  'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          lat, lon,
          symptoms:    'SOS EMERGENCY — Patient triggered emergency button. Immediate assistance required.',
          age:         30,   // default — unknown
          temperature: 37.0,
          spo2:        95,
          heart_rate:  100,
        }),
      });
      const data = await res.json();
      if (data.case_id) {
        setCaseId(data.case_id);
        setPhase('done');
        // Auto-dismiss after 30s
        timerRef.current = setTimeout(() => setPhase('idle'), 30000);
      } else {
        throw new Error(data.error || 'SOS failed');
      }
    } catch (e) {
      setError(e.message);
      setPhase('error');
    }
  };

  useEffect(() => () => {
    clearInterval(holdRef.current);
    clearTimeout(timerRef.current);
  }, []);

  const dismiss = () => {
    clearTimeout(timerRef.current);
    setPhase('idle');
    setCaseId(null);
    setError('');
    setHoldPct(0);
  };

  return (
    <>
      {/* ── Floating SOS Button ── */}
      <div className="fixed bottom-24 right-6 z-50 flex flex-col items-end gap-3">

        {/* Status card */}
        <AnimatePresence>
          {phase !== 'idle' && phase !== 'holding' && (
            <motion.div
              initial={{ opacity: 0, x: 40, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.9 }}
              className={`w-72 rounded-2xl border p-4 shadow-2xl backdrop-blur-md ${
                phase === 'done'
                  ? 'bg-emerald-950/90 border-emerald-500/40'
                  : phase === 'error'
                  ? 'bg-red-950/90 border-red-500/40'
                  : 'bg-[#0a0f1e]/95 border-red-500/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {phase === 'locating' && <Loader className="w-5 h-5 text-red-400 animate-spin shrink-0" />}
                  {phase === 'sending'  && <Loader className="w-5 h-5 text-red-400 animate-spin shrink-0" />}
                  {phase === 'done'     && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                  {phase === 'error'    && <AlertOctagon className="w-5 h-5 text-red-400 shrink-0" />}
                  <div>
                    <p className={`font-bold text-sm ${
                      phase === 'done' ? 'text-emerald-400' :
                      phase === 'error' ? 'text-red-400' : 'text-red-400'
                    }`}>
                      {phase === 'locating' && 'Getting your location...'}
                      {phase === 'sending'  && t('sosSending')}
                      {phase === 'done'     && t('sosSent')}
                      {phase === 'error'    && 'SOS Failed'}
                    </p>
                    {phase === 'done' && caseId && (
                      <p className="text-xs text-emerald-300 mt-0.5">Case #{caseId} · Hospital notified</p>
                    )}
                    {phase === 'done' && location && (
                      <a
                        href={`https://maps.google.com/?q=${location.lat},${location.lon}`}
                        target="_blank" rel="noreferrer"
                        className="flex items-center gap-1 text-xs text-emerald-400 underline mt-1"
                      >
                        <MapPin className="w-3 h-3" /> Your location shared
                      </a>
                    )}
                    {phase === 'error' && (
                      <p className="text-xs text-red-300 mt-0.5">{error}</p>
                    )}
                  </div>
                </div>
                {(phase === 'done' || phase === 'error') && (
                  <button onClick={dismiss} className="text-gray-500 hover:text-white transition-colors shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* The SOS button itself */}
        <div className="relative">
          {/* Pulse rings — always visible */}
          {phase === 'idle' && (
            <>
              <motion.div className="absolute inset-0 rounded-full bg-red-500/20"
                animate={{ scale: [1, 1.6, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 2, repeat: Infinity }} />
              <motion.div className="absolute inset-0 rounded-full bg-red-500/10"
                animate={{ scale: [1, 2.2, 1], opacity: [0.4, 0, 0.4] }}
                transition={{ duration: 2, repeat: Infinity, delay: 0.4 }} />
            </>
          )}

          {/* Hold progress ring */}
          {phase === 'holding' && (
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 56 56">
              <circle cx="28" cy="28" r="26" fill="none" stroke="rgba(239,68,68,0.2)" strokeWidth="3" />
              <circle cx="28" cy="28" r="26" fill="none" stroke="#ef4444" strokeWidth="3"
                strokeDasharray={`${2 * Math.PI * 26}`}
                strokeDashoffset={`${2 * Math.PI * 26 * (1 - holdPct / 100)}`}
                strokeLinecap="round" />
            </svg>
          )}

          <motion.button
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            whileTap={{ scale: 0.93 }}
            className={`relative w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-all ${
              phase === 'done'
                ? 'bg-emerald-600 shadow-emerald-500/40'
                : 'bg-red-600 shadow-red-500/50 hover:bg-red-500'
            }`}
            style={{ boxShadow: phase === 'idle' ? '0 0 24px rgba(239,68,68,0.5)' : undefined }}
          >
            {phase === 'done'
              ? <CheckCircle2 className="w-7 h-7 text-white" />
              : <AlertOctagon className="w-7 h-7 text-white" />
            }
          </motion.button>
        </div>

        {/* Label */}
        {phase === 'idle' && (
          <p className="text-[10px] text-red-400/70 font-bold uppercase tracking-wider text-right">
            Hold for SOS
          </p>
        )}
        {phase === 'holding' && (
          <p className="text-[10px] text-red-400 font-bold uppercase tracking-wider animate-pulse">
            Hold... {holdPct}%
          </p>
        )}
      </div>
    </>
  );
}
