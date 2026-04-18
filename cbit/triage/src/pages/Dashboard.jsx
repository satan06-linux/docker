import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FileDown, ArrowLeft, Clock, Building2, AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';
import RiskCard from '../components/RiskCard';
import SeverityGauge from '../components/SeverityGauge';
import ExplainCard from '../components/ExplainCard';
import SuggestionCard from '../components/SuggestionCard';
import EmergencyPanel from '../components/EmergencyPanel';
import MapCard from '../components/MapCard';
import AgentDebate from '../components/AgentDebate';
import SMSAlert from '../components/SMSAlert';
import TTSPlayer from '../components/TTSPlayer';
import Card3D from '../components/Card3D';
import { api } from '../api';
import { mockData } from '../data/mockData';
import { useLanguage } from '../hooks/useLanguage.jsx';

const card = {
  initial: { opacity: 0, y: 30, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 110, damping: 16 } },
};

export default function Dashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const result = location.state?.triageResult;

  const data = result ? {
    severity:      result.severity,
    confidence:    result.confidence,
    score:         result.score,
    reasons:       [result.triage_reason, ...(result.risk_flags || [])].filter(Boolean),
    suggestions:   [...(result.steps || []), ...(result.medications || []), ...(result.home_care || [])],
    tests:         result.tests || [],
    follow_up:     result.follow_up || '',
    emergency:     result.emergency_flag,
    caseId:        result.case_id,
    department:    result.department,
    urgency:       result.urgency,
    care_level:    result.care_level || '',
    estimated_wait: result.estimated_wait || '',
    routing_reason: result.routing_reason || '',
    conditions:    result.possible_conditions || [],
    agentTrace:    result.agent_trace || [],
    latency:       result.total_latency_ms,
    repeatVisit:   result.repeat_visit,
    repeatWarning: result.repeat_warning,
    verification:  result.verification || null,
    scheduling:    result.scheduling || null,
  } : {
    ...mockData.dashboard,
    reasons:       mockData.dashboard.reasons,
    suggestions:   mockData.dashboard.suggestions,
    tests:         ['CBC with differential', 'Troponin I levels', 'Chest X-ray'],
    follow_up:     'Return immediately if symptoms worsen',
    caseId:        'DEMO',
    department:    'Emergency Room',
    urgency:       'Immediate',
    care_level:    'Emergency',
    estimated_wait: '0-5 mins',
    routing_reason: 'High severity cardiac presentation',
    conditions:    ['Acute Coronary Syndrome', 'Pulmonary Embolism'],
    agentTrace:    [],
    latency:       null,
    repeatVisit:   false,
    repeatWarning: null,
  };

  const urgencyColor = data.urgency === 'Immediate' ? 'text-highRisk bg-highRisk/15 border-highRisk/30' :
                       data.urgency === 'Within 1 hour' ? 'text-moderate bg-moderate/15 border-moderate/30' :
                       'text-low bg-low/15 border-low/30';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="flex flex-col gap-6 w-full py-4 pb-16">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/intake')}
              className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-white transition-colors px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
              <ArrowLeft className="w-3.5 h-3.5" /> {t('newPatient')}
            </motion.button>
            <span className="text-xs text-gray-600 font-mono">#{data.caseId}</span>
            {data.latency && <span className="text-xs text-gray-600 font-mono">{data.latency}ms</span>}
          </div>
          <h1 className="text-3xl font-black text-white">{t('triageReport')}</h1>
          <p className="text-gray-500 text-sm mt-1">AI analysis complete · {new Date().toLocaleTimeString()}</p>
        </div>
        {data.caseId !== 'DEMO' && (
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
            onClick={() => api.downloadReport(data.caseId).catch(e => alert(e.message))}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary/10 border border-primary/30 rounded-xl text-primary hover:bg-primary/20 transition-all text-sm font-semibold">
            <FileDown className="w-4 h-4" /> {t('downloadPdf')}
          </motion.button>
        )}
      </div>

      {/* ── Emergency ── */}
      <motion.div variants={card} initial="initial" animate="animate">
        <EmergencyPanel isActive={data.emergency} />
      </motion.div>

      {/* ── Repeat visit warning ── */}
      {data.repeatVisit && (
        <motion.div variants={card} initial="initial" animate="animate"
          className="glass-card px-6 py-4 border border-moderate/30 flex items-center gap-4">
          <AlertTriangle className="w-5 h-5 text-moderate shrink-0" />
          <div>
            <p className="text-moderate font-bold text-sm">Repeat Visit Detected</p>
            <p className="text-gray-400 text-xs mt-0.5">{data.repeatWarning}</p>
          </div>
        </motion.div>
      )}

      {/* ── Verification result ── */}
      {data.verification && (
        <motion.div variants={card} initial="initial" animate="animate"
          className={`glass-card px-6 py-4 flex items-center gap-4 border ${
            data.verification.credibility_score >= 0.75 ? 'border-low/30' :
            data.verification.credibility_score >= 0.5  ? 'border-moderate/30' :
            'border-highRisk/30'
          }`}>
          <CheckCircle2 className={`w-5 h-5 shrink-0 ${
            data.verification.credibility_score >= 0.75 ? 'text-low' :
            data.verification.credibility_score >= 0.5  ? 'text-moderate' : 'text-highRisk'
          }`} />
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <p className="text-white font-bold text-sm">Symptom Verification</p>
              <span className={`text-xs px-2 py-0.5 rounded-full font-bold border ${
                data.verification.credibility_score >= 0.75 ? 'bg-low/20 text-low border-low/30' :
                data.verification.credibility_score >= 0.5  ? 'bg-moderate/20 text-moderate border-moderate/30' :
                'bg-highRisk/20 text-highRisk border-highRisk/30'
              }`}>
                {Math.round(data.verification.credibility_score * 100)}% consistent
              </span>
              {data.verification.severity_adjustment !== 'none' && (
                <span className="text-xs text-moderate font-semibold">
                  · Severity {data.verification.severity_adjustment}d based on answers
                </span>
              )}
            </div>
            <p className="text-gray-400 text-xs mt-0.5">{data.verification.summary}</p>
          </div>
        </motion.div>
      )}

      {/* ── Auto Scheduling Result ── */}
      {data.scheduling && !data.scheduling.error && (
        <motion.div variants={card} initial="initial" animate="animate"
          className="glass-card px-6 py-4 border border-primary/30 flex items-center gap-4">
          <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-white font-bold text-sm">Doctor Auto-Assigned</p>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 font-bold">
                {data.scheduling.doctor_name}
              </span>
              <span className="text-xs text-gray-500">{data.scheduling.doctor_specialty}</span>
              <span className="text-xs text-gray-500">·</span>
              <span className="text-xs text-gray-400">{data.scheduling.scheduled_date}</span>
            </div>
            <p className="text-gray-400 text-xs mt-0.5">{data.scheduling.assignment_reason}</p>
          </div>
        </motion.div>
      )}

      {/* ── Routing banner ── */}
      <motion.div variants={card} initial="initial" animate="animate"
        className="glass-card px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-4 items-center">
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1"><Building2 className="w-3 h-3" /> {t('department')}</p>
          <p className="text-white font-bold">{data.department}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1"><Clock className="w-3 h-3" /> {t('urgency')}</p>
          <span className={`inline-flex px-3 py-1 rounded-full text-xs font-bold border ${urgencyColor}`}>{data.urgency}</span>
        </div>
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">{t('waitTime')}</p>
          <p className="text-white font-semibold text-sm">{data.estimated_wait || '—'}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">{t('careLevel')}</p>
          <p className="text-white font-semibold text-sm">{data.care_level || '—'}</p>
        </div>
      </motion.div>

      {/* ── Conditions pills ── */}
      {data.conditions.length > 0 && (
        <motion.div variants={card} initial="initial" animate="animate" className="flex flex-wrap gap-2">
          <span className="text-xs text-gray-500 font-semibold uppercase tracking-wider self-center mr-1">{t('possibleConditions')}:</span>
          {data.conditions.map((c, i) => (
            <span key={i} className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-full text-xs text-gray-300 font-medium">{c}</span>
          ))}
        </motion.div>
      )}

      {/* ── Risk + Gauge + Map ── */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {[
          { el: <RiskCard severity={data.severity} confidence={data.confidence} score={data.score} />, span: 'md:col-span-4', glow: data.severity === 'HIGH' ? 'rgba(239,68,68,0.3)' : data.severity === 'MODERATE' ? 'rgba(249,115,22,0.25)' : 'rgba(34,197,94,0.25)' },
          { el: <SeverityGauge score={data.score} confidence={data.confidence} severity={data.severity} />, span: 'md:col-span-4', glow: 'rgba(14,165,233,0.3)' },
          { el: <MapCard />, span: 'md:col-span-4', glow: 'rgba(99,102,241,0.25)' },
        ].map(({ el, span, glow }, i) => (
          <motion.div key={i} variants={card} initial="initial" whileInView="animate"
            viewport={{ once: true }} transition={{ delay: i * 0.08 }} className={`${span} h-full`}>
            <Card3D glowColor={glow} className="h-full p-0">
              {el}
            </Card3D>
          </motion.div>
        ))}
      </div>

      {/* ── Explain + Suggestions ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <motion.div variants={card} initial="initial" whileInView="animate" viewport={{ once: true }}>
          <ExplainCard reasons={data.reasons} />
        </motion.div>
        <motion.div variants={card} initial="initial" whileInView="animate" viewport={{ once: true }}>
          <SuggestionCard suggestions={data.suggestions} />
        </motion.div>
      </div>

      {/* ── Tests + Follow-up ── */}
      {(data.tests.length > 0 || data.follow_up) && (
        <motion.div variants={card} initial="initial" whileInView="animate" viewport={{ once: true }}
          className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data.tests.length > 0 && (
            <div className="glass-card p-6">
              <div className="flex items-center gap-3 mb-5 border-b border-white/10 pb-4">
                <FlaskConical className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold text-white">{t('immediateSteps')}</h3>
              </div>
              <div className="space-y-2">
                {data.tests.map((t, i) => (
                  <div key={i} className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/5 text-sm text-gray-300">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" /> {t}
                  </div>
                ))}
              </div>
            </div>
          )}
          {data.follow_up && (
            <div className="glass-card p-6 flex flex-col justify-between">
              <div className="flex items-center gap-3 mb-5 border-b border-white/10 pb-4">
                <Clock className="w-5 h-5 text-moderate" />
                <h3 className="text-lg font-bold text-white">{t('followUp')}</h3>
              </div>
              <p className="text-gray-300 text-sm leading-relaxed">{data.follow_up}</p>
              {data.routing_reason && (
                <p className="text-xs text-gray-500 mt-4 pt-4 border-t border-white/5 italic">{data.routing_reason}</p>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* ── Agent Debate ── */}
      {data.agentTrace.length > 0 && (
        <motion.div variants={card} initial="initial" whileInView="animate" viewport={{ once: true }}>
          <AgentDebate trace={data.agentTrace} />
        </motion.div>
      )}

      <SMSAlert isActive={data.emergency} caseId={data.caseId} />
      <TTSPlayer data={data} />
    </motion.div>
  );
}
