import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle2,
  Info, RefreshCw, Wrench, RotateCcw, Check, ChevronDown, ChevronUp
} from 'lucide-react';
import { api } from '../api';

const TYPE_CONFIG = {
  danger:  { color: 'text-highRisk', border: 'border-highRisk/30', bg: 'bg-highRisk/10',  Icon: AlertTriangle },
  warning: { color: 'text-moderate', border: 'border-moderate/30', bg: 'bg-moderate/10',  Icon: AlertTriangle },
  ok:      { color: 'text-low',      border: 'border-low/30',      bg: 'bg-low/10',       Icon: CheckCircle2 },
  info:    { color: 'text-primary',  border: 'border-primary/30',  bg: 'bg-primary/10',   Icon: Info },
};

const DIR_ICON = { increase: TrendingUp, decrease: TrendingDown, fix: Wrench };

// Map signal threshold label → config key
const THRESHOLD_KEY_MAP = {
  'SpO₂ Critical':        'SPO2_CRITICAL',
  'Heart Rate Critical':  'HEART_RATE_CRITICAL',
  'Temperature Critical': 'TEMP_CRITICAL',
  'HIGH Severity Score':  'HIGH_SCORE_THRESHOLD',
  'LOW Severity Score':   'MODERATE_SCORE_THRESHOLD',
};

