import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Fingerprint,
  ShieldCheck,
  Lock,
  X,
  Check,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getDiditConfig,
  createDiditSession,
  getDiditSessionStatus,
  getDiditLogs,
  DiditLog
} from "../services/diditService";

interface AadharKycLiveProps {
  onComplete: (data: { aadharNum: string; name: string; dob: string; gender: string }) => void;
  onCancel: () => void;
  expectedName?: string;
  expectedEmail?: string;
}

type Stage = 'intro' | 'redirected' | 'success' | 'error' | 'declined';

/**
 * Live Aadhaar OTP eKYC, via Didit's Non-Document Verification (Aadhaar) workflow.
 *
 * This component does NOT simulate anything. It creates a real verification session
 * server-side, sends the investor to Didit's hosted flow (Aadhaar number -> UIDAI OTP
 * consent -> liveness -> face match against UIDAI records), then polls the real
 * session-status endpoint until Didit returns a decision. If the backend isn't
 * configured with a Didit API key, this fails closed with a clear message rather
 * than pretending the investor is verified.
 */
export const AadharKycLive: React.FC<AadharKycLiveProps> = ({ onComplete, onCancel, expectedName, expectedEmail }) => {
  const [stage, setStage] = useState<Stage>('intro');
  const [name, setName] = useState(expectedName || '');
  const [email, setEmail] = useState(expectedEmail || '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [sessionId, setSessionId] = useState<string>('');
  const [hostedUrl, setHostedUrl] = useState<string>('');
  const [pollAttempts, setPollAttempts] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [backendLogs, setBackendLogs] = useState<DiditLog[]>([]);

  const [serverConfig, setServerConfig] = useState<{ isConfigured: boolean; environment: string } | null>(null);
  const [configChecked, setConfigChecked] = useState(false);

  const [verifiedData, setVerifiedData] = useState<{ aadharNum: string; name: string; dob: string; gender: string } | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    getDiditConfig()
      .then((data) => setServerConfig(data))
      .catch(() => setServerConfig({ isConfigured: false, environment: 'unknown' }))
      .finally(() => setConfigChecked(true));
  }, []);

  const refreshLogs = () => {
    getDiditLogs()
      .then((data) => setBackendLogs(data.logs || []))
      .catch(() => {});
  };

  useEffect(() => {
    refreshLogs();
    const iv = setInterval(refreshLogs, 4000);
    return () => clearInterval(iv);
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const startPolling = (id: string) => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const data = await getDiditSessionStatus(id);
        setPollAttempts((n) => n + 1);
        refreshLogs();

        if (data.status === "Approved") {
          stopPolling();
          const result = {
            aadharNum: data.details?.aadhar_number || '',
            name: data.details?.full_name || name,
            dob: data.details?.dob || '',
            gender: 'N/A'
          };
          setVerifiedData(result);
          setStage('success');
          toast.success("Aadhaar identity verified live via Didit/UIDAI.");
        } else if (data.status === "Declined" || data.status === "Kyc Expired") {
          stopPolling();
          setErrorMsg(data.status === "Declined"
            ? "Didit was unable to verify your Aadhaar identity. The verification was declined."
            : "The verification session expired before it was completed.");
          setStage('declined');
        }
        // "Not Started" / "In Progress" / "In Review" -> keep polling silently
      } catch (err: any) {
        // Transient network/API error while polling — keep trying, but don't show a scary
        // error immediately. If it keeps failing the investor can use "Check again" manually.
        console.warn("Didit polling error:", err.message);
      }
    }, 4000);
  };

  const handleStartVerification = async () => {
    if (!name.trim()) {
      toast.error("Please enter your full legal name (as on Aadhaar).");
      return;
    }
    if (!email.includes('@')) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const data = await createDiditSession(email, name, 'aadhaar-kyc');
      setSessionId(data.id);
      setHostedUrl(data.hosted_verification_url);
      setStage('redirected');
      if (data.hosted_verification_url) {
        window.open(data.hosted_verification_url, '_blank', 'noopener,noreferrer');
      }
      startPolling(data.id);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to start Aadhaar verification.");
      setStage('error');
    } finally {
      setLoading(false);
      refreshLogs();
    }
  };

  const handleManualCheck = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const data = await getDiditSessionStatus(sessionId);
      setPollAttempts((n) => n + 1);
      if (data.status === "Approved") {
        stopPolling();
        const result = {
          aadharNum: data.details?.aadhar_number || '',
          name: data.details?.full_name || name,
          dob: data.details?.dob || '',
          gender: 'N/A'
        };
        setVerifiedData(result);
        setStage('success');
      } else if (data.status === "Declined" || data.status === "Kyc Expired") {
        stopPolling();
        setErrorMsg(data.status === "Declined" ? "Verification was declined by Didit." : "The verification session expired.");
        setStage('declined');
      } else {
        toast(`Still in progress (status: ${data.status || 'pending'}). Complete the steps in the verification tab, then check again.`, { icon: '⏳' });
      }
    } catch (err: any) {
      toast.error(err.message || "Could not check verification status yet. Try again in a moment.");
    } finally {
      setLoading(false);
      refreshLogs();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/95 flex items-center justify-center p-4 backdrop-blur-md">
      <motion.div
        id="didit-kyc-container"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="relative max-w-lg w-full bg-slate-950 border border-slate-800 rounded-3xl text-white shadow-2xl overflow-hidden"
      >
        <div className="h-1 bg-gradient-to-r from-indigo-500 via-indigo-600 to-emerald-500" />

        {/* Header bar */}
        <div className="p-6 border-b border-slate-850 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Fingerprint size={18} />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-widest text-slate-100">Aadhaar OTP eKYC</h2>
              <span className="text-[9px] font-mono font-bold text-indigo-400 tracking-wider">LIVE · DIDIT / UIDAI</span>
            </div>
          </div>
          <button
            id="close-kyc-btn"
            type="button"
            onClick={() => { stopPolling(); onCancel(); }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-8">
          <AnimatePresence mode="wait">

            {/* INTRO */}
            {stage === 'intro' && (
              <motion.div
                key="intro"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6"
              >
                {configChecked && serverConfig && !serverConfig.isConfigured && (
                  <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start gap-3">
                    <AlertCircle size={18} className="text-rose-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-rose-300 leading-relaxed">
                      Aadhaar verification isn't configured on this server yet (no Didit API key set).
                      Please contact the platform admin — this step can't be completed until it's set up.
                    </p>
                  </div>
                )}

                <div className="space-y-1 text-center">
                  <ShieldCheck size={28} className="text-indigo-400 mx-auto mb-2" />
                  <h3 className="text-base font-black uppercase tracking-wide text-white">Verify your identity with Aadhaar</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
                    You'll be taken to Didit's secure verification page. There, UIDAI sends a one-time
                    password to your Aadhaar-registered mobile number, followed by a quick liveness selfie
                    matched against your UIDAI record. Nothing is verified locally — Didit confirms your
                    identity directly against government records.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Full Legal Name (as on Aadhaar)</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Karan Sharma"
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Email (used to link this verification to your profile)</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartVerification}
                  disabled={loading || (configChecked && serverConfig ? !serverConfig.isConfigured : false)}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                  {loading ? 'Starting secure session...' : 'Start Aadhaar OTP Verification'}
                </button>
              </motion.div>
            )}

            {/* REDIRECTED / POLLING */}
            {stage === 'redirected' && (
              <motion.div
                key="redirected"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-6 text-center"
              >
                <div className="w-14 h-14 bg-indigo-500/10 border border-indigo-500/20 rounded-full flex items-center justify-center text-indigo-400 mx-auto">
                  <Loader2 size={26} className="animate-spin" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-black uppercase tracking-wide text-white">Complete verification in the new tab</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
                    We opened Didit's secure verification page in a new tab. Enter your Aadhaar number there,
                    enter the OTP UIDAI sends to your registered mobile, and complete the liveness check.
                    This page will update automatically once it's done.
                  </p>
                </div>

                {hostedUrl && (
                  <a
                    href={hostedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-[11px] font-bold text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
                  >
                    Didn't open? Click here to open it again <ExternalLink size={12} />
                  </a>
                )}

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-center gap-2 text-[10px] font-mono text-slate-500">
                    <Loader2 size={12} className="animate-spin" /> Waiting for Didit's decision{pollAttempts > 0 ? ` (checked ${pollAttempts}x)` : ''}...
                  </div>
                  <button
                    type="button"
                    onClick={handleManualCheck}
                    disabled={loading}
                    className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Check again now
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => { stopPolling(); setStage('intro'); }}
                  className="text-[10px] text-slate-500 hover:text-slate-300 font-bold uppercase tracking-wider"
                >
                  Start over
                </button>
              </motion.div>
            )}

            {/* SUCCESS */}
            {stage === 'success' && verifiedData && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-6 text-center"
              >
                <div className="w-14 h-14 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center text-emerald-400 mx-auto">
                  <Check size={28} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-black uppercase tracking-wide text-white">Aadhaar Verified</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
                    Didit confirmed your identity directly against UIDAI records via live Aadhaar OTP and liveness verification.
                  </p>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-left space-y-2.5 font-mono text-[10px]">
                  <div className="flex justify-between border-b border-slate-800 pb-2">
                    <span className="text-slate-500 font-bold tracking-tight">UIDAI VERIFICATION</span>
                    <span className="text-emerald-400 font-bold">APPROVED</span>
                  </div>
                  {verifiedData.name && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Legal Holder Name</span>
                      <span className="text-slate-200 font-bold">{verifiedData.name}</span>
                    </div>
                  )}
                  {verifiedData.aadharNum && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Aadhaar ID</span>
                      <span className="text-slate-200 font-bold">{verifiedData.aadharNum}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Verified At</span>
                    <span className="text-indigo-400">{new Date().toLocaleString()}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onComplete(verifiedData)}
                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest"
                >
                  Confirm and Continue
                </button>
              </motion.div>
            )}

            {/* DECLINED / EXPIRED */}
            {stage === 'declined' && (
              <motion.div
                key="declined"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6 text-center"
              >
                <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 rounded-full flex items-center justify-center text-amber-400 mx-auto">
                  <AlertCircle size={26} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-black uppercase tracking-wide text-white">Verification not completed</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">{errorMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setStage('intro'); setErrorMsg(''); setPollAttempts(0); }}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2"
                >
                  <RefreshCw size={14} /> Try Again
                </button>
              </motion.div>
            )}

            {/* ERROR */}
            {stage === 'error' && (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6 text-center"
              >
                <div className="w-14 h-14 bg-rose-500/10 border border-rose-500/20 rounded-full flex items-center justify-center text-rose-400 mx-auto">
                  <AlertCircle size={26} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-black uppercase tracking-wide text-white">Couldn't start verification</h3>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">{errorMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setStage('intro'); setErrorMsg(''); }}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2"
                >
                  <RefreshCw size={14} /> Try Again
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Diagnostics (real backend request/response log, useful for debugging — not simulated) */}
          <div className="mt-6 border-t border-slate-900 pt-3">
            <button
              type="button"
              onClick={() => setShowDiagnostics((v) => !v)}
              className="flex items-center gap-1.5 text-[9px] font-bold text-slate-600 hover:text-slate-400 uppercase tracking-wider"
            >
              {showDiagnostics ? <ChevronUp size={12} /> : <ChevronDown size={12} />} Diagnostics
            </button>
            {showDiagnostics && (
              <div className="mt-2 max-h-32 overflow-y-auto font-mono text-[8.5px] text-slate-500 space-y-1 bg-slate-900/50 rounded-xl p-3">
                {backendLogs.length === 0 && <div>No backend activity yet.</div>}
                {backendLogs.slice(-12).map((log, idx) => (
                  <div key={idx} className="truncate">
                    [{new Date(log.timestamp).toLocaleTimeString()}] [{log.type}] {log.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
