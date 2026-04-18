import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FileUp, AlertCircle, Info, ThermometerSun, HeartPulse, Wind, Zap, User } from 'lucide-react';
import VoiceButton from '../components/VoiceButton';
import LiveAgentStepper from '../components/LiveAgentStepper';
import LiveVitalsMonitor from '../components/LiveVitalsMonitor';
import VisionScanner from '../components/VisionScanner';
import MultiModalAssessor from '../components/MultiModalAssessor';
import FitbitSync from '../components/FitbitSync';
import SymptomVerifier from '../components/SymptomVerifier';
import FaceScanAnalyzer from '../components/FaceScanAnalyzer';
import Card3D from '../components/Card3D';
import { api } from '../api';
import { getUser } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage.jsx';

// ── Temperature helpers ───────────────────────────────────────────────────────
function normalizeTempToCelsius(val) {
  const n = parseFloat(val);
  if (isNaN(n)) return null;
  if (n >= 86) return parseFloat(((n - 32) * 5 / 9).toFixed(1));
  return n;
}

function getTempHint(val) {
  const n = parseFloat(val);
  if (isNaN(n) || val === '') return null;
  if (n >= 86) return { type: 'convert', msg: `Looks like °F — will use ${((n-32)*5/9).toFixed(1)}°C` };
  if (n < 34)  return { type: 'warn',    msg: 'Too low — double check' };
  if (n > 42)  return { type: 'warn',    msg: 'Extremely high — verify' };
  if (n >= 39.5) return { type: 'danger', msg: 'High fever — critical' };
  if (n >= 38.5) return { type: 'warn',   msg: 'Moderate fever' };
  if (n >= 37.5) return { type: 'info',   msg: 'Low-grade fever' };
  return { type: 'ok', msg: 'Normal (36–37.4°C)' };
}

function getVitalHint(name, val) {
  const n = parseFloat(val);
  if (isNaN(n) || val === '') return null;
  if (name === 'spo2') {
    if (n < 90)  return { type: 'danger', msg: 'Critical — emergency' };
    if (n < 94)  return { type: 'warn',   msg: 'Low — needs attention' };
    if (n > 100) return { type: 'warn',   msg: 'Max is 100%' };
    return { type: 'ok', msg: 'Normal (95–100%)' };
  }
  if (name === 'heart_rate') {
    if (n < 40)  return { type: 'danger', msg: 'Critically low' };
    if (n > 120) return { type: 'danger', msg: 'Critically high' };
    if (n > 100) return { type: 'warn',   msg: 'Elevated' };
    if (n < 60)  return { type: 'info',   msg: 'Low (normal for athletes)' };
    return { type: 'ok', msg: 'Normal (60–100 bpm)' };
  }
  if (name === 'age') {
    if (n < 1 || n > 120) return { type: 'warn', msg: 'Check this value' };
    if (n > 65) return { type: 'info', msg: 'Senior — higher risk' };
    if (n < 5)  return { type: 'info', msg: 'Infant — pediatric care' };
  }
  return null;
}

const hintColors = { ok: 'text-low', info: 'text-primary', convert: 'text-moderate', warn: 'text-moderate', danger: 'text-highRisk' };

function Hint({ hint }) {
  if (!hint) return null;
  return (
    <AnimatePresence>
      <motion.p key={hint.msg} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
        className={`text-xs mt-1.5 font-medium flex items-center gap-1 ${hintColors[hint.type]}`}>
        {hint.type === 'danger' && '⚠ '}{hint.type === 'convert' && '⇄ '}{hint.msg}
      </motion.p>
    </AnimatePresence>
  );
}

