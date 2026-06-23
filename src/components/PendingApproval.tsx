import React from 'react';
import { motion } from 'motion/react';
import { Clock, ShieldCheck, Mail, LogOut } from 'lucide-react';
import { useAuth } from '../lib/AuthContext';

export const PendingApproval = () => {
  const { signOut, user } = useAuth();

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white rounded-[2.5rem] p-10 shadow-xl shadow-slate-200/50 border border-slate-100 text-center space-y-8"
      >
        <div className="relative mx-auto w-24 h-24">
          <motion.div 
            animate={{ scale: [1, 1.1, 1], rotate: [0, 5, -5, 0] }}
            transition={{ duration: 4, repeat: Infinity }}
            className="w-full h-full bg-indigo-50 rounded-3xl flex items-center justify-center text-indigo-600"
          >
            <Clock size={40} />
          </motion.div>
          <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-600 border-4 border-white">
            <ShieldCheck size={20} />
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-black text-slate-900 tracking-tighter">Verification Pending</h1>
          <p className="text-slate-500 font-medium leading-relaxed">
            Your application is being reviewed by our compliance team. We'll notify you at <span className="text-indigo-600 font-bold">{user?.email}</span> once approved.
          </p>
        </div>

        <div className="bg-slate-50 rounded-2xl p-6 text-left space-y-4">
          <div className="flex items-start gap-3">
            <div className="mt-1 p-1 bg-white rounded-lg shadow-sm">
              <Mail size={14} className="text-slate-400" />
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Check your inbox for regular updates and any additional information requests.
            </p>
          </div>
        </div>

        <div className="pt-4 flex flex-col gap-3">
          <button 
            onClick={() => window.location.reload()}
            className="w-full bg-indigo-600 text-white rounded-2xl py-4 font-black uppercase tracking-[0.2em] shadow-lg shadow-indigo-100 hover:scale-[1.02] active:scale-95 transition-all"
          >
            Check Status
          </button>
          <button 
            onClick={() => signOut()}
            className="w-full bg-white text-slate-400 rounded-2xl py-4 font-black uppercase tracking-[0.2em] hover:text-slate-600 transition-all flex items-center justify-center gap-2"
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </motion.div>
    </div>
  );
};
