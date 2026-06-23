import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { auth, googleProvider } from '../lib/firebase';
import { signInWithPopup } from 'firebase/auth';
import { motion } from 'motion/react';
import { TrendingUp, ShieldCheck, Users } from 'lucide-react';
import { LogoWithText } from './Logo';

export const Landing = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleCTA = () => {
    if (user) {
      navigate('/dashboard');
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="flex flex-col items-center">
      <section className="py-24 text-center w-full max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex justify-center"
        >
          <span className="bg-indigo-50 text-indigo-600 px-4 py-1.5 rounded-full text-[10px] font-bold tracking-widest uppercase border border-indigo-100 shadow-sm">
            Institutional dealflow OS
          </span>
        </motion.div>
        
        <motion.h1 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-6xl md:text-8xl font-bold tracking-tight mb-8 leading-[0.85] text-slate-900"
        >
          Modern Capital. <br />
          <span className="text-slate-300">Intelligent Flow.</span>
        </motion.h1>
        
        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-xl text-slate-500 mb-12 max-w-2xl mx-auto font-medium"
        >
          Access institutional-grade deals, manage commitments with soft-signaling, 
          and track fund performance in real-time.
        </motion.p>
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <button
            onClick={handleCTA}
            className="bg-indigo-600 text-white px-10 py-4 rounded-xl text-lg font-bold hover:bg-indigo-700 transition-all cursor-pointer shadow-xl shadow-indigo-600/20 active:scale-95"
          >
            Access Dashboard {user ? '→' : ''}
          </button>
          <button className="px-10 py-4 bg-white border border-slate-200 text-slate-700 rounded-xl text-lg font-bold hover:bg-slate-50 transition-colors shadow-sm">
            View Public Library
          </button>
        </motion.div>
      </section>

      <div className="grid md:grid-cols-3 gap-8 mt-12 w-full">
        {[{ icon: <TrendingUp className="text-indigo-600" />, title: "Pipeline Intelligence", desc: "Institutional-grade data points for every deal listed." },
          { icon: <ShieldCheck className="text-slate-900" />, title: "Soft Commit Engine", desc: "Non-binding signals that accelerate closing velocity." },
          { icon: <Users className="text-indigo-600" />, title: "Syndicate Logic", desc: "Collaborate with top-tier LPs in a closed-loop environment." }
        ].map((feature, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4 + i * 0.1 }}
            className="bg-white p-8 rounded-3xl border border-slate-200 hover:border-indigo-600 transition-colors shadow-sm"
          >
            <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center mb-6 shadow-inset">
              {feature.icon}
            </div>
            <h3 className="text-lg font-bold mb-2 text-slate-800">{feature.title}</h3>
            <p className="text-slate-500 text-sm leading-relaxed font-medium">{feature.desc}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-20 pt-10 border-t border-slate-100 text-center w-full">
        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 mb-6 font-mono">Platform Infrastructure</p>
        <LogoWithText />
      </div>
    </div>
  );
};
