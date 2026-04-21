import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Frown, Smile, Meh } from 'lucide-react';

// Lazy load face-api to avoid build issues with CJS/ESM
let faceapi = null;
async function loadFaceApi() {
  if (!faceapi) {
    faceapi = await import('face-api.js');
  }
  return faceapi;
}

// Models served from local public/models folder — works offline
const MODEL_URL = '/models';

// Map face-api.js expressions → pain score (0–10)
const EXPRESSION_PAIN_MAP = {
  happy:     0,
  neutral:   1,
  surprised: 3,
  sad:       5,
  fearful:   7,
  disgusted: 7,
  angry:     8,
};

function getPainLabel(score) {
  if (score === 0)          return { label: 'No Pain',      color: 'text-low',      bg: 'bg-low/20',      border: 'border-low/30' };
  if (score <= 2)           return { label: 'Minimal',      color: 'text-low',      bg: 'bg-low/20',      border: 'border-low/30' };
  if (score <= 4)           return { label: 'Mild',         color: 'text-primary',  bg: 'bg-primary/20',  border: 'border-primary/30' };
  if (score <= 6)           return { label: 'Moderate',     color: 'text-moderate', bg: 'bg-moderate/20', border: 'border-moderate/30' };
  if (score <= 8)           return { label: 'Severe',       color: 'text-highRisk', bg: 'bg-highRisk/20', border: 'border-highRisk/30' };
  return                           { label: 'Critical',     color: 'text-highRisk', bg: 'bg-highRisk/30', border: 'border-highRisk/50' };
}

let modelsLoaded = false; // module-level cache so we only load once

export default function PainScoreDetector({ videoRef, active, onPainScore }) {
  const [loading, setLoading]   = useState(false);
  const [score,   setScore]     = useState(null);
  const [topExpr, setTopExpr]   = useState('');
  const [error,   setError]     = useState('');
  const intervalRef             = useRef(null);

  // Load models once
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    const load = async () => {
      if (modelsLoaded) { startDetection(); return; }
      setLoading(true);
      try {
        const fa = await loadFaceApi();
        faceapi = fa;
        await Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          fa.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        modelsLoaded = true;
        if (!cancelled) { setLoading(false); startDetection(); }
      } catch (e) {
        if (!cancelled) {
          setError('Model load failed — check internet connection.');
          setLoading(false);
        }
      }
    };

    load();
    return () => { cancelled = true; stopDetection(); };
  }, [active]);

  const startDetection = () => {
    stopDetection();
    intervalRef.current = setInterval(async () => {
      const video = videoRef?.current;
      if (!video || video.readyState < 2) return;

      try {
        const result = await faceapi
          .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }))
          .withFaceExpressions();

        if (!result) return;

        const expressions = result.expressions;
        // Find the dominant expression
        const dominant = Object.entries(expressions)
          .sort((a, b) => b[1] - a[1])[0];

        if (!dominant || dominant[1] < 0.3) return; // skip low-confidence frames

        const expressionName = dominant[0];
        const painScore = EXPRESSION_PAIN_MAP[expressionName] ?? 1;

        setScore(painScore);
        setTopExpr(expressionName);
        if (onPainScore) onPainScore(painScore, expressionName);
      } catch (_) {
        // silent — detection frames can fail occasionally
      }
    }, 1500); // run every 1.5 seconds
  };

  const stopDetection = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  if (!active) return null;

  const painInfo = score !== null ? getPainLabel(score) : null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        className="mt-4 p-3 rounded-xl bg-black/30 border border-white/10"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Frown className="w-3.5 h-3.5" /> AI Pain Score
          </span>
          {topExpr && (
            <span className="text-xs text-gray-500 italic capitalize">
              Detected: {topExpr}
            </span>
          )}
        </div>

        {error ? (
          <p className="text-xs text-highRisk">{error}</p>
        ) : loading ? (
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <div className="w-3 h-3 border border-primary border-t-transparent rounded-full animate-spin" />
            Loading expression model...
          </div>
        ) : score === null ? (
          <p className="text-xs text-gray-500">Scanning face for pain indicators...</p>
        ) : (
          <div className="flex items-center gap-3">
            {/* Score bar */}
            <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${
                  score <= 2 ? 'bg-low' : score <= 5 ? 'bg-moderate' : 'bg-highRisk'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${score * 10}%` }}
                transition={{ type: 'spring', stiffness: 80 }}
              />
            </div>

            {/* Numeric badge */}
            <motion.div
              key={score}
              initial={{ scale: 1.3, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`px-2 py-1 rounded-lg text-xs font-black border ${painInfo?.bg} ${painInfo?.border} ${painInfo?.color} min-w-[2.5rem] text-center`}
            >
              {score}/10
            </motion.div>

            {/* Label */}
            <span className={`text-xs font-bold ${painInfo?.color}`}>{painInfo?.label}</span>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
