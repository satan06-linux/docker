import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, Brain, MapPin, FileText, ArrowRight, Zap, Shield, Clock, HeartPulse, Stethoscope, AlertTriangle } from 'lucide-react';
import { isLoggedIn } from '../hooks/useAuth';

// ── 3D Neural Network Canvas ──────────────────────────────────────────────────
function NeuralCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let animId;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener('resize', resize);

    const N = 90;
    const pts = Array.from({ length: N }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      z: Math.random() * 500 + 100,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      vz: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 1.8 + 0.8,
      pulse: Math.random() * Math.PI * 2,
    }));
    const mouse = { x: canvas.width / 2, y: canvas.height / 2 };
    canvas.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    });

    const proj = p => {
      const fov = 450, s = fov / (fov + p.z);
      return { sx: (p.x - canvas.width/2)*s + canvas.width/2, sy: (p.y - canvas.height/2)*s + canvas.height/2, s };
    };

    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const mx = (mouse.x - canvas.width/2) * 0.00025;
      const my = (mouse.y - canvas.height/2) * 0.00025;
      t += 0.012;

      pts.forEach(p => {
        p.x += p.vx + mx * p.z * 0.04; p.y += p.vy + my * p.z * 0.04; p.z += p.vz;
        p.pulse += 0.03;
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
        if (p.z < 50) p.z = 550; if (p.z > 550) p.z = 50;
      });

      // connections
      for (let i = 0; i < pts.length; i++) {
        const a = proj(pts[i]);
        for (let j = i+1; j < pts.length; j++) {
          const b = proj(pts[j]);
          const d = Math.hypot(a.sx-b.sx, a.sy-b.sy);
          if (d < 110) {
            const alpha = (1 - d/110) * 0.22 * Math.min(a.s, b.s) * 2.5;
            const pulse = (Math.sin(t + pts[i].pulse) + 1) / 2;
            ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
            ctx.strokeStyle = `rgba(14,165,233,${alpha * (0.6 + pulse * 0.4)})`;
            ctx.lineWidth = 0.7; ctx.stroke();
          }
        }
      }

      // nodes
      pts.forEach(p => {
        const { sx, sy, s } = proj(p);
        const pulse = (Math.sin(t + p.pulse) + 1) / 2;
        const r = p.r * s * 2.2 * (0.85 + pulse * 0.3);
        const alpha = Math.min(s * 1.6, 0.95);
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI*2);
        ctx.fillStyle = `rgba(14,165,233,${alpha})`;
        ctx.shadowBlur = 8 * pulse; ctx.shadowColor = 'rgba(14,165,233,0.7)';
        ctx.fill(); ctx.shadowBlur = 0;
      });

      animId = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity: 0.65 }} />;
}