// ── Vital card wrapper ────────────────────────────────────────────────────────
function VitalInput({ label, name, icon: Icon, placeholder, step = '1', value, onChange, hint }) {
  const borderColor = hint?.type === 'danger' ? 'border-highRisk/50 focus:border-highRisk' :
                      hint?.type === 'warn'   ? 'border-moderate/40 focus:border-moderate' :
                      hint?.type === 'ok'     ? 'border-low/30 focus:border-low' :
                                                'border-white/10 focus:border-primary';
  return (
    <div className="space-y-1">
      <label className="flex items-center gap-1.5 text-xs font-bold text-gray-400 uppercase tracking-wider">
        <Icon className="w-3.5 h-3.5" /> {label}
      </label>
      <input type="number" name={name} value={value} step={step} onChange={onChange}
        className={`w-full bg-black/50 border ${borderColor} rounded-xl px-3 py-3 text-white text-sm placeholder-gray-600 focus:outline-none focus:shadow-[0_0_12px_rgba(14,165,233,0.2)] transition-all`}
        placeholder={placeholder} required />
      <Hint hint={hint} />
    </div>
  );
}

export default function IntakePage() {
  const navigate = useNavigate();
  const user = getUser();
  const { t, lang } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [agentStep, setAgentStep] = useState(0);
  const [error, setError] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [vitals, setVitals] = useState({ age: '', temperature: '', spo2: '', heart_rate: '', data_source: 'manual' });
  const [isSlowNetwork, setIsSlowNetwork] = useState(false);
  const [multiModalData, setMultiModalData] = useState({});
  const [showVerifier, setShowVerifier] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState(null); // stores { finalTemp, lat, lon }

  // Demo presets — guaranteed to work even if backend is slow
  const DEMO_PRESETS = {
    high: {
      symptoms: 'Chest pain radiating to left arm, shortness of breath, sweating, dizziness',
      vitals: { age: '68', temperature: '38.8', spo2: '89', heart_rate: '128', data_source: 'manual' },
    },
    moderate: {
      symptoms: 'Fever, vomiting, abdominal pain since yesterday, mild dizziness',
      vitals: { age: '45', temperature: '39.1', spo2: '96', heart_rate: '105', data_source: 'manual' },
    },
    low: {
      symptoms: 'Mild headache, feeling tired, slight sore throat',
      vitals: { age: '28', temperature: '37.1', spo2: '98', heart_rate: '72', data_source: 'manual' },
    },
  };

  const loadPreset = (type) => {
    const p = DEMO_PRESETS[type];
    setSymptoms(p.symptoms);
    setVitals(p.vitals);
    setError('');
  };

  useEffect(() => {
    // Basic network detection
    if (navigator.connection) {
       const { effectiveType } = navigator.connection;
       if (effectiveType.includes('2g')) {
           setIsSlowNetwork(true);
       }
    }
  }, []);

  const set = (k) => (e) => setVitals(v => ({ ...v, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');
    const finalTemp = normalizeTempToCelsius(vitals.temperature);
    if (finalTemp === null || finalTemp < 30 || finalTemp > 45) {
      setError(`Temperature ${vitals.temperature} doesn't look right. Normal is 36–37.5°C (96.8–99.5°F).`);
      return;
    }

    // Get location first, then show verifier
    let lat = null, lon = null;
    try {
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 3000 })
      );
      lat = pos.coords.latitude;
      lon = pos.coords.longitude;
    } catch { /* location denied */ }

    // Store pending data and show verifier
    setPendingSubmit({ finalTemp, lat, lon });
    setShowVerifier(true);
  };

  const runTriage = async (verificationAnswers = []) => {
    if (!pendingSubmit) return;
    const { finalTemp, lat, lon } = pendingSubmit;
    setShowVerifier(false);
    setLoading(true);
    setAgentStep(0);
    const stepInterval = setInterval(() => setAgentStep(s => Math.min(s + 1, 3)), 900);
    try {
      const result = await api.triage({
        symptoms,
        age:          Number(vitals.age),
        temperature:  finalTemp,
        spo2:         Number(vitals.spo2),
        heart_rate:   Number(vitals.heart_rate),
        ...(lat && lon ? { lat, lon } : {}),
        ...(verificationAnswers.length > 0 ? { verification_answers: verificationAnswers } : {}),
        language: lang,
      });
      clearInterval(stepInterval);
      navigate('/dashboard', { state: { triageResult: result } });
    } catch (err) {
      clearInterval(stepInterval);
      setError(err.message || 'Triage failed. Is the backend running?');
      setLoading(false);
    }
  };

  const handleEmergencyTrigger = () => {
    setLoading(true);
    setAgentStep(0);
    const stepInterval = setInterval(() => setAgentStep(s => Math.min(s + 1, 3)), 900);
    api.triage({
      symptoms: (symptoms ? symptoms + '\n' : '') + '[URGENT] SYSTEM AUTO-TRIGGER: CRITICAL CARDIAC EVENT. Patient vitals crashing. Immediate intervention required.',
      age: Number(vitals.age || 45),
      temperature: normalizeTempToCelsius(vitals.temperature || 37),
      spo2: 88,
      heart_rate: 155,
    }).then(result => {
      clearInterval(stepInterval);
      navigate('/dashboard', { state: { triageResult: result } });
    }).catch(err => {
      clearInterval(stepInterval);
      setError('Emergency override failed.');
      setLoading(false);
    });
  };

  if (loading) return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}><LiveAgentStepper currentStep={agentStep} /></motion.div>;

  const tempHint = getTempHint(vitals.temperature);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.4 }}
      className="flex justify-center items-start min-h-[80vh] w-full py-6 relative">

      {/* Symptom Verifier Modal */}
      <AnimatePresence>
        {showVerifier && (
          <SymptomVerifier
            symptoms={symptoms}
            vitals={vitals}
            age={vitals.age}
            onComplete={(answers) => runTriage(answers)}
            onSkip={() => runTriage([])}
          />
        )}
      </AnimatePresence>

      {/* Background glow - Disabled on slow network */}
      {!isSlowNetwork && (
        <motion.div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-primary/8 rounded-full blur-[100px] pointer-events-none"
          animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 6, repeat: Infinity }} />
      )}

      <div className="w-full max-w-2xl z-10">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="mb-8">
          {user && (
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
                <User className="w-3.5 h-3.5 text-primary" />
              </div>
              <span className="text-sm text-gray-400">Welcome, <span className="text-white font-semibold">{user.full_name || user.username}</span></span>
            </div>
          )}
          <h1 className="text-4xl font-black text-white mb-2">{t('patientIntake')}</h1>
          <p className="text-gray-400">{t('symptomsPlaceholder').replace('...', '')}</p>
        </motion.div>

        {/* Info banner */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
          className="flex items-start gap-3 mb-6 p-4 bg-primary/5 border border-primary/15 rounded-2xl text-xs text-gray-400">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <span>
            Normal temp: <span className="text-white">36–37.4°C</span> or <span className="text-white">96.8–99.4°F</span> (auto-converted) ·
            SpO₂: <span className="text-white">95–100%</span> ·
            HR: <span className="text-white">60–100 bpm</span>
          </span>
        </motion.div>

        {error && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-3 mb-6 p-4 bg-highRisk/10 border border-highRisk/25 rounded-2xl text-highRisk text-sm">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" /> {error}
            </div>
            {error.includes('backend') || error.includes('failed') || error.includes('fetch') ? (
              <div className="flex items-center gap-2 pt-1 border-t border-highRisk/20">
                <span className="text-xs text-gray-400">Backend offline? Try a demo:</span>
                {['high','moderate','low'].map(t => (
                  <button key={t} onClick={() => loadPreset(t)}
                    className={`text-xs px-2 py-1 rounded-lg border font-semibold transition-all
                      ${t==='high' ? 'border-highRisk/40 text-highRisk hover:bg-highRisk/20' :
                        t==='moderate' ? 'border-moderate/40 text-moderate hover:bg-moderate/20' :
                        'border-low/40 text-low hover:bg-low/20'}`}>
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            ) : null}
          </motion.div>
        )}

        {/* Demo preset buttons */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}
          className="flex items-center gap-2 mb-4 flex-wrap">
          <span className="text-xs text-gray-600 font-medium">Quick demo:</span>
          {[
            { type: 'high',     label: '🔴 HIGH',     cls: 'border-highRisk/30 text-highRisk hover:bg-highRisk/10' },
            { type: 'moderate', label: '🟡 MODERATE', cls: 'border-moderate/30 text-moderate hover:bg-moderate/10' },
            { type: 'low',      label: '🟢 LOW',      cls: 'border-low/30 text-low hover:bg-low/10' },
          ].map(({ type, label, cls }) => (
            <motion.button key={type} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
              type="button" onClick={() => loadPreset(type)}
              className={`text-xs px-3 py-1.5 rounded-lg border font-semibold transition-all ${cls}`}>
              {label}
            </motion.button>
          ))}
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="relative">
          <Card3D intensity={6} glowColor="rgba(14,165,233,0.2)" className="p-8 space-y-7 holo"
            style={{ background: 'rgba(255,255,255,0.04)' }}>

          {/* Symptoms */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-gray-400 uppercase tracking-wider">
              <Zap className="w-3.5 h-3.5" /> {t('symptoms')}
            </label>
            <div className="relative">
              <textarea value={symptoms} onChange={e => setSymptoms(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl p-4 pr-16 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-primary focus:shadow-[0_0_20px_rgba(14,165,233,0.2)] transition-all resize-none h-28"
                placeholder={t('symptomsPlaceholder')}
                required />
              <div className="absolute bottom-3 right-3">
                <VoiceButton onTranscript={t => setSymptoms(p => p ? p + ' ' + t : t)} />
              </div>
            </div>
          </div>

          {/* Vitals grid */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{t('vitalSigns')}</p>
              <FitbitSync
                onData={(data) => setVitals(v => ({ ...v, ...data, data_source: 'fitbit' }))}
              />
            </div>
            
            <div className="mb-6">
              <LiveVitalsMonitor 
                onVitalsUpdate={(data) => setVitals(v => ({ ...v, ...data }))} 
                onEmergencyTrigger={handleEmergencyTrigger} 
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <VitalInput label={t('age')} name="age" icon={User} placeholder="Years" value={vitals.age} onChange={set('age')} hint={getVitalHint('age', vitals.age)} />
              <VitalInput label={t('temperature')} name="temperature" icon={ThermometerSun} placeholder="°C or °F" step="0.1" value={vitals.temperature} onChange={set('temperature')} hint={tempHint} />
              <VitalInput label={t('spo2')} name="spo2" icon={Wind} placeholder="% (e.g. 98)" value={vitals.spo2} onChange={set('spo2')} hint={getVitalHint('spo2', vitals.spo2)} />
              <VitalInput label={t('heartRate')} name="heart_rate" icon={HeartPulse} placeholder="bpm (e.g. 75)" value={vitals.heart_rate} onChange={set('heart_rate')} hint={getVitalHint('heart_rate', vitals.heart_rate)} />
            </div>
          </div>

          {/* Multi-modal Assessor (Audio & Cognitive) */}
          <MultiModalAssessor 
            onDataUpdate={(data) => {
                setMultiModalData(prev => ({ ...prev, ...data }));
                if (data.cough_detected) {
                    setSymptoms(prev => prev.includes('persistent cough') ? prev : prev + (prev ? '\n' : '') + '[Biomarker] Persistent cough detected via acoustic analysis.');
                }
            }} 
          />

          {/* Vision Scanner */}
          <VisionScanner onScanComplete={(text) => setSymptoms(v => v ? v + '\n\n[Vision OCR Extracted]: ' + text : '[Vision OCR Extracted]: ' + text)} />

          {/* Face Scan */}
          <FaceScanAnalyzer
            onSignals={(signals, flags) => {
              if (signals.length > 0) {
                const note = `[Face Scan]: ${signals.join(', ')}. ${flags.join(' ')}`;
                setSymptoms(prev => prev ? prev + '\n' + note : note);
              }
            }}
          />

          {/* Submit */}
          <motion.button whileHover={{ scale: 1.02, boxShadow: '0 0 40px rgba(14,165,233,0.6)' }} whileTap={{ scale: 0.98 }}
            type="button" onClick={handleSubmit}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-base shadow-[0_0_25px_rgba(14,165,233,0.4)] transition-all flex items-center justify-center gap-2">
            <Zap className="w-5 h-5" /> {t('analyzeBtn')}
          </motion.button>
        </Card3D>
        </motion.div>
      </div>
    </motion.div>
  );
}
