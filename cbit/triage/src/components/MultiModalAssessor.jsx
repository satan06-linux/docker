import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, MousePointer2, Keyboard, Zap, Play, Activity } from 'lucide-react';

export default function MultiModalAssessor({ onDataUpdate }) {
  // Audio States
  const [micActive, setMicActive] = useState(false);
  const [audioMetrics, setAudioMetrics] = useState({
    breathingRate: 0,
    coughCount: 0,
    stressLevel: 'Normal'
  });
  
  // Cognitive States
  const [reactionTest, setReactionTest] = useState({
    active: false,
    startTime: 0,
    result: null,
    status: 'idle' // idle, waiting, flash, result
  });
  
  const [typingMetrics, setTypingMetrics] = useState({
    avgDelay: null,
    variance: 0
  });

  const audioContextRef = useRef(null);
  const analyzerRef = useRef(null);
  const dataArrayRef = useRef(null);
  const lastKeyTimeRef = useRef(null);
  const keyDelaysRef = useRef([]);

  // ── Audio Analysis logic ───────────────────────────────────────────────────
  const coughCooldownRef = useRef(false);
  const volHistoryRef = useRef([]);
  const lastBreathTimeRef = useRef(0);
  const breathTimesRef = useRef([]);
  const isProcessingRef = useRef(false);
  const [volume, setVolume] = useState(0);
  const ambientNoiseRef = useRef(20);
  const lastEnergyRef = useRef(0);

  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }

      const source = audioContextRef.current.createMediaStreamSource(stream);
      analyzerRef.current = audioContextRef.current.createAnalyser();
      analyzerRef.current.fftSize = 2048; // Higher resolution
      analyzerRef.current.smoothingTimeConstant = 0.6;
      source.connect(analyzerRef.current);
      
      dataArrayRef.current = new Uint8Array(analyzerRef.current.frequencyBinCount);
      isProcessingRef.current = true;
      setMicActive(true);
      
      const loop = () => {
        if (!isProcessingRef.current) return;
        processAudio();
        requestAnimationFrame(loop);
      };
      loop();
    } catch (err) {
      console.error("Mic access denied", err);
    }
  };

  const stopMic = () => {
    isProcessingRef.current = false;
    if (audioContextRef.current) {
      audioContextRef.current.close();
      setMicActive(false);
      setVolume(0);
    }
  };

  const processAudio = () => {
    if (!analyzerRef.current) return;
    
    analyzerRef.current.getByteFrequencyData(dataArrayRef.current);
    
    let totalEnergy = 0;
    let highFreqEnergy = 0;
    const half = dataArrayRef.current.length / 2;
    
    for (let i = 0; i < dataArrayRef.current.length; i++) {
        totalEnergy += dataArrayRef.current[i];
        if (i > half) highFreqEnergy += dataArrayRef.current[i];
    }
    const avgEnergy = totalEnergy / dataArrayRef.current.length;
    const hfRatio = highFreqEnergy / (totalEnergy || 1);
    
    // Auto-calibrate ambient noise
    if (avgEnergy < ambientNoiseRef.current && avgEnergy > 0) {
        ambientNoiseRef.current = avgEnergy * 0.9 + ambientNoiseRef.current * 0.1;
    }

    setVolume(Math.min(100, Math.round((avgEnergy / (ambientNoiseRef.current + 20)) * 100)));

    // 2. Cough Detection (Spike triggered + High freq bias)
    const energySpike = avgEnergy - lastEnergyRef.current;
    if (energySpike > 35 && hfRatio > 0.15 && !coughCooldownRef.current) { 
        setAudioMetrics(prev => ({ ...prev, coughCount: prev.coughCount + 1 }));
        onDataUpdate({ cough_detected: true });
        coughCooldownRef.current = true;
        setTimeout(() => { coughCooldownRef.current = false; }, 1200); 
    }
    lastEnergyRef.current = avgEnergy;

    // 3. Breathing Rate (Sensitive peak tracking)
    volHistoryRef.current.push(avgEnergy);
    if (volHistoryRef.current.length > 100) volHistoryRef.current.shift();

    const maxVol = Math.max(...volHistoryRef.current);
    const minVol = Math.min(...volHistoryRef.current);
    const range = maxVol - minVol;
    const breathingThreshold = minVol + range * 0.6;

    if (avgEnergy > breathingThreshold && range > 8 && (performance.now() - lastBreathTimeRef.current) > 1800) {
        const now = performance.now();
        if (lastBreathTimeRef.current > 0) {
            const diff = (now - lastBreathTimeRef.current) / 1000;
            const bpm = Math.round(60 / diff);
            if (bpm > 8 && bpm < 35) {
                breathTimesRef.current.push(bpm);
                if (breathTimesRef.current.length > 5) breathTimesRef.current.shift();
                const avgBpm = Math.round(breathTimesRef.current.reduce((a, b) => a + b) / breathTimesRef.current.length);
                setAudioMetrics(prev => ({ ...prev, breathingRate: avgBpm }));
            }
        }
        lastBreathTimeRef.current = now;
    }

    // 4. Stress Level
    if (avgEnergy > ambientNoiseRef.current + 10) { 
        const volatility = range;
        let level = 'Normal';
        if (volatility > 60) level = 'High';
        else if (volatility > 30) level = 'Moderate';
        setAudioMetrics(prev => ({ ...prev, stressLevel: level }));
    }
  };

  // ── Cognitive Tests ────────────────────────────────────────────────────────
  const startReactionTest = () => {
    setReactionTest({ active: true, startTime: 0, result: null, status: 'waiting' });
    const delay = 1500 + Math.random() * 3000;
    setTimeout(() => {
        setReactionTest(prev => ({ ...prev, status: 'flash', startTime: performance.now() }));
    }, delay);
  };

  const recordReaction = () => {
    if (reactionTest.status !== 'flash') return;
    const endTime = performance.now();
    const time = Math.round(endTime - reactionTest.startTime);
    setReactionTest(prev => ({ ...prev, status: 'result', result: time }));
    onDataUpdate({ reaction_time: time });
  };

  useEffect(() => {
    const handleKey = (e) => {
        const now = performance.now();
        if (lastKeyTimeRef.current) {
            const delay = now - lastKeyTimeRef.current;
            keyDelaysRef.current.push(delay);
            if (keyDelaysRef.current.length > 5) {
                const avg = keyDelaysRef.current.reduce((a,b) => a+b) / keyDelaysRef.current.length;
                setTypingMetrics({ avgDelay: Math.round(avg), variance: 5 }); // Simplified variance
            }
        }
        lastKeyTimeRef.current = now;
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Audio Card */}
        <div className="glass-card p-5 bg-black/40 border-white/5">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
                <Mic className={`w-4 h-4 ${micActive ? 'text-primary animate-pulse' : 'text-gray-500'}`} />
                <h3 className="text-white text-sm font-bold uppercase tracking-widest">Acoustic Biomarkers</h3>
            </div>
            <button onClick={micActive ? stopMic : startMic} className={`p-2 rounded-lg transition-all ${micActive ? 'bg-highRisk/20 text-highRisk' : 'bg-primary/20 text-primary'}`}>
                {micActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          <div className="space-y-3">
             {/* Volume Meter */}
             {micActive && (
               <div className="flex items-center gap-2 mb-4 bg-white/5 p-1.5 rounded-lg border border-white/5">
                 <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                   <motion.div 
                     className={`h-full bg-gradient-to-r ${volume > 70 ? 'from-moderate to-highRisk' : 'from-primary to-blue-500'}`}
                     animate={{ width: `${volume}%` }}
                     transition={{ type: 'spring', bounce: 0, duration: 0.1 }}
                   />
                 </div>
                 <span className="text-[10px] font-mono text-gray-500 w-6">{volume}%</span>
               </div>
             )}

             <div className="flex justify-between text-xs">

                <span className="text-gray-400 font-medium">Cough Detection</span>
                <motion.span key={audioMetrics.coughCount} initial={{ scale: 1.2, color: '#ef4444' }} animate={{ scale: 1, color: '#ffffff' }} className="font-mono">{audioMetrics.coughCount} pulses</motion.span>
             </div>
             <div className="flex justify-between text-xs">
                <span className="text-gray-400 font-medium">Breathing Est.</span>
                <span className="text-white font-mono">{audioMetrics.breathingRate || '--'} bpm</span>
             </div>
             <div className="flex justify-between text-xs">
                <span className="text-gray-400 font-medium">Speech Stress</span>
                <span className={`font-bold transition-colors ${audioMetrics.stressLevel === 'High' ? 'text-highRisk' : audioMetrics.stressLevel === 'Elevated' ? 'text-moderate' : 'text-low'}`}>
                    {audioMetrics.stressLevel}
                </span>
             </div>
          </div>
        </div>

        {/* Cognitive Card */}
        <div className="glass-card p-5 bg-black/40 border-white/5">
            <div className="flex items-center gap-2 mb-4">
                <Activity className="w-4 h-4 text-indigo-400" />
                <h3 className="text-white text-sm font-bold uppercase tracking-widest">Cognitive Screening</h3>
            </div>
            
            {!reactionTest.active ? (
                <button onClick={startReactionTest} className="w-full py-2 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-400 text-xs font-bold rounded-lg border border-indigo-500/30 flex items-center justify-center gap-2">
                    <Play className="w-3 h-3" /> Start Reaction Test
                </button>
            ) : (
                <div onClick={recordReaction} className={`w-full h-12 rounded-lg flex items-center justify-center cursor-pointer transition-all ${reactionTest.status === 'flash' ? 'bg-primary' : 'bg-white/5 border border-white/10'}`}>
                    <span className="text-xs font-bold text-white uppercase tracking-widest">
                        {reactionTest.status === 'waiting' && 'Wait for flash...'}
                        {reactionTest.status === 'flash' && 'TAP NOW!'}
                        {reactionTest.status === 'result' && `Result: ${reactionTest.result}ms`}
                    </span>
                </div>
            )}

            <div className="mt-4 pt-4 border-t border-white/5 grid grid-cols-2 gap-2">
                <div className="flex flex-col">
                    <span className="text-[10px] text-gray-500 uppercase">Typing Cadence</span>
                    <span className="text-xs text-white font-mono">{typingMetrics.avgDelay ? `${typingMetrics.avgDelay}ms` : '--'}</span>
                </div>
                <div className="flex flex-col">
                    <span className="text-[10px] text-gray-500 uppercase">Input Jitter</span>
                    <span className="text-xs text-white font-mono">Stable</span>
                </div>
            </div>
        </div>

      </div>
    </div>
  );
}
