import { useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, Eye, EyeOff, LogIn, User, Lock } from 'lucide-react';
import { api } from '../api';
import { setSession, isLoggedIn } from '../hooks/useAuth';
import { useLanguage } from '../hooks/useLanguage.jsx';

// ── Rotating 3D DNA Helix (vanilla canvas) ───────────────────────────────────
function HelixCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let animId;
    let t = 0;

    const resize = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const POINTS = 40;
      const RADIUS = Math.min(canvas.width, canvas.height) * 0.28;
      const HEIGHT = canvas.height * 0.7;

      // Draw two helices
      for (let strand = 0; strand < 2; strand++) {
        const offset = strand * Math.PI;
        const pts = [];

        for (let i = 0; i <= POINTS; i++) {
          const progress = i / POINTS;
          const angle = progress * Math.PI * 4 + t + offset;
          const x = cx + Math.cos(angle) * RADIUS;
          const y = cy - HEIGHT / 2 + progress * HEIGHT;
          const z = Math.sin(angle);
          pts.push({ x, y, z });
        }

        // Draw strand line
        ctx.beginPath();
        pts.forEach((p, i) => {
          const alpha = (p.z + 1) / 2 * 0.6 + 0.1;
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = strand === 0
          ? 'rgba(14,165,233,0.4)'
          : 'rgba(99,102,241,0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw nodes
        pts.forEach((p, i) => {
          if (i % 4 !== 0) return;
          const alpha = (p.z + 1) / 2 * 0.8 + 0.2;
          const r = ((p.z + 1) / 2) * 5 + 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = strand === 0
            ? `rgba(14,165,233,${alpha})`
            : `rgba(99,102,241,${alpha})`;
          ctx.shadowBlur = 10;
          ctx.shadowColor = strand === 0 ? 'rgba(14,165,233,0.8)' : 'rgba(99,102,241,0.8)';
          ctx.fill();
          ctx.shadowBlur = 0;
        });
      }

      // Draw cross-links between strands
      for (let i = 0; i <= POINTS; i += 4) {
        const progress = i / POINTS;
        const a1 = progress * Math.PI * 4 + t;
        const a2 = a1 + Math.PI;
        const x1 = cx + Math.cos(a1) * RADIUS;
        const y1 = cy - HEIGHT / 2 + progress * HEIGHT;
        const x2 = cx + Math.cos(a2) * RADIUS;
        const y2 = y1;
        const alpha = (Math.sin(a1) + 1) / 2 * 0.3 + 0.05;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      t += 0.008;
      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}

// ── Demo credentials ──────────────────────────────────────────────────────────
const DEMO_USERS = [
  { username: 'doctor',  password: 'ahta2024', label: 'Doctor' },
  { username: 'admin',   password: 'admin123',  label: 'Admin' },
  { username: 'patient', password: 'patient1',  label: 'Patient' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Already logged in → go to intake
  useEffect(() => {
    if (isLoggedIn()) {
      navigate('/intake');
    }
  }, [navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setSession(res.token, res.user);
      navigate(res.user.role === 'admin' || res.user.role === 'Admin' ? '/admin' : '/intake');
    } catch (err) {
      setError(err.message || 'Invalid credentials');
      setLoading(false);
    }
  };

  const fillDemo = (u) => { setUsername(u.username); setPassword(u.password); setError(''); };

  return (
    <div className="min-h-screen flex relative overflow-hidden">
      {/* ── Left: 3D Visual Panel ── */}
      <div className="hidden lg:flex flex-1 relative items-center justify-center bg-black/20">
        <HelixCanvas />
        <div className="relative z-10 text-center px-12">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, type: 'spring' }}
          >
            <Activity className="w-16 h-16 text-primary mx-auto mb-6 drop-shadow-[0_0_20px_rgba(14,165,233,0.8)]" />
            <h1 className="text-4xl font-black text-white mb-4">AHTA</h1>
            <p className="text-gray-400 text-lg leading-relaxed max-w-sm">
              Agentic Healthcare Triage Assistant
              <br />
              <span className="text-primary font-semibold">AI-powered · Real-time · Life-saving</span>
            </p>
          </motion.div>

          {/* Floating stats */}
          {[
            { label: '4 AI Agents', x: '-left-4', y: 'top-1/4', delay: 0.5 },
            { label: '<3s Triage', x: '-right-4', y: 'top-1/3', delay: 0.7 },
            { label: '94.5% Accuracy', x: '-left-4', y: 'bottom-1/3', delay: 0.9 },
          ].map(({ label, x, y, delay }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, x: x.includes('left') ? -20 : 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay }}
              className={`absolute ${x} ${y} px-3 py-1.5 glass-card text-xs text-primary font-semibold border-primary/30`}
            >
              {label}
            </motion.div>
          ))}
        </div>
      </div>

      {/* ── Right: Login Form ── */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 relative">
        {/* Background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary/10 rounded-full blur-[100px] pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 80 }}
          className="w-full max-w-md z-10"
        >
          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <Activity className="w-8 h-8 text-primary" />
            <span className="text-2xl font-black text-white">AHTA</span>
          </div>

          <div className="glass-card p-8">
            <h2 className="text-2xl font-black text-white mb-2">{t('welcome')}</h2>
            <p className="text-gray-400 text-sm mb-8">{t('login')} to access the triage system</p>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-6 p-3 bg-highRisk/10 border border-highRisk/30 rounded-xl text-highRisk text-sm"
              >
                {error}
              </motion.div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              {/* Username */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-300">Username</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-primary focus:shadow-[0_0_15px_rgba(14,165,233,0.3)] transition-all"
                    placeholder="Enter username"
                    required
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-300">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-12 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-primary focus:shadow-[0_0_15px_rgba(14,165,233,0.3)] transition-all"
                    placeholder="Enter password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-primary to-blue-600 text-white font-bold text-base shadow-[0_0_20px_rgba(14,165,233,0.4)] hover:shadow-[0_0_30px_rgba(14,165,233,0.6)] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? (
                  <motion.div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                    animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }} />
                ) : (
                  <><LogIn className="w-4 h-4" /> {t('login')}</>
                )}
              </motion.button>
            </form>

            {/* Demo credentials */}
            <div className="mt-6 pt-6 border-t border-white/10">
              <p className="text-xs text-gray-500 mb-3 font-semibold uppercase tracking-wider">Demo Accounts</p>
              <div className="flex flex-wrap gap-2">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.username}
                    onClick={() => fillDemo(u)}
                    className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs text-gray-300 hover:bg-white/10 hover:text-white transition-all font-medium"
                  >
                    {u.label}
                  </button>
                ))}
              </div>
              <p className="text-center text-xs text-gray-500 mt-5">
                New here?{' '}
                <Link to="/signup" className="text-primary hover:underline font-semibold">
                  Create an account
                </Link>
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
