import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, ChevronRight, Loader, AlertTriangle, CheckCircle2, SkipForward } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../hooks/useLanguage.jsx';

/**
 * SymptomVerifier
 * Shows 3 AI-generated follow-up questions after symptom entry.
 * Patient answers → passed to triage as verification_answers.
 *
 * Props:
 *   symptoms, vitals, age  — from intake form
 *   onComplete(answers)    — called with answers array when done
 *   onSkip()               — called if patient skips verification
 */
export default function SymptomVerifier({ symptoms, vitals, age, onComplete, onSkip }) {
  const { t } = useLanguage();
  const [questions, setQuestions] = useState([]);
  const [answers,   setAnswers]   = useState({});   // { q1: "option text", ... }
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [current,   setCurrent]   = useState(0);    // which question we're on
  const [done,      setDone]      = useState(false);

  useEffect(() => {
    fetchQuestions();
  }, []);

  const fetchQuestions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getQuestions({
        symptoms,
        age:         Number(age),
        temperature: Number(vitals.temperature),
        spo2:        Number(vitals.spo2),
        heart_rate:  Number(vitals.heart_rate),
      });
      setQuestions(res.questions || []);
    } catch (e) {
      setError('Could not load questions. You can skip verification.');
    } finally {
      setLoading(false);
    }
  };

  const selectAnswer = (qId, option) => {
    setAnswers(prev => ({ ...prev, [qId]: option }));
  };

  const handleNext = () => {
    if (current < questions.length - 1) {
      setCurrent(c => c + 1);
    } else {
      // All answered — build qa_pairs and finish
      setDone(true);
      const qa_pairs = questions.map(q => ({
        question: q.text,
        answer:   answers[q.id] || 'No answer',
      }));
      setTimeout(() => onComplete(qa_pairs), 600);
    }
  };

  const currentQ   = questions[current];
  const hasAnswer  = currentQ && answers[currentQ.id];
  const progress   = questions.length > 0 ? ((current + (hasAnswer ? 1 : 0)) / questions.length) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg bg-[#0a0f1e] border border-white/10 rounded-3xl overflow-hidden shadow-2xl">

        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-white/5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base leading-none">{t('verifySymptoms')}</h2>
              <p className="text-gray-500 text-xs mt-0.5">{t('verifyDesc')}</p>
            </div>
            <button onClick={onSkip}
              className="ml-auto flex items-center gap-1 text-xs text-gray-600 hover:text-gray-400 transition-colors">
              <SkipForward className="w-3.5 h-3.5" /> {t('skip')}
            </button>
          </div>

          {/* Progress bar */}
          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-primary rounded-full"
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-gray-600 mt-1">
            <span>Question {Math.min(current + 1, questions.length)} of {questions.length}</span>
            <span>{Math.round(progress)}% complete</span>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 min-h-[260px] flex flex-col justify-center">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-gray-500">
              <Loader className="w-6 h-6 animate-spin text-primary" />
              <p className="text-sm">Generating verification questions...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-moderate" />
              <p className="text-sm text-gray-400 text-center">{error}</p>
              <button onClick={onSkip}
                className="px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-gray-300 hover:bg-white/10 transition-all">
                Continue without verification
              </button>
            </div>
          ) : done ? (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-3">
              <CheckCircle2 className="w-10 h-10 text-low" />
              <p className="text-white font-bold">Verification complete</p>
              <p className="text-gray-500 text-sm">Running AI analysis...</p>
            </motion.div>
          ) : currentQ ? (
            <AnimatePresence mode="wait">
              <motion.div key={current}
                initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}
                className="space-y-5">

                {/* Question */}
                <p className="text-white font-semibold text-base leading-relaxed">
                  {currentQ.text}
                </p>

                {/* Options */}
                <div className="space-y-2.5">
                  {currentQ.options?.map((opt, i) => (
                    <motion.button key={i}
                      whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }}
                      onClick={() => selectAnswer(currentQ.id, opt)}
                      className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all ${
                        answers[currentQ.id] === opt
                          ? 'bg-primary/20 border-primary/60 text-white font-semibold shadow-[0_0_12px_rgba(14,165,233,0.2)]'
                          : 'bg-white/3 border-white/8 text-gray-300 hover:border-white/20 hover:bg-white/5'
                      }`}>
                      <span className="text-gray-500 mr-2 font-mono text-xs">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      {opt}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          ) : null}
        </div>

        {/* Footer */}
        {!loading && !error && !done && (
          <div className="px-6 pb-6">
            <motion.button
              whileHover={{ scale: hasAnswer ? 1.02 : 1 }}
              whileTap={{ scale: hasAnswer ? 0.98 : 1 }}
              onClick={handleNext}
              disabled={!hasAnswer}
              className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                hasAnswer
                  ? 'bg-gradient-to-r from-primary to-blue-600 text-white shadow-[0_0_20px_rgba(14,165,233,0.3)]'
                  : 'bg-white/5 text-gray-600 cursor-not-allowed border border-white/5'
              }`}>
              {current < questions.length - 1
                ? <><ChevronRight className="w-4 h-4" /> {t('next')}</>
                : <><CheckCircle2 className="w-4 h-4" /> {t('submitAnalyze')}</>}
            </motion.button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
