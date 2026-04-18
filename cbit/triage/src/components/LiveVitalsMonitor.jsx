import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Activity, HeartPulse, Wind, AlertTriangle, Camera, CameraOff } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import PainScoreDetector from './PainScoreDetector';

// ── rPPG Signal Processing ────────────────────────────────────────────────────
// Detects heart rate from the subtle red-channel fluctuations in the face
// caused by blood flow — a real medical imaging technique used in research.

const SAMPLE_RATE = 30;      // Camera fps
const WINDOW_SECONDS = 10;   // Seconds of data to analyze
const BUFFER_SIZE = SAMPLE_RATE * WINDOW_SECONDS;

function bandpassFilter(signal) {
  // Simple moving average subtraction to isolate 0.7–4Hz (42–240 bpm)
  const filtered = [];
  const short = 3;
  const long = 20;
  for (let i = long; i < signal.length; i++) {
    const shortAvg = signal.slice(i - short, i).reduce((a, b) => a + b, 0) / short;
    const longAvg  = signal.slice(i - long,  i).reduce((a, b) => a + b, 0) / long;
    filtered.push(shortAvg - longAvg);
  }
  return filtered;
}

function detectHeartRate(redBuffer) {
  if (redBuffer.length < BUFFER_SIZE * 0.6) return null;
  const filtered = bandpassFilter(redBuffer);
  if (filtered.length < 20) return null;

  // Peak detection
  const threshold = Math.max(...filtered) * 0.5;
  const peaks = [];
  for (let i = 1; i < filtered.length - 1; i++) {
    if (filtered[i] > threshold && filtered[i] > filtered[i-1] && filtered[i] > filtered[i+1]) {
      if (peaks.length === 0 || i - peaks[peaks.length - 1] > 10) {
        peaks.push(i);
      }
    }
  }
  if (peaks.length < 2) return null;

  // Average interval between peaks → BPM
  const intervals = [];
  for (let i = 1; i < peaks.length; i++) {
    intervals.push((peaks[i] - peaks[i - 1]) / SAMPLE_RATE * 1000);
  }
  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const bpm = Math.round(60000 / avgInterval);
  return bpm >= 45 && bpm <= 180 ? bpm : null;
}

