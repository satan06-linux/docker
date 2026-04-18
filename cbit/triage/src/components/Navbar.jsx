import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ShieldAlert, LayoutDashboard, LogOut, User, HeartPulse } from 'lucide-react';
import { motion } from 'framer-motion';
import { getUser, clearUser, isAdmin } from '../hooks/useAuth';
import LanguageSelector from './LanguageSelector';
import ThemeToggle from './ThemeToggle';
import { useLanguage } from '../hooks/useLanguage.jsx';

export default function Navbar() {
  const location = useLocation();
  const navigate  = useNavigate();
  const { t }     = useLanguage();
  const user      = getUser() || { username: 'guest', role: 'Guest' };

  const handleLogout = () => { clearUser(); navigate('/'); };

  const NAV_LINKS = [
    { to: '/intake',    label: 'Intake',    icon: Activity },
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ...(isAdmin() ? [{ to: '/admin', label: 'Admin', icon: ShieldAlert }] : []),
  ];

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-white/[0.07] bg-[#020617]/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4">

        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 shrink-0 group">
          <div className="w-7 h-7 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center group-hover:bg-primary/30 transition-colors">
            <HeartPulse className="w-4 h-4 text-primary" />
          </div>
          <span className="text-sm font-bold text-white tracking-tight hidden sm:block">AHTA</span>
          <span className="text-xs text-gray-500 hidden md:block">Triage AI</span>
        </Link>

        {/* Nav links */}
        <div className="flex items-center gap-1">
          {NAV_LINKS.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link key={to} to={to}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                  active
                    ? 'text-white bg-white/8'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                }`}>
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:block">{label}</span>
                {active && (
                  <motion.div layoutId="nav-indicator"
                    className="absolute bottom-0 left-2 right-2 h-0.5 bg-primary rounded-full"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
                )}
              </Link>
            );
          })}
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <LanguageSelector />

          {/* User pill */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-white/5 border border-white/8 rounded-lg">
            <div className="w-4 h-4 rounded-full bg-primary/30 flex items-center justify-center">
              <User className="w-2.5 h-2.5 text-primary" />
            </div>
            <span className="text-xs text-gray-300 font-medium capitalize max-w-[80px] truncate">
              {user.full_name?.split(' ')[0] || user.username}
            </span>
          </div>

          <button onClick={handleLogout} title={t('logout')}
            className="p-1.5 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-white/5 transition-all">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}
