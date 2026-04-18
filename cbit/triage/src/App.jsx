import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import IntakePage from './pages/IntakePage';
import Dashboard from './pages/Dashboard';
import AdminPanel from './pages/AdminPanel';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import SOSButton from './components/SOSButton';
import LanguageWelcome from './components/LanguageWelcome';
import { getUser, isAdmin } from './hooks/useAuth';

// ── Route guards ──────────────────────────────────────────────────────────────
function RequireAuth({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const user = getUser();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin()) return <Navigate to="/intake" replace />;
  return children;
}

function RequireGuest({ children }) {
  // Redirect already-logged-in users away from login/signup
  const user = getUser();
  if (user) return <Navigate to="/intake" replace />;
  return children;
}

// Pages without Navbar
const NO_NAV = ['/', '/login', '/signup', '/privacy', '/terms'];

function AnimatedRoutes() {
  const location = useLocation();
  const showNav = !NO_NAV.includes(location.pathname);

  return (
    <>
      {showNav && <Navbar />}
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Public */}
          <Route path="/"       element={<LandingPage />} />
          <Route path="/login"  element={<RequireGuest><LoginPage /></RequireGuest>} />
          <Route path="/signup" element={<RequireGuest><SignupPage /></RequireGuest>} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />

          {/* Protected — any logged-in user */}
          <Route path="/intake"    element={<RequireAuth><AppShell><IntakePage /></AppShell></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><AppShell><Dashboard /></AppShell></RequireAuth>} />

          {/* Admin only */}
          <Route path="/admin" element={<RequireAdmin><AppShell><AdminPanel /></AppShell></RequireAdmin>} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </>
  );
}

function AppShell({ children }) {
  const { scrollY } = useScroll();
  const y1     = useTransform(scrollY, [0, 2000], [0, 300]);
  const scale1 = useTransform(scrollY, [0, 1000], [1, 1.15]);
  const y2     = useTransform(scrollY, [0, 2000], [0, -400]);
  const y3     = useTransform(scrollY, [0, 2000], [0, 200]);

  return (
    <div className="min-h-screen flex flex-col relative w-full overflow-hidden bg-[#020617]">

      {/* ── Grid background ── */}
      <div className="fixed inset-0 bg-grid opacity-40 pointer-events-none z-0" />

      {/* ── Ambient orbs with parallax ── */}
      <motion.div style={{ y: y1, scale: scale1 }}
        className="fixed top-[-20%] left-[-10%] w-[55%] h-[55%] rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(14,165,233,0.12) 0%, transparent 70%)', filter: 'blur(80px)', y: y1, scale: scale1 }} />

      <motion.div style={{ y: y2 }}
        className="fixed bottom-[-15%] right-[-10%] w-[50%] h-[50%] rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.10) 0%, transparent 70%)', filter: 'blur(80px)', y: y2 }} />

      <motion.div style={{ y: y3 }}
        className="fixed top-[30%] right-[10%] w-[30%] h-[30%] rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.06) 0%, transparent 70%)', filter: 'blur(60px)', y: y3 }} />

      {/* ── Slow rotating aurora ── */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[140%] h-[140%]"
          style={{
            background: 'conic-gradient(from 0deg, transparent 0deg, rgba(14,165,233,0.04) 60deg, transparent 120deg, rgba(99,102,241,0.03) 180deg, transparent 240deg, rgba(14,165,233,0.04) 300deg, transparent 360deg)',
          }} />
      </div>

      <main className="flex-grow z-10 px-4 md:px-6 lg:px-8 py-6 w-full max-w-7xl mx-auto flex flex-col relative">
        {children}
      </main>
      <SOSButton />
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <LanguageWelcome />
      <AnimatedRoutes />
    </Router>
  );
}
