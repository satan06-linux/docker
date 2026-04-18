import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Globe, Check, ArrowRight, HeartPulse } from 'lucide-react';
import { useLanguage, LANGUAGES } from '../hooks/useLanguage.jsx';

/**
 * LanguageWelcome
 * Shown on first visit (no saved language preference).
 * Auto-detects browser language and pre-selects it.
 * User confirms or picks another → dismissed permanently.
 */
export default function LanguageWelcome() {
  const { lang, setLang } = useLanguage();
  const [visible,  setVisible]  = useState(false);
  const [selected, setSelected] = useState(lang);

  useEffect(() => {
    // Only show if user has never picked a language
    const saved = localStorage.getItem('ahta_lang');
    if (saved) return; // already chosen

    // Auto-detect from browser
    const browserLang = navigator.language?.slice(0, 2).toLowerCase();
    const match = LANGUAGES.find(l => l.code === browserLang);
    if (match && match.code !== 'en') {
      setSelected(match.code);
    }

    // Small delay so the page renders first
    const t = setTimeout(() => setVisible(true), 600);
    return () => clearTimeout(t);
  }, []);

  const confirm = () => {
    setLang(selected);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1,    y: 0  }}
            exit={{    opacity: 0, scale: 0.95,  y: 12 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            className="w-full max-w-sm bg-[#0d1424] border border-white/10 rounded-3xl shadow-card-lg overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 pt-7 pb-5 text-center border-b border-white/5">
              <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/25 flex items-center justify-center mx-auto mb-4">
                <Globe className="w-6 h-6 text-primary" />
              </div>
              <h2 className="text-lg font-bold text-white mb-1">Choose your language</h2>
              <p className="text-xs text-gray-500">
                भाषा चुनें · மொழியை தேர்ந்தெடுக்கவும் · భాష ఎంచుకోండి
              </p>
            </div>

            {/* Language grid */}
            <div className="p-4 grid grid-cols-2 gap-2 max-h-72 overflow-y-auto">
              {LANGUAGES.map(l => (
                <button key={l.code} onClick={() => setSelected(l.code)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all ${
                    selected === l.code
                      ? 'bg-primary/15 border-primary/40 text-white'
                      : 'bg-white/3 border-white/8 text-gray-300 hover:bg-white/6 hover:border-white/14'
                  }`}>
                  <div>
                    <p className="text-sm font-semibold leading-none">{l.native}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5">{l.name}</p>
                  </div>
                  {selected === l.code && (
                    <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                  )}
                </button>
              ))}
            </div>

            {/* Confirm */}
            <div className="px-4 pb-5 pt-2">
              <button onClick={confirm}
                className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-sm rounded-xl shadow-glow transition-all hover:shadow-glow-lg active:scale-[0.98]">
                <HeartPulse className="w-4 h-4" />
                Continue with {LANGUAGES.find(l => l.code === selected)?.native || 'English'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-center text-[10px] text-gray-600 mt-3">
                You can change this anytime from the top navigation bar
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