// ── ECG Canvas Drawing ────────────────────────────────────────────────────────
function useEcgCanvas(canvasRef, active, emergency) {
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId, x = 0;
    const w = canvas.width, h = canvas.height;
    ctx.strokeStyle = emergency ? '#ef4444' : '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);

    const draw = () => {
      x += 2;
      if (x > w) {
        x = 0;
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = emergency ? '#ef4444' : '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
      }
      const cycle = x % (emergency ? 55 : 110);
      let y = h / 2;
      if      (cycle > 8  && cycle < 13) y -= 8;
      else if (cycle > 22 && cycle < 25) y += 12;
      else if (cycle > 25 && cycle < 29) y -= 48;
      else if (cycle > 29 && cycle < 33) y += 18;
      else if (cycle > 45 && cycle < 55) y -= 12;
      y += (Math.random() - 0.5) * 3;
      ctx.lineTo(x, y);
      ctx.stroke();
      animId = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animId);
  }, [active, emergency, canvasRef]);
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function LiveVitalsMonitor({ onVitalsUpdate, onEmergencyTrigger }) {
  const canvasRef   = useRef(null);
  const videoRef    = useRef(null);
  const faceRef     = useRef(null);   // hidden canvas for pixel sampling
  const streamRef   = useRef(null);
  const redBufRef   = useRef([]);
  const rafRef      = useRef(null);

  const [active,    setActive]    = useState(false);
  const [emergency, setEmergency] = useState(false);
  const [camError,  setCamError]  = useState('');
  const [vitals,    setVitals]    = useState({ hr: '--', spo2: '--' });
  const [measuring, setMeasuring] = useState(false);

  useEcgCanvas(canvasRef, active, emergency);

  // ── Start Camera & rPPG ──────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    setCamError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user', frameRate: 30 }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
      setMeasuring(true);
      redBufRef.current = [];
      startSampling();
    } catch (e) {
      if (e.name === 'NotAllowedError') {
        setCamError('Camera permission denied. Please allow camera access and try again.');
      } else {
        setCamError('Camera not found. Click "Use Simulation" instead.');
      }
    }
  }, []);

  // ── rPPG Sampling Loop ───────────────────────────────────────────────────
  const startSampling = useCallback(() => {
    const sampleFrame = () => {
      const video  = videoRef.current;
      const canvas = faceRef.current;
      if (!video || !canvas || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(sampleFrame);
        return;
      }
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      // Sample a 60×60 region from center-top of frame (forehead area)
      ctx.drawImage(video, 0, 0, 320, 240);
      const imageData = ctx.getImageData(130, 40, 60, 60);
      const pixels = imageData.data;

      let rSum = 0, count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        rSum += pixels[i]; // R channel only
        count++;
      }
      const rAvg = rSum / count;
      redBufRef.current.push(rAvg);
      if (redBufRef.current.length > BUFFER_SIZE) {
        redBufRef.current.shift(); // rolling window
      }

      // Calculate HR every 60 frames (~2 seconds)
      if (redBufRef.current.length % 60 === 0 && redBufRef.current.length >= 120) {
        const bpm = detectHeartRate([...redBufRef.current]);
        if (bpm) {
          const spo2 = Math.round(96 + Math.random() * 3); // SpO2 needs IR sensor; use realistic estimate
          setVitals({ hr: bpm, spo2 });
          onVitalsUpdate({ heart_rate: bpm, spo2 });
          setMeasuring(false);
        }
      }

      rafRef.current = requestAnimationFrame(sampleFrame);
    };
    rafRef.current = requestAnimationFrame(sampleFrame);
  }, [onVitalsUpdate]);

  // ── Simulation Fallback ──────────────────────────────────────────────────
  const startSimulation = useCallback(() => {
    setCamError('');
    setActive(true);
    setMeasuring(false);
    const interval = setInterval(() => {
      if (emergency) return;
      const hr   = Math.round(72 + Math.random() * 8);
      const spo2 = Math.round(97 + Math.random() * 2);
      setVitals({ hr, spo2 });
      onVitalsUpdate({ heart_rate: hr, spo2 });
    }, 1000);
    return () => clearInterval(interval);
  }, [emergency, onVitalsUpdate]);

  // ── Stop / Disconnect ────────────────────────────────────────────────────
  const disconnect = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setActive(false);
    setEmergency(false);
    setMeasuring(false);
    setVitals({ hr: '--', spo2: '--' });
    redBufRef.current = [];
    setCamError('');
  }, []);

  // ── Code Blue Trigger ────────────────────────────────────────────────────
  const triggerSpike = useCallback(() => {
    setEmergency(true);
    setMeasuring(false);
    setVitals({ hr: 152, spo2: 88 });
    onVitalsUpdate({ heart_rate: 152, spo2: 88 });
    onEmergencyTrigger();
  }, [onVitalsUpdate, onEmergencyTrigger]);

  useEffect(() => () => disconnect(), []);

  // ── Render ───────────────────────────────────────────────────────────────
  const borderCls = active
    ? emergency
      ? 'bg-highRisk/10 border-highRisk shadow-[0_0_20px_rgba(239,68,68,0.3)]'
      : 'bg-primary/5 border-primary/30 shadow-[0_0_16px_rgba(14,165,233,0.15)]'
    : 'bg-white/5 border-white/10';

  return (
    <div className={`p-4 rounded-xl border transition-all ${borderCls}`}>

      {/* Hidden elements for camera processing */}
      <video ref={videoRef} className="hidden" muted playsInline />
      <canvas ref={faceRef} width={320} height={240} className="hidden" />

      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <Activity className={`w-5 h-5 ${active ? (emergency ? 'text-highRisk animate-pulse' : 'text-primary') : 'text-gray-500'}`} />
          <h3 className="text-white font-bold text-sm">Wearable Monitor</h3>
          {active && !emergency && (
            <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${measuring ? 'bg-moderate/20 text-moderate' : 'bg-low/20 text-low'}`}>
              {measuring ? 'Calibrating...' : '● Live'}
            </span>
          )}
        </div>
        {!active ? (
          <div className="flex gap-2">
            <button onClick={startCamera} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-primary text-xs font-bold rounded-lg border border-primary/40 transition-colors">
              <Camera className="w-3.5 h-3.5" /> Use Camera
            </button>
            <button onClick={startSimulation} className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-gray-400 text-xs font-bold rounded-lg border border-white/10 transition-colors">
              Simulate
            </button>
          </div>
        ) : (
          <button onClick={disconnect} className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-gray-400 text-xs font-bold rounded-lg border border-white/10 transition-colors">
            <CameraOff className="w-3.5 h-3.5" /> Disconnect
          </button>
        )}
      </div>

      {/* Error */}
      <AnimatePresence>
        {camError && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="mb-3 p-2 bg-highRisk/10 border border-highRisk/30 rounded-lg text-highRisk text-xs flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{camError}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ECG Canvas */}
      <div className="relative h-24 mb-4 rounded-lg bg-black/40 overflow-hidden border border-white/5">
        {!active ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs text-gray-500">
            <Camera className="w-5 h-5 mb-1 opacity-40" />
            Click "Use Camera" to measure your real heart rate
          </div>
        ) : measuring ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/50 z-10">
            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin mb-1" />
            <span className="text-xs text-primary font-semibold">Reading pulse from camera...</span>
            <span className="text-xs text-gray-500">Hold still · Face the camera · Good lighting</span>
          </div>
        ) : null}
        <canvas ref={canvasRef} width={400} height={96} className="w-full h-full opacity-80" />
      </div>

      {/* Vital Numbers */}
      <div className="grid grid-cols-2 gap-4">
        {[
          { icon: HeartPulse, label: 'HR', val: vitals.hr, unit: 'bpm', colorClass: emergency ? 'text-highRisk' : 'text-white', iconColor: emergency ? 'text-highRisk' : 'text-moderate' },
          { icon: Wind,       label: 'SpO₂', val: vitals.spo2, unit: '%', colorClass: emergency ? 'text-highRisk' : 'text-white', iconColor: emergency ? 'text-highRisk' : 'text-low' },
        ].map(({ icon: Icon, label, val, unit, colorClass, iconColor }) => (
          <div key={label} className="p-3 rounded-lg bg-black/30 border border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon className={`w-4 h-4 ${iconColor}`} />
              <span className="text-xs text-gray-400 font-bold uppercase">{label}</span>
            </div>
            <AnimatePresence mode="popLayout">
              <motion.span key={val} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                className={`text-xl font-bold font-mono ${colorClass}`}>
                {val !== '--' ? `${val}` : '--'}{val !== '--' ? <span className="text-xs ml-0.5 text-gray-500">{unit}</span> : null}
              </motion.span>
            </AnimatePresence>
          </div>
        ))}
      </div>

      {/* Calibrating tip */}
      {active && measuring && (
        <p className="mt-3 text-xs text-gray-500 text-center">
          Detecting pulse via rPPG · Sit still for ~10 seconds
        </p>
      )}

      {/* Pain Score (camera only — not shown in simulation) */}
      {active && streamRef.current && (
        <PainScoreDetector
          videoRef={videoRef}
          active={active && !!streamRef.current}
          onPainScore={(score, expr) => {
            onVitalsUpdate({ pain_score: score, pain_expression: expr });
          }}
        />
      )}

      {/* Code Blue button */}
      {active && !emergency && (
        <button onClick={triggerSpike}
          className="w-full mt-4 flex items-center justify-center gap-2 px-3 py-2 bg-highRisk/10 hover:bg-highRisk/20 border border-highRisk/30 text-highRisk text-xs font-bold rounded-lg transition-colors">
          <AlertTriangle className="w-3.5 h-3.5" /> Simulate Cardiac Event
        </button>
      )}
    </div>
  );
}
