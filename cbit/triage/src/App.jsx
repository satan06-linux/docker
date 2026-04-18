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
  const y1 = useTransform(scrollY, [0, 2000], [0, 400]);
  const scale1 = useTransform(scrollY, [0, 1000], [1, 1.2]);
  const y2 = useTransform(scrollY, [0, 2000], [0, -600]);
  const rotate2 = useTransform(scrollY, [0, 1000], [0, 45]);

  return (
    <div className="min-h-screen flex flex-col relative w-full overflow-hidden">
      <motion.div style={{ y: y1, scale: scale1 }}
        className="fixed top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/20 blur-[150px] pointer-events-none z-0 mix-blend-screen" />
      <motion.div style={{ y: y2, rotate: rotate2 }}
        className="fixed bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-blue-900/20 blur-[150px] pointer-events-none z-0 mix-blend-screen" />
      <main className="flex-grow z-10 p-4 md:p-8 pt-6 w-full max-w-7xl mx-auto flex flex-col relative">
        {children}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <AnimatedRoutes />
    </Router>
  );
}
