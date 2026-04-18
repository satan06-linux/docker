import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX, Square } from 'lucide-react';
import { useTTS, buildTriageSpeech } from '../hooks/useTTS';

/**
 * TTSPlayer
 * Auto-reads the triage result aloud when the dashboard loads.
 * Shows a floating pill with speaking animation + stop button.
 *
 * Props: data — the triage data object from Dashboard
 */
export default function TTSPlayer({ data }) {
  const { speak, stop, speaking, supported } = useTTS();
  const [dismissed, setDismissed] = useState(false);
  const [hasSpoken,  setHasSpoken]  = useState(false);

  // Auto-speak once on mount (after 1.2s delay so page renders first)
  useEffect(() => {
    if (!supported || hasSpoken || dismissed) return;
    const t = setTimeout(() => {
      const text = buildTriageSpeech(data);
      speak(text);
      setHasSpoken(true);
    }, 1200);
    return () => clearTimeout(t);
  }, [supported]);

  const handleStop = () => {
    stop();
    setDismissed(true);
  };

  const handleReplay = () => {
    setDismissed(false);
    const text = buildTriageSpeech(data);
    speak(text);
  };

  if (!supported) return null;

  return (
    <div className="fixed bottom-6 left-6 z-40 flex flex-col gap-2 items-start">
      <AnimatePresence>
        {speaking && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="flex items-center gap-3 px-4 py-3 bg-[#0a0f1e]/95 border border-primary/30 rounded-2xl shadow-[0_0_20px_rgba(14,165,233,0.2)] backdrop-blur-md"
          >
            {/* Animated sound bars */}
            <div className="flex items-end gap-0.5 h-5">
              {[0, 1, 2, 3, 4].map(i => (
                <motion.div key={i}
                  className="w-1 bg-primary rounded-full"
                  animate={{ height: ['4px', '16px', '6px', '14px', '4px'] }}
                  transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
                />
              ))}
            </div>
            <span className="text-xs text-primary font-semibold">Reading your results...</span>
            <button onClick={handleStop}
              className="p-1.5 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-colors">
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Replay button — shown after speaking finishes */}
      <AnimatePresence>
        {!speaking && hasSpoken && !dismissed && (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={handleReplay}
            className="flex items-center gap-2 px-3 py-2 bg-[#0a0f1e]/80 border border-white/10 rounded-xl text-xs text-gray-400 hover:text-white hover:border-primary/40 transition-all backdrop-blur-md"
          >
            <Volume2 className="w-3.5 h-3.5" /> Replay summary
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
