import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { db } from '../lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, User, Phone, Building2, Target, Layers, Wallet, Info, ArrowRight, CheckCircle2, Fingerprint, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { AadharKycLive } from './AadharKycLive';

import { getCurrencySymbol } from '../lib/utils';

export const InvestorOnboarding = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const currencySymbol = getCurrencySymbol();

  const [formData, setFormData] = useState({
    panName: '',
    aadhar: '',
    panCard: '',
    phone: '',
    companyName: '',
    investmentSectors: [] as string[],
    preferredStages: [] as string[],
    ticketSize: '',
    additionalInfo: ''
  });

  const [aadharVerified, setAadharVerified] = useState(false);
  const [showLiveKyc, setShowLiveKyc] = useState(false);

  // Pre-populate data if investor profile already exists
  React.useEffect(() => {
    if (profile) {
      setFormData({
        panName: profile.panName || profile.displayName || '',
        aadhar: profile.aadhar || '',
        panCard: profile.panCard || '',
        phone: profile.phone || '',
        companyName: profile.companyName || '',
        investmentSectors: profile.investmentSectors || [],
        preferredStages: profile.preferredStages || [],
        ticketSize: profile.ticketSize || '',
        additionalInfo: profile.additionalInfo || ''
      });
      if (profile.aadharVerified) {
        setAadharVerified(true);
      }
    }
  }, [profile]);

  const sectors = ['AI/ML', 'Fintech', 'SaaS', 'HealthTech', 'E-commerce', 'CleanTech', 'Web3', 'Consumer', 'Other'];
  const stages = ['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C+'];

  const handleToggle = (list: string[], item: string, key: 'investmentSectors' | 'preferredStages') => {
    const newList = list.includes(item)
      ? list.filter(i => i !== item)
      : [...list, item];
    setFormData({ ...formData, [key]: newList });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!aadharVerified) {
      toast.error("Aadhaar KYC verification is required to proceed.");
      return;
    }
    
    setLoading(true);
    try {
      const userRef = doc(db, 'investors', user.uid);
      await updateDoc(userRef, {
        ...formData,
        aadharVerified: true,
        aadharVerifiedAt: new Date(),
        onboarded: true,
        aadharKycRequested: false,
        approvalStatus: 'pending',
        updatedAt: new Date()
      });
      toast.success("Onboarding completed!");
      navigate('/dashboard');
    } catch (error: any) {
      toast.error(error.message || "Failed to save profile");
    } finally {
      setLoading(false);
    }
  };

  if (profile?.onboarded && !profile?.aadharKycRequested) {
    return <div className="p-10 text-center font-black uppercase tracking-widest text-slate-300">ALREADY_ONBOARDED</div>;
  }

  return (
    <div className="max-w-2xl mx-auto py-12 text-slate-900 leading-normal">
      {profile?.aadharKycRequested && (
        <div className="mb-8 p-6 bg-amber-500/10 border border-amber-500/20 text-amber-900 rounded-[2rem] flex items-start gap-4 shadow-sm">
          <ShieldAlert size={24} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <h4 className="font-black text-sm tracking-tight text-amber-800 uppercase">Interactive Aadhaar Verification Requested</h4>
            <p className="text-xs text-amber-700/90 leading-relaxed font-semibold">
              An administrator has manually requested manual KYC verification/re-verification for your investor footprint on the platform. Please complete the interactive Aadhaar KYC wizard below to restore active compliant standing.
            </p>
          </div>
        </div>
      )}
      {showLiveKyc && (
        <AadharKycLive
          expectedName={formData.panName}
          expectedEmail={user?.email || ''}
          onCancel={() => setShowLiveKyc(false)}
          onComplete={(data) => {
            setAadharVerified(true);
            setFormData(prev => ({
              ...prev,
              aadhar: data.aadharNum,
              panName: prev.panName || data.name
            }));
            setShowLiveKyc(false);
          }}
        />
      )}
      <div className="mb-12">
        <h1 className="text-4xl font-black text-slate-900 mb-2 tracking-tighter">Investor Onboarding</h1>
        <p className="text-slate-500 font-medium tracking-tight">Please complete your profile to access premium dealflow.</p>
      </div>

      {/* Progress Bar */}
      <div className="flex gap-2 mb-12">
        {[1, 2, 3].map((s) => (
          <div 
            key={s} 
            className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${step >= s ? 'bg-indigo-600' : 'bg-slate-200'}`} 
          />
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div 
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                    <User size={12} /> Full Name (As on PAN)
                  </label>
                  <input
                    required
                    type="text"
                    value={formData.panName}
                    onChange={e => setFormData({...formData, panName: e.target.value})}
                    className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium"
                    placeholder="John Doe"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                    <Phone size={12} /> Phone Number
                  </label>
                  <input
                    required
                    type="tel"
                    value={formData.phone}
                    onChange={e => setFormData({...formData, phone: e.target.value})}
                    className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium"
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                    <Shield size={12} /> PAN Card Number
                  </label>
                  <input
                    required
                    type="text"
                    value={formData.panCard}
                    onChange={e => setFormData({...formData, panCard: e.target.value.toUpperCase()})}
                    className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium uppercase"
                    placeholder="ABCDE1234F"
                    maxLength={10}
                  />
                </div>

                <div className="space-y-4 md:col-span-2 mt-2">
                  {/* Live Aadhaar OTP eKYC Card */}
                  <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl relative overflow-hidden shadow-xl text-left">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 mb-4 gap-4">
                      <div className="space-y-1 z-10 text-left">
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] font-black uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2.5 py-1 rounded-md tracking-widest">
                            REQUIRED
                          </span>
                          {aadharVerified && (
                            <span className="text-[8px] font-black uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-md tracking-widest flex items-center gap-1">
                              <CheckCircle2 size={10} /> VERIFIED
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-black text-white uppercase tracking-tight flex items-center gap-2 mt-1">
                          <Fingerprint size={16} className={`${aadharVerified ? 'text-emerald-400' : 'text-cyan-400 animate-pulse'}`} />
                          Aadhaar OTP Identity Verification
                        </h4>
                        <p className="text-[10px] text-slate-400 font-medium leading-relaxed max-w-md">
                          UIDAI sends a one-time password to your Aadhaar-registered mobile. A liveness selfie is then matched against your government record. No documents to upload — identity confirmed directly from the source.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLiveKyc(true)}
                      disabled={aadharVerified}
                      className={`w-full py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
                        aadharVerified
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg'
                      }`}
                    >
                      {aadharVerified
                        ? <><CheckCircle2 size={14} /> Identity Verified via Didit / UIDAI</>
                        : <><Shield size={14} /> Start Aadhaar OTP Verification</>
                      }
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                  <Building2 size={12} /> Company / Fund Name
                </label>
                <input
                  type="text"
                  value={formData.companyName}
                  onChange={e => setFormData({...formData, companyName: e.target.value})}
                  className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium"
                  placeholder="Acme Ventures"
                />
              </div>

              <button 
                type="button"
                onClick={() => {
                  if (!aadharVerified) {
                    toast.error("Please verify your Aadhaar Card identity to proceed.");
                    return;
                  }
                  setStep(2);
                }}
                className={`w-full py-5 font-black uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 group rounded-2xl ${
                  aadharVerified 
                    ? 'bg-indigo-600 text-white shadow-indigo-100 hover:shadow-indigo-200 hover:scale-[1.01]' 
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                Next Step
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div 
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="space-y-4">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                  <Target size={12} /> Investment Sectors
                </label>
                <div className="flex flex-wrap gap-3">
                  {sectors.map(sector => (
                    <button
                      key={sector}
                      type="button"
                      onClick={() => handleToggle(formData.investmentSectors, sector, 'investmentSectors')}
                      className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest border-2 transition-all ${
                        formData.investmentSectors.includes(sector)
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-100 text-slate-400 hover:border-slate-200'
                      }`}
                    >
                      {sector}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                  <Layers size={12} /> Preferred Stages
                </label>
                <div className="flex flex-wrap gap-3">
                  {stages.map(stage => (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => handleToggle(formData.preferredStages, stage, 'preferredStages')}
                      className={`px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest border-2 transition-all ${
                        formData.preferredStages.includes(stage)
                          ? 'bg-rose-500 border-rose-500 text-white'
                          : 'border-slate-100 text-slate-400 hover:border-slate-200'
                      }`}
                    >
                      {stage}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-1/3 bg-slate-100 text-slate-600 rounded-2xl py-5 font-black uppercase tracking-[0.2em] transition-all"
                >
                  Back
                </button>
                <button 
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 bg-indigo-600 text-white rounded-2xl py-5 font-black uppercase tracking-[0.2em] shadow-xl shadow-indigo-100 hover:shadow-indigo-200 transition-all flex items-center justify-center gap-3"
                >
                  Next Step
                  <ArrowRight size={18} />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div 
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                  <Wallet size={12} /> Average Ticket Size
                </label>
                <select
                  required
                  value={formData.ticketSize}
                  onChange={e => setFormData({...formData, ticketSize: e.target.value})}
                  className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium appearance-none"
                >
                  <option value="">Select Range</option>
                  <option value={`${currencySymbol}1k - ${currencySymbol}5k`}>{currencySymbol}1k - {currencySymbol}5k</option>
                  <option value={`${currencySymbol}5k - ${currencySymbol}25k`}>{currencySymbol}5k - {currencySymbol}25k</option>
                  <option value={`${currencySymbol}25k - ${currencySymbol}100k`}>{currencySymbol}25k - {currencySymbol}100k</option>
                  <option value={`${currencySymbol}100k - ${currencySymbol}500k`}>{currencySymbol}100k - {currencySymbol}500k</option>
                  <option value={`${currencySymbol}500k+`}>{currencySymbol}500k+</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-2">
                  <Info size={12} /> Additional Details
                </label>
                <textarea
                  value={formData.additionalInfo}
                  onChange={e => setFormData({...formData, additionalInfo: e.target.value})}
                  rows={4}
                  className="w-full bg-white border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-indigo-500 outline-none transition-all font-medium"
                  placeholder="Investment thesis, notable portfolio companies, or anything else..."
                />
              </div>

              <div className="flex gap-4">
                <button 
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-1/3 bg-slate-100 text-slate-600 rounded-2xl py-5 font-black uppercase tracking-[0.2em] transition-all"
                >
                  Back
                </button>
                <button 
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-indigo-600 text-white rounded-2xl py-5 font-black uppercase tracking-[0.2em] shadow-xl shadow-indigo-100 hover:shadow-indigo-200 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Complete Signup'}
                  <CheckCircle2 size={18} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </div>
  );
};
