import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ShieldAlert, LayoutDashboard, LogOut, User } from 'lucide-react';
import { getUser, clearUser, isAdmin } from '../hooks/useAuth';

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getUser() || { username: 'guest', role: 'Guest' };

  const active = (path) =>
    location.pathname === path
      ? 'text-primary drop-shadow-[0_0_8px_rgba(14,165,233,0.8)]'
      : 'text-gray-400 hover:text-white';

  const handleLogout = () => {
    clearUser();
    navigate('/');
  };

  return (
    <nav className="sticky top-0 left-0 w-full z-50 glass-card bg-background/60 border-b border-white/10 px-6 py-4 flex items-center justify-between rounded-none shadow-md">
      <Link to="/" className="flex items-center gap-2">
        <Activity className="text-primary w-8 h-8" />
        <span className="text-xl font-bold text-white tracking-widest hidden sm:block">AHTA</span>
        <span className="text-sm font-semibold text-gray-400 hidden sm:block">| Triage AI</span>
      </Link>

      <div className="flex gap-6 items-center">
        <Link to="/intake"    className={`flex items-center gap-2 font-semibold transition-colors duration-200 ${active('/intake')}`}>
          <Activity className="w-5 h-5" /> Intake
        </Link>
        <Link to="/dashboard" className={`flex items-center gap-2 font-semibold transition-colors duration-200 ${active('/dashboard')}`}>
          <LayoutDashboard className="w-5 h-5" /> Dashboard
        </Link>
        {isAdmin() && (
          <Link to="/admin" className={`flex items-center gap-2 font-semibold transition-colors duration-200 ${active('/admin')}`}>
            <ShieldAlert className="w-5 h-5" /> Admin
          </Link>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg">
          <User className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs text-gray-300 font-medium capitalize">{user.role}</span>
        </div>
        <button onClick={handleLogout} className="flex items-center gap-1.5 text-gray-400 hover:text-white transition-colors text-sm" title="Logout">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