// ── Animated counter ──────────────────────────────────────────────────────────
function Counter({ to, suffix = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    let start = 0, step = to / 60;
    const tick = () => {
      start = Math.min(start + step, to);
      if (ref.current) ref.current.textContent = Number.isInteger(to) ? Math.floor(start) + suffix : start.toFixed(1) + suffix;
      if (start < to) requestAnimationFrame(tick);
    };
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { tick(); obs.disconnect(); } });
    if (ref.current) obs.observe(ref.current);
    return () => obs.disconnect();
  }, [to, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

// ── Pipeline step card ────────────────────────────────────────────────────────
function PipelineCard({ icon: Icon, step, title, desc, color, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 50, rotateX: -20 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true }}
      transition={{ delay, type: 'spring', stiffness: 90 }}
      whileHover={{ y: -6, scale: 1.03 }}
      className="relative glass-card p-6 flex flex-col gap-4 overflow-hidden group"
      style={{ transformStyle: 'preserve-3d' }}
    >
      {/* Step number watermark */}
      <span className="absolute top-3 right-4 text-6xl font-black text-white/5 select-none">{step}</span>
      {/* Top accent line */}
      <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${color} opacity-60 group-hover:opacity-100 transition-opacity`} />
      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${color} bg-opacity-20 flex items-center justify-center shadow-lg`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div>
        <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1">Agent {step}</p>
        <h3 className="text-white font-bold text-lg leading-tight">{title}</h3>
      </div>
      <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
    </motion.div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const goStart = () => navigate(isLoggedIn() ? '/intake' : '/login');

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden bg-[#020617]">

      {/* ── Floating Navbar ── */}
      <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-8 py-4">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-7 h-7 text-primary" />
          <span className="text-lg font-black text-white tracking-wider">AHTA</span>
        </div>
        <div className="flex items-center gap-3">
          <motion.button whileHover={{ scale: 1.04 }} onClick={() => navigate('/login')}
            className="px-5 py-2 text-sm font-semibold text-gray-300 hover:text-white transition-colors">
            Sign In
          </motion.button>
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={goStart}
            className="px-5 py-2 text-sm font-bold bg-primary/20 border border-primary/40 text-primary rounded-xl hover:bg-primary/30 transition-all">
            Get Started
          </motion.button>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-6 text-center overflow-hidden">
        <NeuralCanvas />
        <div className="absolute inset-0 bg-gradient-radial from-primary/8 via-transparent to-transparent pointer-events-none" />
        <div className="absolute top-1/3 left-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[140px] pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-indigo-600/8 rounded-full blur-[120px] pointer-events-none" />

        {/* Live badge */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="flex items-center gap-2 px-4 py-2 bg-black/40 border border-white/10 rounded-full text-sm font-medium mb-8 z-10 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-low animate-pulse" />
          <span className="text-gray-300">Powered by Groq LLM</span>
          <span className="text-white/20">·</span>
          <span className="text-primary font-semibold">4-Agent AI Pipeline</span>
        </motion.div>

        {/* Headline */}
        <motion.h1 initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, type: 'spring', stiffness: 70 }}
          className="text-6xl md:text-8xl font-black text-white leading-[1.05] mb-6 z-10 tracking-tight">
          Triage Smarter.<br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-blue-400 to-indigo-400">
            Save Lives Faster.
          </span>
        </motion.h1>

        <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          className="text-gray-400 text-lg md:text-xl max-w-2xl mb-12 z-10 leading-relaxed">
          AHTA's multi-agent AI assesses severity, diagnoses conditions, routes patients,
          and recommends actions — all in under 3 seconds.
        </motion.p>

        {/* CTAs */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }}
          className="flex flex-col sm:flex-row gap-4 z-10">
          <motion.button whileHover={{ scale: 1.05, boxShadow: '0 0 60px rgba(14,165,233,0.7)' }} whileTap={{ scale: 0.97 }}
            onClick={goStart}
            className="flex items-center gap-3 px-10 py-4 bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-lg rounded-2xl shadow-[0_0_35px_rgba(14,165,233,0.5)] transition-all">
            Start Triage <ArrowRight className="w-5 h-5" />
          </motion.button>
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/login')}
            className="flex items-center gap-3 px-10 py-4 bg-white/5 border border-white/15 text-white font-bold text-lg rounded-2xl hover:bg-white/10 transition-all backdrop-blur-md">
            <Stethoscope className="w-5 h-5 text-primary" /> Doctor Login
          </motion.button>
        </motion.div>

        {/* Scroll cue */}
        <motion.div animate={{ y: [0, 12, 0] }} transition={{ duration: 2.5, repeat: Infinity }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2">
          <span className="text-xs text-gray-600 font-medium tracking-widest uppercase">Scroll</span>
          <div className="w-5 h-8 border border-white/15 rounded-full flex items-start justify-center pt-1.5">
            <div className="w-1 h-2 bg-primary rounded-full" />
          </div>
        </motion.div>
      </section>

      {/* ── Stats bar ── */}
      <section className="py-12 px-6 border-y border-white/5">
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {[
            { val: 4,    suf: '',    label: 'AI Agents',      color: 'text-primary' },
            { val: 3,    suf: 's',   label: 'Avg Triage Time', color: 'text-low' },
            { val: 94.5, suf: '%',   label: 'Accuracy',        color: 'text-moderate' },
            { val: 108,  suf: '',    label: 'Emergency Line',  color: 'text-highRisk' },
          ].map(({ val, suf, label, color }, i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ delay: i * 0.1 }}
              className="text-center">
              <div className={`text-4xl font-black ${color} mb-1`}>
                <Counter to={val} suffix={suf} />
              </div>
              <p className="text-gray-500 text-sm font-medium">{label}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Pipeline ── */}
      <section className="py-24 px-6">
        <div className="max-w-6xl mx-auto">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
            className="text-center mb-16">
            <p className="text-primary text-sm font-bold uppercase tracking-widest mb-3">How It Works</p>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-4">4-Agent Pipeline</h2>
            <p className="text-gray-400 max-w-lg mx-auto">Each agent specialises in one task and passes enriched context to the next</p>
          </motion.div>

          {/* Arrow connector */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative" style={{ perspective: '1200px' }}>
            <PipelineCard delay={0}   step={1} icon={Activity}    title="Triage Agent"         color="from-primary to-blue-600"    desc="ESI/CTAS severity scoring. Outputs risk score 0–100 with confidence level." />
            <PipelineCard delay={0.1} step={2} icon={Brain}       title="Diagnosis Agent"      color="from-indigo-500 to-purple-600" desc="Differential diagnosis from symptoms + vitals. Flags critical risk indicators." />
            <PipelineCard delay={0.2} step={3} icon={MapPin}      title="Routing Agent"        color="from-moderate to-orange-600"  desc="Maps to ER / ICU / Urgent Care / Outpatient with estimated wait time." />
            <PipelineCard delay={0.3} step={4} icon={FileText}    title="Recommendation Agent" color="from-low to-emerald-600"      desc="Specific tests, medications, home care, and follow-up timeline." />
          </div>
        </div>
      </section>

      {/* ── Why AHTA ── */}
      <section className="py-20 px-6 bg-white/[0.02] border-y border-white/5">
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
            className="text-center mb-14">
            <h2 className="text-3xl md:text-4xl font-black text-white mb-3">Built for real healthcare</h2>
            <p className="text-gray-400">Not a chatbot. A clinical decision support system.</p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: Zap,           title: 'Sub-3s Response',    desc: 'Groq LLM inference delivers triage results faster than a nurse can open a chart.',          color: 'text-primary',  bg: 'bg-primary/10',  border: 'border-primary/20' },
              { icon: Shield,        title: 'Dual Safety Layer',  desc: 'Rule-based engine runs in parallel with LLM. If AI fails, deterministic fallback activates.', color: 'text-low',      bg: 'bg-low/10',      border: 'border-low/20' },
              { icon: AlertTriangle, title: 'Emergency Protocol', desc: 'Auto-detects critical vitals. Fires emergency alert, dispatches ambulance, finds nearest ER.', color: 'text-highRisk', bg: 'bg-highRisk/10', border: 'border-highRisk/20' },
            ].map(({ icon: Icon, title, desc, color, bg, border }, i) => (
              <motion.div key={title} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }} transition={{ delay: i * 0.12 }}
                whileHover={{ y: -4 }}
                className={`glass-card p-7 border ${border} flex flex-col gap-4`}>
                <div className={`w-11 h-11 rounded-xl ${bg} border ${border} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <h3 className="text-white font-bold text-lg">{title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Roadmap / What's Next ── */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
            className="text-center mb-12">
            <p className="text-primary text-sm font-bold uppercase tracking-widest mb-3">What's Next</p>
            <h2 className="text-3xl md:text-4xl font-black text-white mb-3">Production Roadmap</h2>
            <p className="text-gray-400 text-sm max-w-lg mx-auto">Built for hackathon, designed for real deployment</p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { phase: 'Phase 1', title: 'Clinical Validation',    desc: 'Partner with AIIMS Hyderabad for retrospective validation on 10,000 real triage cases. Target: 95%+ sensitivity for HIGH severity.',       color: 'text-primary',  border: 'border-primary/20',  bg: 'bg-primary/5' },
              { phase: 'Phase 2', title: 'Compliance & Security',  desc: 'DISHA (India) + HIPAA audit. End-to-end encryption, audit logs, role-based access for doctors/nurses/admins.',                              color: 'text-low',      border: 'border-low/20',      bg: 'bg-low/5' },
              { phase: 'Phase 3', title: 'Scale Infrastructure',   desc: 'PostgreSQL + Redis + Gunicorn 4-worker setup. Target: 10,000 triages/day per instance. Horizontal scaling via Docker + Kubernetes.',         color: 'text-moderate', border: 'border-moderate/20', bg: 'bg-moderate/5' },
              { phase: 'Phase 4', title: 'EHR Integration',        desc: 'HL7 FHIR API for bidirectional sync with hospital EHR systems. Auto-populate patient history, push triage results to medical records.',      color: 'text-indigo-400', border: 'border-indigo-400/20', bg: 'bg-indigo-400/5' },
            ].map(({ phase, title, desc, color, border, bg }, i) => (
              <motion.div key={phase} initial={{ opacity: 0, x: i % 2 === 0 ? -20 : 20 }}
                whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className={`glass-card p-6 border ${border} ${bg} flex gap-4`}>
                <div className={`text-xs font-black ${color} uppercase tracking-widest mt-1 w-16 shrink-0`}>{phase}</div>
                <div>
                  <h3 className="text-white font-bold mb-1">{title}</h3>
                  <p className="text-gray-400 text-sm leading-relaxed">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
          {/* Model limitation note — honest, builds trust */}
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}
            className="mt-6 p-4 bg-white/5 border border-white/10 rounded-2xl flex gap-3">
            <Shield className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
            <p className="text-xs text-gray-500 leading-relaxed">
              <span className="text-gray-300 font-semibold">Model transparency:</span> The CVD ensemble is trained on 91,713 real ICU records (MIMIC-derived) for cardiovascular risk scoring.
              Triage severity labels are derived from hospital mortality probability — not direct clinician triage labels.
              All AI outputs are advisory only and must be reviewed by a qualified healthcare professional.
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section className="py-28 px-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-primary/10 rounded-full blur-[100px] pointer-events-none" />
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="relative z-10">
          <h2 className="text-4xl md:text-6xl font-black text-white mb-4">Ready to save lives?</h2>
          <p className="text-gray-400 text-lg mb-10 max-w-md mx-auto">Join AHTA and bring AI-powered triage to your healthcare workflow.</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }} onClick={() => navigate('/signup')}
              className="px-10 py-4 bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-xl rounded-2xl shadow-[0_0_50px_rgba(14,165,233,0.5)] hover:shadow-[0_0_70px_rgba(14,165,233,0.7)] transition-all">
              Create Free Account →
            </motion.button>
            <motion.button whileHover={{ scale: 1.04 }} onClick={() => navigate('/login')}
              className="px-10 py-4 bg-white/5 border border-white/15 text-white font-bold text-xl rounded-2xl hover:bg-white/10 transition-all">
              Sign In
            </motion.button>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-white/5 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <HeartPulse className="w-5 h-5 text-primary" />
          <span className="text-white font-bold">AHTA</span>
          <span className="text-gray-600">· Agentic Healthcare Triage Assistant</span>
        </div>
        <p className="text-gray-600 text-xs">AI-assisted triage. Always consult a qualified healthcare provider.</p>
      </footer>
    </div>
  );
}
