import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ScanFace, Camera, AlertTriangle, CheckCircle2, Loader, X, Eye, Palette, Brain } from 'lucide-react';

const API = `http://${window.location.hostname}:5000`;

const SIGNAL_META = {
  pallor:            { icon: Palette, label: 'Pallor',             color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/30' },
  cyanosis:          { icon: AlertTriangle, label: 'Cyanosis',     color: 'text-blue-300',   bg: 'bg-blue-900/20',   border: 'border-blue-400/40' },
  flush:             { icon: Palette, label: 'Skin Flush',         color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30' },
  drowsiness:        { icon: Eye, label: 'Drowsiness',             color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30' },
  facial_asymmetry:  { icon: Brain, label: 'Facial Asymmetry',     color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30' },
};

/**
 * FaceScanAnalyzer
 * Captures a single frame from the camera, sends to backend OpenCV endpoint,
 * displays clinical signals detected from the face.
 *
 * Props:
 *   onSignals(signals, flags) — called when scan completes
 */
export default function FaceScanAnalyzer({ onSignals }) {
  const videoRef   = useRef(null);
  const canvasRef  = useRef(null);
  const streamRef  = useRef(null);

  const [phase,   setPhase]   = useState('idle');   // idle | camera | scanning | result | error
  const [result,  setResult]  = useState(null);
  const [error,   setError]   = useState('');
  const [preview, setPreview] = useState(null);     // base64 preview of captured frame

  const startCamera = useCallback(async () => {
    setError('');
    setPhase('camera');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (e) {
      setError('Camera access denied. Please allow camera and try again.');
      setPhase('error');
    }
  }, []);

  const captureAndScan = useCallback(async () => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    // Draw frame to canvas
    const ctx = canvas.getContext('2d');
    canvas.width  = video.videoWidth  || 320;
    canvas.height = video.videoHeight || 240;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const b64 = canvas.toDataURL('image/jpeg', 0.85);
    setPreview(b64);

    // Stop camera
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;

    setPhase('scanning');

    try {
      const res = await fetch(`${API}/scan/face`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ frame: b64 }),
      });
      const data = await res.json();

      if (!data.available && data.available === false) {
        setError('OpenCV not available on server. ' + (data.error || ''));
        setPhase('error');
        return;
      }

      setResult(data);
      setPhase('result');

      if (onSignals && data.face_detected) {
        onSignals(data.signals || [], data.clinical_flags || []);
      }
    } catch (e) {
      setError('Scan failed: ' + e.message);
      setPhase('error');
    }
  }, [onSignals]);

  const reset = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setPhase('idle');
    setResult(null);
    setPreview(null);
    setError('');
  };

  const severityColor = {
    HIGH:     'text-red-400 border-red-500/40 bg-red-500/10',
    MODERATE: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
    LOW:      'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ScanFace className="w-4 h-4 text-primary" />
        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Face Scan Analysis</span>
        <span className="text-[10px] text-gray-600 ml-1">OpenCV · Clinical signals</span>
      </div>

      <AnimatePresence mode="wait">

        {/* IDLE */}
        {phase === 'idle' && (
          <motion.button key="idle"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={startCamera}
            className="w-full flex items-center justify-center gap-2 py-3 bg-primary/10 hover:bg-primary/20 border border-primary/30 rounded-xl text-primary text-sm font-semibold transition-all active:scale-98">
            <Camera className="w-4 h-4" /> Start Face Scan
          </motion.button>
        )}

        {/* CAMERA — live preview + capture button */}
        {phase === 'camera' && (
          <motion.div key="camera" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="space-y-3">
            <div className="relative rounded-xl overflow-hidden bg-black border border-white/10">
              <video ref={videoRef} className="w-full h-40 object-cover" muted playsInline />
              {/* Face guide overlay */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-24 h-32 border-2 border-primary/60 rounded-full opacity-60" />
              </div>
              <p className="absolute bottom-2 left-0 right-0 text-center text-[10px] text-primary/80 font-semibold">
                Position your face in the oval
              </p>
            </div>
            <canvas ref={canvasRef} className="hidden" />
            <div className="flex gap-2">
              <motion.button whileTap={{ scale: 0.97 }} onClick={captureAndScan}
                className="flex-1 py-2.5 bg-primary text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2">
                <ScanFace className="w-4 h-4" /> Capture & Analyze
              </motion.button>
              <button onClick={reset}
                className="px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-gray-400 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* SCANNING */}
        {phase === 'scanning' && (
          <motion.div key="scanning" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 py-6">
            {preview && (
              <img src={preview} alt="scan" className="w-20 h-16 object-cover rounded-xl border border-white/10 opacity-60" />
            )}
            <div className="flex items-center gap-2 text-primary text-sm">
              <Loader className="w-4 h-4 animate-spin" />
              <span>Analyzing face with OpenCV...</span>
            </div>
            <p className="text-xs text-gray-600">Checking pallor · cyanosis · eye openness · symmetry</p>
          </motion.div>
        )}

        {/* RESULT */}
        {phase === 'result' && result && (
          <motion.div key="result" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-3">

            {!result.face_detected ? (
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-xs text-gray-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-moderate" />
                No face detected. Ensure good lighting and face the camera directly.
              </div>
            ) : (
              <>
                {/* Severity hint */}
                <div className={`flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs font-bold ${severityColor[result.severity_hint] || severityColor.LOW}`}>
                  <span>Face Scan Severity Hint</span>
                  <span>{result.severity_hint}</span>
                </div>

                {/* Signals */}
                {result.signals?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {result.signals.map(sig => {
                      const meta = SIGNAL_META[sig] || { label: sig, color: 'text-gray-400', bg: 'bg-white/5', border: 'border-white/10', icon: AlertTriangle };
                      const Icon = meta.icon;
                      return (
                        <span key={sig} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${meta.color} ${meta.bg} ${meta.border}`}>
                          <Icon className="w-3 h-3" /> {meta.label}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" /> No concerning signals detected
                  </div>
                )}

                {/* Clinical flags */}
                {result.clinical_flags?.length > 0 && (
                  <div className="space-y-1.5">
                    {result.clinical_flags.map((f, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-red-300 bg-red-500/10 px-3 py-2 rounded-xl border border-red-500/20">
                        <AlertTriangle className="w-3 h-3 text-red-400 mt-0.5 shrink-0" /> {f}
                      </div>
                    ))}
                  </div>
                )}

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                  {[
                    { label: 'Eye Open', value: `${(result.metrics?.eye_openness * 100).toFixed(0)}%` },
                    { label: 'Asymmetry', value: result.metrics?.facial_asymmetry?.toFixed(3) },
                    { label: 'Skin R/G/B', value: `${result.metrics?.skin_rgb?.r?.toFixed(0)}/${result.metrics?.skin_rgb?.g?.toFixed(0)}/${result.metrics?.skin_rgb?.b?.toFixed(0)}` },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-white/5 border border-white/8 rounded-lg px-2 py-1.5 text-center">
                      <p className="text-gray-600 mb-0.5">{label}</p>
                      <p className="text-gray-300 font-bold">{value}</p>
                    </div>
                  ))}
                </div>
              </>
            )}

            <button onClick={reset}
              className="text-xs text-gray-600 hover:text-gray-400 transition-colors flex items-center gap-1">
              <Camera className="w-3 h-3" /> Scan again
            </button>
          </motion.div>
        )}

        {/* ERROR */}
        {phase === 'error' && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="space-y-2">
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400">
              {error}
            </div>
            <button onClick={reset} className="text-xs text-gray-500 hover:text-gray-300 transition-colors">
              Try again
            </button>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}
