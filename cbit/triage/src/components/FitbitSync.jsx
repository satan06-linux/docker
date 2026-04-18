import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const FITBIT_SERVICE = 'http://localhost:3001';

export default function FitbitSync({ onData }) {
  const [status, setStatus] = useState('idle'); // idle | waiting | success | error
  const [message, setMessage] = useState('');
  const pollRef = useRef(null);

  const applyData = (json) => {
    const result = {};
    if (json.age != null) result.age = String(json.age);
    if (json.heart_rate != null) result.heart_rate = String(json.heart_rate);
    onData(result);
    setStatus('success');
    setMessage(`Synced — Age: ${json.age ?? '—'}, HR: ${json.heart_rate ?? '—'} bpm`);
    setTimeout(() => setStatus('idle'), 4000);
  };

  const fetchAndApply = async (state) => {
    try {
      const res = await fetch(`${FITBIT_SERVICE}/fitbit/data?state=${state}`);
      const json = await res.json();
      if (json.ready) applyData(json);
    } catch {
      setStatus('error');
      setMessage('Failed to fetch Fitbit data');
    }
  };

  const handleConnect = async () => {
    setStatus('waiting');
    setMessage('Opening Fitbit...');
    clearInterval(pollRef.current);

    try {
      const res = await fetch(`${FITBIT_SERVICE}/fitbit/auth`);
      if (!res.ok) throw new Error('Fitbit service unavailable — is it running on port 3001?');
      const { auth_url, state } = await res.json();

      // Open OAuth popup
      const popup = window.open(auth_url, 'fitbit_oauth', 'width=600,height=700,left=200,top=100');

      if (!popup || popup.closed) {
        // Popup blocked — redirect same tab
        sessionStorage.setItem('fitbit_state', state);
        window.location.href = auth_url;
        return;
      }

      setMessage('Waiting for Fitbit authorization...');

      let dataReceived = false;
      const startTime = Date.now();

      // Listen for postMessage from popup (instant trigger)
      const onMessage = async (event) => {
        if (event.data?.type === 'fitbit_done' && event.data?.state === state) {
          dataReceived = true;
          window.removeEventListener('message', onMessage);
          clearInterval(pollRef.current);
          await fetchAndApply(state);
        }
      };
      window.addEventListener('message', onMessage);

      // Fallback poll every 2s
      pollRef.current = setInterval(async () => {
        if (dataReceived) return;

        try {
          const dataRes = await fetch(`${FITBIT_SERVICE}/fitbit/data?state=${state}`);
          const json = await dataRes.json();
          if (json.ready) {
            dataReceived = true;
            window.removeEventListener('message', onMessage);
            clearInterval(pollRef.current);
            try { popup.close(); } catch {}
            applyData(json);
            return;
          }
        } catch { /* retry silently */ }

        // Only cancel if popup closed AND 6s passed AND no data
        if (!dataReceived && popup.closed && (Date.now() - startTime) > 6000) {
          window.removeEventListener('message', onMessage);
          clearInterval(pollRef.current);
          setStatus('error');
          setMessage('Authorization cancelled');
        }
      }, 2000);

    } catch (err) {
      clearInterval(pollRef.current);
      setStatus('error');
      setMessage(err.message || 'Connection failed');
    }
  };

  const cancel = () => {
    clearInterval(pollRef.current);
    setStatus('idle');
    setMessage('');
  };

  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence mode="wait">
        {status === 'idle' && (
          <motion.button
            key="connect"
            type="button"
            onClick={handleConnect}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#00B0B9]/40 bg-[#00B0B9]/10 hover:bg-[#00B0B9]/20 text-[#00B0B9] text-sm font-semibold transition-all w-fit"
          >
            <FitbitIcon />
            Sync from Fitbit
          </motion.button>
        )}

        {status === 'waiting' && (
          <motion.div
            key="waiting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[#00B0B9]/30 bg-[#00B0B9]/5 text-sm text-gray-300 w-fit"
          >
            <Spinner />
            <span>{message}</span>
            <button type="button" onClick={cancel} className="ml-2 text-xs text-gray-500 hover:text-white transition-colors">
              Cancel
            </button>
          </motion.div>
        )}

        {status === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-low/30 bg-low/10 text-low text-sm font-medium w-fit"
          >
            <CheckIcon />
            {message}
          </motion.div>
        )}

        {status === 'error' && (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-highRisk/30 bg-highRisk/10 text-highRisk text-sm w-fit"
          >
            <span>⚠ {message}</span>
            <button type="button" onClick={() => setStatus('idle')} className="ml-2 text-xs underline hover:no-underline">
              Retry
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FitbitIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="4" r="2" />
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="20" r="2" />
      <circle cx="4" cy="8" r="1.8" />
      <circle cx="4" cy="16" r="1.8" />
      <circle cx="20" cy="8" r="1.8" />
      <circle cx="20" cy="16" r="1.8" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin w-4 h-4 text-[#00B0B9]" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
