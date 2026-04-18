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

  return (
    <div className="min-h-screen flex flex-col relative w-full overflow-hidden bg-[#020617]">
      {/* Ambient background orbs */}
      <motion.div style={{ y: y1, scale: scale1 }}
        className="fixed top-[-15%] left-[-5%] w-[45%] h-[45%] rounded-full bg-primary/10 blur-[120px] pointer-events-none z-0" />
      <motion.div style={{ y: y2 }}
        className="fixed bottom-[-10%] right-[-5%] w-[40%] h-[40%] rounded-full bg-indigo-600/8 blur-[100px] pointer-events-none z-0" />
      <motion.div
        className="fixed top-[40%] right-[20%] w-[20%] h-[20%] rounded-full bg-primary/5 blur-[80px] pointer-events-none z-0"
        animate={{ opacity: [0.3, 0.6, 0.3] }}
        transition={{ duration: 8, repeat: Infinity }} />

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
