import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { auth, googleProvider } from '../lib/firebase';
import { signInWithPopup, signOut } from 'firebase/auth';
import { LogOut, LayoutDashboard, Search, PlusCircle, Shield, TrendingUp } from 'lucide-react';
import { motion } from 'motion/react';
import { Logo } from './Logo';

export const Navbar = () => {
  const { user, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/');
  };

  const getRoleDisplay = () => {
    if (isAdmin) return 'System Admin';
    if (profile?.roles?.includes('founder')) return 'Founder';
    if (profile?.roles?.includes('investor')) return 'Investor';
    if (location.pathname.startsWith('/founder')) return 'Founder';
    return 'Investor';
  };

  return (
    <nav className="border-b border-slate-200 bg-white sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-xl tracking-tight text-slate-800 group">
          <Logo className="w-10 h-10 transition-transform group-hover:scale-105" />
          <div className="flex flex-col -gap-1">
            <span className="text-lg leading-none font-black tracking-tighter">Enlighten</span>
            <span className="text-[10px] text-[#DEAC33] font-black tracking-[0.2em] uppercase">Capital</span>
          </div>
        </Link>

        <div className="flex items-center gap-6">
          {user ? (
            <>
              <Link to="/deals" className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors">
                <Search size={16} />
                Explore
              </Link>
              <Link to="/dashboard" className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors">
                <LayoutDashboard size={16} />
                Dashboard
              </Link>
              <Link to="/investor-dashboard" className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors">
                <TrendingUp size={16} />
                Portfolio
              </Link>
              <Link to="/founder" className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors">
                <PlusCircle size={16} />
                Raise
              </Link>
              {isAdmin && (
                <Link to="/admin" className="flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors">
                  <Shield size={16} />
                  Admin
                </Link>
              )}
              <div className="h-6 w-px bg-slate-200" />
              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <p className="text-xs font-bold leading-none text-slate-700">{profile?.displayName}</p>
                  <p className="text-[10px] text-slate-400 border-indigo-600 uppercase tracking-widest mt-1">
                    {getRoleDisplay()}
                  </p>
                </div>
                {profile?.photoURL ? (
                  <img src={profile.photoURL} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-full border border-slate-200 shadow-sm" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs border border-indigo-200">
                    {profile?.displayName?.charAt(0) || 'U'}
                  </div>
                )}
                <button 
                  onClick={handleLogout}
                  className="p-2 hover:bg-slate-100 text-slate-400 hover:text-slate-900 rounded-lg transition-colors"
                >
                  <LogOut size={18} />
                </button>
              </div>
            </>
          ) : (
            <Link 
              to="/login"
              className="bg-indigo-600 text-white px-5 py-2 rounded-lg text-sm font-bold shadow-sm hover:bg-indigo-700 transition-all"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
};
