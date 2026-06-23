import React from 'react';
import { motion } from 'motion/react';
import { Rocket, Briefcase, ShieldCheck, ArrowRight, Github, Mail, Lock, User as UserIcon } from 'lucide-react';
import { signInWithGoogle, auth, signUpWithEmail, logInWithEmail, resetPassword } from '../lib/firebase';
import { updateProfile } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import toast from 'react-hot-toast';
import { LogoWithText } from './Logo';

export const Login = ({ isAdminPortal = false }: { isAdminPortal?: boolean }) => {
  const navigate = useNavigate();

  const { user, loading: authLoading } = useAuth();
  const [isLoggingIn, setIsLoggingIn] = React.useState(false);
  const [targetPath, setTargetPath] = React.useState<string | null>(null);
  const [showEmailAuth, setShowEmailAuth] = React.useState(false);
  const [isRegistering, setIsRegistering] = React.useState(false);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [selectedRole, setSelectedRole] = React.useState<'founder' | 'investor'>('investor');
  const [showForgotPassword, setShowForgotPassword] = React.useState(false);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error("Please enter your email address first.");
      return;
    }
    try {
      setIsLoggingIn(true);
      await resetPassword(email);
      toast.success("Password reset email sent!");
      setShowForgotPassword(false);
    } catch (error: any) {
      toast.error(error.message || "Failed to send reset email");
    } finally {
      setIsLoggingIn(false);
    }
  };

  React.useEffect(() => {
    if (user && !authLoading) {
      if (isAdminPortal) {
        navigate('/admin');
      } else {
        navigate(targetPath || (selectedRole === 'founder' ? '/founder' : '/dashboard'));
      }
    }
  }, [user, authLoading, navigate, targetPath, isAdminPortal, selectedRole]);

  const handleInstantDemo = async (demoEmail: string, demoRole: 'investor' | 'founder' | 'admin') => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      localStorage.setItem('pending_role', demoRole);
      let userCredential;
      try {
        userCredential = await logInWithEmail(demoEmail, "password123");
        toast.success(`Authenticated successfully as ${demoRole}!`);
      } catch (e: any) {
        if (e.code === 'auth/invalid-credential' || e.code === 'auth/user-not-found' || e.code === 'auth/invalid-email') {
          userCredential = await signUpWithEmail(demoEmail, "password123");
          await updateProfile(userCredential.user, { 
            displayName: demoRole === 'admin' ? 'Enlighten Super Admin' : demoRole === 'founder' ? 'Founder Demo User' : 'Investor Demo User' 
          });
          toast.success(`Auto-registered sandbox account as ${demoRole}!`);
        } else {
          throw e;
        }
      }
      
      if (demoRole === 'admin') {
        navigate('/admin');
      } else if (demoRole === 'founder') {
        navigate('/founder');
      } else {
        navigate('/deals');
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to authenticate demo user.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogin = async (path: string) => {
    if (isLoggingIn || user) return;
    
    try {
      setIsLoggingIn(true);
      setTargetPath(path);
      setSelectedRole(path === '/founder' ? 'founder' : 'investor');
      await signInWithGoogle();
      toast.success("Identity verified");
    } catch (error: any) {
      console.error(error);
      setTargetPath(null);
      if (error?.code === 'auth/popup-blocked') {
        toast.error("Sign-in popup blocked. Please check your browser settings or use 'Sandbox Speedrun' below.");
      } else if (error?.code === 'auth/cancelled-popup-request') {
        // Silent
      } else if (error?.code === 'auth/popup-closed-by-user') {
        toast.error("Sign-in cancelled");
      } else if (error?.code === 'auth/unauthorized-domain') {
        toast.error(`Domain not authorized: ${window.location.hostname}. Please use the "Sandbox Speedrun" instant demo buttons below to test immediately!`, { duration: 8000 });
      } else {
        toast.error(error?.message || "Authentication failed. Please use 'Sandbox Speedrun' email options below.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn || !email || !password) return;
    if (isRegistering && !displayName) {
      toast.error("Please enter your name.");
      return;
    }

    try {
      setIsLoggingIn(true);
      if (isRegistering) {
        // Store selected role in localStorage so AuthContext can pick it up
        localStorage.setItem('pending_role', selectedRole);
        const userCredential = await signUpWithEmail(email, password);
        await updateProfile(userCredential.user, { displayName });
        toast.success("Account created! Please verify your email.", { duration: 6000 });
      } else {
        await logInWithEmail(email, password);
        toast.success("Welcome back!");
      }
    } catch (error: any) {
      console.error(error);
      if (error?.code === 'auth/email-already-in-use') {
        toast.error("Email already in use. Try logging in.");
      } else if (error?.code === 'auth/invalid-credential') {
        toast.error("Invalid email or password.");
      } else if (error?.code === 'auth/weak-password') {
        toast.error("Password should be at least 6 characters.");
      } else {
        toast.error(error?.message || "Authentication failed.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (authLoading) return <div className="flex h-screen items-center justify-center font-mono text-[10px] tracking-widest text-slate-400 uppercase">SYNCHRONIZING_GATEWAY...</div>;

  const loginTypes = isAdminPortal ? [
    {
      id: 'admin',
      title: 'Admin Console',
      description: 'Review pending deals, approve capital calls, and maintain platform integrity with advanced tools.',
      icon: ShieldCheck,
      color: 'bg-slate-900 text-slate-100',
      path: '/admin',
      cta: 'Secure Login'
    }
  ] : [
    {
      id: 'founder',
      title: 'Founder Portal',
      description: 'Register your startup, manage deals, and track soft commits from a centralized dashboard.',
      icon: Rocket,
      color: 'bg-indigo-50 text-indigo-600',
      path: '/founder',
      cta: 'Access Founder Dashboard'
    },
    {
      id: 'investor',
      title: 'Investor Hub',
      description: 'Browse exclusive deals, review data rooms, and make soft commitments to top-tier startups.',
      icon: Briefcase,
      color: 'bg-emerald-50 text-emerald-600',
      path: '/deals',
      cta: 'Explore Deal Flow'
    }
  ];

  return (
    <div className="max-w-6xl mx-auto py-12 md:py-24">
      <div className="text-center mb-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-block px-4 py-1.5 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-[0.2em] mb-4"
        >
          {isAdminPortal ? 'Management Gateway' : 'Secure Gateway'}
        </motion.div>
        <h1 className="text-4xl md:text-6xl font-black tracking-tight text-slate-900 mb-6">
          Log in to <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600">Enlighten Capital</span>
        </h1>
        <p className="text-slate-500 max-w-2xl mx-auto text-lg">
          {isAdminPortal ? 'Administrative authentication required.' : 'Select the interface that matches your role on the platform.'}
        </p>
      </div>

      {/* Sandbox Fast-Pass panel */}
      <div className="max-w-4xl mx-auto mb-12 p-8 bg-indigo-50/70 border border-indigo-100 rounded-[2.5rem] shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-indigo-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-center gap-6 justify-between relative z-10">
          <div className="space-y-2 text-center md:text-left">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-100 text-indigo-700/90 rounded-full text-[9px] font-black uppercase tracking-[0.15em] font-mono leading-none">
              🚀 Sandbox Bypass Fast-Pass
            </span>
            <h3 className="text-xl font-black text-slate-900 tracking-tight">Instant Sandbox Persona Portals</h3>
            <p className="text-xs text-slate-500 font-semibold leading-relaxed max-w-lg">
              Google Auth popups can be blocked in iframe browsers. Click any role tag below to auto-provision and instantly authorize trial database metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <button
              onClick={() => handleInstantDemo('investor@enlightencapital.com', 'investor')}
              disabled={isLoggingIn}
              className="px-5 py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 cursor-pointer shadow-md shadow-emerald-600/10"
            >
              💼 LP Investor
            </button>
            <button
              onClick={() => handleInstantDemo('founder@enlightencapital.com', 'founder')}
              disabled={isLoggingIn}
              className="px-5 py-3.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 cursor-pointer shadow-md shadow-indigo-600/10"
            >
              🚀 Startup Founder
            </button>
            <button
              onClick={() => handleInstantDemo('kins299@gmail.com', 'admin')}
              disabled={isLoggingIn}
              className="px-5 py-3.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-slate-100 border border-slate-700 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 cursor-pointer shadow-md"
            >
              👑 Platform Admin
            </button>
          </div>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${isAdminPortal ? 'max-w-md mx-auto' : 'md:grid-cols-2 max-w-4xl mx-auto'} gap-8 mb-12`}>
        {loginTypes.map((type, idx) => (
          <motion.div
            key={type.id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.1 }}
            className="group relative"
          >
            <div className="h-full bg-white border border-slate-200 rounded-[2.5rem] p-10 flex flex-col transition-all duration-300 hover:border-indigo-400 hover:shadow-2xl hover:shadow-indigo-100 group-hover:-translate-y-2">
              <div className={`w-16 h-16 rounded-3xl ${type.color} flex items-center justify-center mb-8 shadow-sm group-hover:scale-110 transition-transform duration-500`}>
                <type.icon size={32} />
              </div>
              
              <h2 className="text-2xl font-bold text-slate-900 mb-4">{type.title}</h2>
              <p className="text-slate-500 text-sm leading-relaxed mb-12 flex-grow">
                {type.description}
              </p>

              <button
                onClick={() => handleGoogleLogin(type.path)}
                disabled={isLoggingIn}
                className="w-full flex items-center justify-between px-6 py-4 bg-slate-50 text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all group/btn disabled:opacity-50"
              >
                <span>{isLoggingIn ? 'Redirecting...' : type.cta}</span>
                <ArrowRight size={16} className="group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="max-w-md mx-auto">
        {!showEmailAuth ? (
          <div className="text-center">
            <button
              onClick={() => setShowEmailAuth(true)}
              className="text-xs font-bold text-slate-400 uppercase tracking-widest hover:text-indigo-600 transition-colors flex items-center justify-center gap-2 mx-auto"
            >
              <Mail size={14} />
              Continue with Email instead
            </button>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white border border-slate-200 rounded-[2rem] p-8 shadow-xl shadow-slate-100"
          >
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-xl font-bold text-slate-900">
                {isRegistering ? 'Create Account' : 'Sign In'}
              </h3>
              <button
                onClick={() => setShowEmailAuth(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-4">
              {isRegistering && (
                <div className="flex gap-2 p-1 bg-slate-50 rounded-xl mb-6">
                  <button
                    type="button"
                    onClick={() => setSelectedRole('investor')}
                    className={`flex-1 py-2 px-3 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${selectedRole === 'investor' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    Investor
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRole('founder')}
                    className={`flex-1 py-2 px-3 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${selectedRole === 'founder' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    Founder
                  </button>
                </div>
              )}
              {isRegistering && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                >
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Full Name</label>
                  <div className="relative">
                    <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      type="text"
                      required={isRegistering}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      placeholder="John Doe"
                    />
                  </div>
                </motion.div>
              )}
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    placeholder="name@company.com"
                  />
                </div>
              </div>
              {!showForgotPassword && (
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      type="password"
                      required={!showForgotPassword}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                      placeholder="••••••••"
                    />
                  </div>
                  {!isRegistering && (
                    <div className="flex justify-end p-1">
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword(!showForgotPassword)}
                        className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-indigo-600 transition-colors"
                      >
                        {showForgotPassword ? 'Back to Login' : 'Forgot Password?'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {showForgotPassword && (
                <div className="text-center p-2 mb-4">
                  <p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                    We'll send a password recovery link to your inbox.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(false)}
                    className="mt-4 text-[10px] font-black uppercase tracking-widest text-indigo-600 underline"
                  >
                    Return to authentication
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn}
                onClick={showForgotPassword ? handleForgotPassword : undefined}
                className={`w-full py-4 rounded-2xl font-bold text-sm tracking-widest uppercase transition-all disabled:opacity-50 ${
                  showForgotPassword ? 'bg-slate-900 shadow-xl shadow-slate-200' : 'bg-indigo-600'
                } text-white hover:opacity-90`}
              >
                {isLoggingIn ? 'Processing...' : (
                  showForgotPassword ? 'Send Reset Link' : (isRegistering ? 'Create Account' : 'Sign In')
                )}
              </button>
            </form>

            <div className="mt-6 text-center">
              <button
                onClick={() => setIsRegistering(!isRegistering)}
                className="text-xs font-bold text-slate-500 hover:text-indigo-600 transition-colors"
              >
                {isRegistering ? 'Already have an account? Sign In' : "Don't have an account? Register"}
              </button>
            </div>
          </motion.div>
        )}
      </div>

      <div className="mt-20 pt-10 border-t border-slate-100 text-center">
        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 mb-6 font-mono">Platform Infrastructure</p>
        <LogoWithText />
      </div>
    </div>
  );
};
