import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, Eye, EyeOff, UserPlus, User, Lock, Mail, BadgeCheck } from 'lucide-react';
import { api } from '../api';
import { setSession, isLoggedIn } from '../hooks/useAuth';

// ── Floating orbs canvas ──────────────────────────────────────────────────────
function OrbCanvas() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let animId, t = 0;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener('resize', resize);

    const orbs = Array.from({ length: 6 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 60 + Math.random() * 80,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      hue: i % 2 === 0 ? 200 : 240,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      orbs.forEach((o) => {
        o.x += o.vx; o.y += o.vy;
        if (o.x < -o.r) o.x = canvas.width + o.r;
        if (o.x > canvas.width + o.r) o.x = -o.r;
        if (o.y < -o.r) o.y = canvas.height + o.r;
        if (o.y > canvas.height + o.r) o.y = -o.r;
        const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r);
        g.addColorStop(0, `hsla(${o.hue},80%,60%,0.15)`);
        g.addColorStop(1, `hsla(${o.hue},80%,60%,0)`);
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
      });
      t += 0.01;
      animId = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
}

function InputField({ label, icon: Icon, type = 'text', value, onChange, placeholder, required, hint }) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-semibold text-gray-300">{label}</label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
        <input
          type={isPassword && show ? 'text' : type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-10 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-primary focus:shadow-[0_0_15px_rgba(14,165,233,0.3)] transition-all text-sm"
        />
        {isPassword && (
          <button type="button" onClick={() => setShow(!show)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors">
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export default function SignupPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', username: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isLoggedIn()) {
      navigate('/intake');
    }
  }, [navigate]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
    if (form.password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setLoading(true);
    try {
      const res = await api.signup({
        username: form.username,
        email: form.email,
        password: form.password,
        full_name: form.full_name,
      });
      setSession(res.token, { ...res.user, role: res.user.role || 'patient' });
      setSuccess('Account created! Redirecting...');
      setTimeout(() => navigate('/intake'), 1200);
    } catch (err) {
      setError(err.message || 'Signup failed');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex relative overflow-hidden">
      {/* Left panel */}
      <div className="hidden lg:flex flex-1 relative items-center justify-center bg-black/20">
        <OrbCanvas />
        <div className="relative z-10 text-center px-12">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <div className="w-20 h-20 rounded-2xl bg-primary/20 border border-primary/30 flex items-center justify-center mx-auto mb-6 shadow-[0_0_40px_rgba(14,165,233,0.4)]">
              <Activity className="w-10 h-10 text-primary" />
            </div>
            <h1 className="text-4xl font-black text-white mb-3">Join AHTA</h1>
            <p className="text-gray-400 text-base leading-relaxed max-w-xs">
              Create your account to access AI-powered triage, case history, and health insights.
            </p>
            <div className="mt-8 space-y-3 text-left">
              {['Instant AI triage analysis', 'Personal case history', 'PDF health reports', 'Emergency hospital finder'].map((f) => (
                <div key={f} className="flex items-center gap-3 text-sm text-gray-300">
                  <BadgeCheck className="w-4 h-4 text-low shrink-0" />
                  {f}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Right: form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/8 rounded-full blur-[100px] pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 80 }}
          className="w-full max-w-md z-10"
        >
          <div className="flex items-center gap-3 mb-6 lg:hidden">
            <Activity className="w-7 h-7 text-primary" />
            <span className="text-xl font-black text-white">AHTA</span>
          </div>

          <div className="glass-card p-8">
            <h2 className="text-2xl font-black text-white mb-1">Create account</h2>
            <p className="text-gray-400 text-sm mb-6">Join the AHTA triage platform</p>

            {error && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                className="mb-5 p-3 bg-highRisk/10 border border-highRisk/30 rounded-xl text-highRisk text-sm">
                {error}
              </motion.div>
            )}
            {success && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                className="mb-5 p-3 bg-low/10 border border-low/30 rounded-xl text-low text-sm flex items-center gap-2">
                <BadgeCheck className="w-4 h-4" /> {success}
              </motion.div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <InputField label="Full Name" icon={User} value={form.full_name} onChange={set('full_name')} placeholder="Dr. Jane Smith" />
              <InputField label="Username" icon={User} value={form.username} onChange={set('username')} placeholder="janedoe" required hint="Min 3 characters, lowercase" />
              <InputField label="Email" icon={Mail} type="email" value={form.email} onChange={set('email')} placeholder="jane@hospital.com" required />
              <InputField label="Password" icon={Lock} type="password" value={form.password} onChange={set('password')} placeholder="Min 6 characters" required />
              <InputField label="Confirm Password" icon={Lock} type="password" value={form.confirm} onChange={set('confirm')} placeholder="Repeat password" required />

              <motion.button
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                type="submit" disabled={loading}
                className="w-full py-3.5 mt-2 rounded-xl bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-base shadow-[0_0_20px_rgba(14,165,233,0.4)] hover:shadow-[0_0_30px_rgba(14,165,233,0.6)] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading
                  ? <motion.div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full" animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }} />
                  : <><UserPlus className="w-4 h-4" /> Create Account</>
                }
              </motion.button>
            </form>

            <p className="text-center text-xs text-gray-500 mt-5">
              Already have an account?{' '}
              <Link to="/login" className="text-primary hover:underline font-semibold">Sign in</Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
