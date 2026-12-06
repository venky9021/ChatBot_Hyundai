import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FileText, LogOut, MessageSquare, User } from 'lucide-react';
import HyundaiEmblem from '../assets/HyundaiEmblem';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinkClass = (path) => {
    const active = location.pathname === path;
    return `inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
      active
        ? 'bg-white/15 text-white shadow-sm'
        : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;
  };

  return (
    <header className="bg-hyundai-navy text-white border-b border-white/10 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 group">
          <HyundaiEmblem className="w-10 h-6 text-hyundai-blue group-hover:text-white transition-colors" />
          <div>
            <span className="font-display font-bold tracking-tight text-base sm:text-lg block leading-none">
              HYUNDAI AI
            </span>
            <span className="text-[11px] uppercase tracking-widest text-hyundai-blue font-semibold">
              Automotive Advisor
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          <Link to="/" className={navLinkClass('/')}>
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">AI Advisor</span>
          </Link>
          <Link to="/brochures" className={navLinkClass('/brochures')}>
            <FileText className="w-4 h-4" />
            <span className="hidden sm:inline">Brochure Library</span>
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-xs">
            <User className="w-3.5 h-3.5 text-hyundai-blue" />
            <span className="font-medium truncate max-w-[140px]">{user?.fullName}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-red-500/80 transition-colors"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