export default function ThresholdPanel() {
  const [insights, setInsights]       = useState(null);
  const [thresholds, setThresholds]   = useState(null);
  const [loading, setLoading]         = useState(true);
  const [refreshing, setRefreshing]   = useState(false);
  const [applying, setApplying]       = useState({});   // { key: true/false }
  const [applied, setApplied]         = useState({});   // { key: true } for tick animation
  const [resetting, setResetting]     = useState(false);
  const [showLive, setShowLive]       = useState(false);

  const load = async () => {
    try {
      const [ins, thr] = await Promise.all([
        api.getLearningInsights(),
        api.getThresholds(),
      ]);
      setInsights(ins);
      setThresholds(thr.thresholds);
    } catch {
      setInsights(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleApply = async (signal) => {
    const key = THRESHOLD_KEY_MAP[signal.threshold];
    if (!key || signal.direction === 'none') return;

    // Parse suggested value (strip units like %, bpm, °C, /100)
    const raw = signal.suggested_value.replace(/[^0-9.]/g, '');
    const value = parseFloat(raw);
    if (isNaN(value)) return;

    setApplying(p => ({ ...p, [key]: true }));
    try {
      const res = await api.applyThreshold(key, value);
      setThresholds(res.thresholds);
      setApplied(p => ({ ...p, [key]: true }));
      setTimeout(() => setApplied(p => ({ ...p, [key]: false })), 2500);
    } catch { /* silent */ }
    finally { setApplying(p => ({ ...p, [key]: false })); }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await api.resetThresholds();
      setThresholds(res.thresholds);
      await load();
    } catch { /* silent */ }
    finally { setResetting(false); }
  };

  if (loading) {
    return (
      <div className="glass-card p-6 flex items-center justify-center h-40">
        <RefreshCw className="w-5 h-5 text-primary animate-spin" />
      </div>
    );
  }

  const signals        = insights?.threshold_signals || [];
  const generalSignals = insights?.learning_signals  || [];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card overflow-hidden">

      {/* ── Header ── */}
      <div className="p-6 border-b border-white/10 flex items-center justify-between bg-white/5">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-primary" />
            Threshold Intelligence
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Feedback-driven · {insights?.total_feedback ?? 0} doctor ratings analysed
          </p>
        </div>
        <div className="flex items-center gap-2">
          {insights?.accuracy_percent && (
            <div className="px-3 py-1.5 rounded-full bg-low/10 border border-low/20 text-low text-xs font-bold">
              {insights.accuracy_percent}% accuracy
            </div>
          )}
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={handleReset} disabled={resetting}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-highRisk hover:border-highRisk/30 transition-all text-xs">
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
            Reset
          </motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={() => { setRefreshing(true); load(); }}
            className="p-2 bg-white/5 border border-white/10 rounded-lg text-gray-400 hover:text-white transition-all">
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </motion.button>
        </div>
      </div>

      <div className="p-6 space-y-6">

        {/* ── Summary stats ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Total Cases',    value: insights?.total_cases ?? '—' },
            { label: 'Feedback Given', value: insights?.total_feedback ?? '—' },
            { label: 'Correct',        value: insights?.correct_predictions ?? '—', color: 'text-low' },
            { label: 'Incorrect',      value: insights?.incorrect_predictions ?? '—', color: 'text-highRisk' },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white/5 border border-white/10 rounded-xl p-3 text-center">
              <p className="text-xs text-gray-500 mb-1">{label}</p>
              <p className={`text-xl font-bold ${color || 'text-white'}`}>{value}</p>
            </div>
          ))}
        </div>

        {/* ── Live thresholds collapsible ── */}
        {thresholds && (
          <div className="border border-white/10 rounded-xl overflow-hidden">
            <button
              onClick={() => setShowLive(p => !p)}
              className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/8 transition-colors text-sm text-gray-300 font-medium"
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-low animate-pulse" />
                Live Active Thresholds
              </span>
              {showLive ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <AnimatePresence>
              {showLive && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-4">
                    {Object.entries(thresholds)
                      .filter(([k]) => !k.startsWith('_'))
                      .map(([key, val]) => (
                        <div key={key} className="bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                          <p className="text-xs text-gray-500 mb-0.5">{key.replace(/_/g, ' ')}</p>
                          <p className="text-white font-mono font-bold">{val}</p>
                        </div>
                      ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ── Threshold signals ── */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
            Adjustment Signals
          </p>
          <div className="space-y-3">
            {signals.map((s, i) => {
              const cfg    = TYPE_CONFIG[s.type] || TYPE_CONFIG.info;
              const DirIcon = DIR_ICON[s.direction];
              const key    = THRESHOLD_KEY_MAP[s.threshold];
              const canApply = key && s.direction !== 'none' && s.direction !== 'fix';
              const isApplying = applying[key];
              const wasApplied = applied[key];

              return (
                <motion.div key={i}
                  initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.06 }}
                  className={`p-4 rounded-xl border ${cfg.border} ${cfg.bg}`}
                >
                  <div className="flex items-start gap-3">
                    <cfg.Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.color}`} />
                    <div className="flex-1 min-w-0">
                      {/* Top row */}
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className={`text-xs font-bold ${cfg.color}`}>{s.threshold}</span>
                        {s.direction !== 'none' && (
                          <span className="flex items-center gap-1 text-xs text-gray-400 bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
                            <span className="font-mono">{s.current_value}</span>
                            <span className="text-gray-600 mx-0.5">→</span>
                            <span className="font-mono text-white">{s.suggested_value}</span>
                            {DirIcon && <DirIcon className={`w-3 h-3 ${cfg.color}`} />}
                          </span>
                        )}
                        {/* Confidence */}
                        {s.confidence > 0 && (
                          <span className="ml-auto flex items-center gap-1.5 text-xs text-gray-500">
                            <span className="w-14 h-1.5 bg-white/10 rounded-full overflow-hidden inline-block">
                              <motion.span
                                className={`h-full block rounded-full ${
                                  s.type === 'danger' ? 'bg-highRisk' :
                                  s.type === 'warning' ? 'bg-moderate' : 'bg-low'}`}
                                initial={{ width: 0 }}
                                animate={{ width: `${s.confidence}%` }}
                                transition={{ duration: 0.8, delay: i * 0.06 + 0.2 }}
                              />
                            </span>
                            <span className="font-mono">{s.confidence}%</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-300 leading-relaxed mb-2">{s.message}</p>

                      {/* Apply button */}
                      {canApply && (
                        <motion.button
                          whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                          onClick={() => handleApply(s)}
                          disabled={isApplying || wasApplied}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border
                            ${wasApplied
                              ? 'bg-low/20 border-low/30 text-low'
                              : 'bg-white/5 border-white/15 text-gray-300 hover:bg-primary/20 hover:border-primary/40 hover:text-primary'
                            }`}
                        >
                          {isApplying
                            ? <RefreshCw className="w-3 h-3 animate-spin" />
                            : wasApplied
                            ? <Check className="w-3 h-3" />
                            : <Wrench className="w-3 h-3" />
                          }
                          {wasApplied ? 'Applied' : isApplying ? 'Applying...' : `Apply ${s.suggested_value}`}
                        </motion.button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* ── General signals ── */}
        <div>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">System Signals</p>
          <div className="space-y-2">
            {generalSignals.map((s, i) => {
              const cfg = TYPE_CONFIG[s.type] || TYPE_CONFIG.info;
              return (
                <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${cfg.border} ${cfg.bg}`}>
                  <cfg.Icon className={`w-4 h-4 shrink-0 ${cfg.color}`} />
                  <p className="text-xs text-gray-300">{s.message}</p>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* ── Top conditions ── */}
        {insights?.top_conditions?.length > 0 && (
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Most Common Conditions</p>
            <div className="space-y-2">
              {insights.top_conditions.map((c, i) => {
                const max = insights.top_conditions[0].count;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-gray-400 w-44 truncate">{c.condition}</span>
                    <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <motion.div className="h-full bg-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${(c.count / max) * 100}%` }}
                        transition={{ duration: 0.7, delay: i * 0.08 }} />
                    </div>
                    <span className="text-xs text-gray-500 font-mono w-6 text-right">{c.count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>
    </motion.div>
  );
}
