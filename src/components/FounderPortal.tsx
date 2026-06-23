import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { collection, addDoc, query, where, getDocs, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { Plus, Building2, DollarSign, Calendar, ArrowRight, Trash2, Upload, FileText, X, Settings, HelpCircle, AlertCircle, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { formatCurrency, getCurrencySymbol } from '../lib/utils';

export const FounderPortal = () => {
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const [startups, setStartups] = useState<any[]>([]);
  const [dealsMap, setDealsMap] = useState<Record<string, any>>({});
  const [showAddStartup, setShowAddStartup] = useState(false);
  const [showAddDeal, setShowAddDeal] = useState(false);
  const [selectedStartupId, setSelectedStartupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [dataRequests, setDataRequests] = useState<any[]>([]);

  // Form states
  const [startupForm, setStartupForm] = useState({ 
    name: '', 
    summary: '', 
    pitch: '', 
    website: '', 
    industry: '',
    marketSize: '',
    fundingStage: '',
    businessModel: '',
    logoUrl: '',
    socialLinks: { linkedin: '', twitter: '', github: '' },
    founders: [] as any[],
    docs: [] as any[],
    aiSummary: ''
  });
  const [dealForm, setDealForm] = useState({ targetAmount: '', minTicket: '', deadline: '' });
  const [editingStartupId, setEditingStartupId] = useState<string | null>(null);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);

  const fetchMyData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const q = query(collection(db, 'startups'), where('creatorId', '==', user.uid));
      const snap = await getDocs(q);
      const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setStartups(items);

      // Fetch deals for these startups
      if (items.length > 0) {
        const dealQuery = query(
          collection(db, 'deals'), 
          where('creatorId', '==', user.uid),
          where('startupId', 'in', items.map(s => s.id))
        );
        const dealSnap = await getDocs(dealQuery);
        const newDealsMap: Record<string, any> = {};
        dealSnap.docs.forEach(d => {
          const data = d.data();
          newDealsMap[data.startupId] = { id: d.id, ...data };
        });
        setDealsMap(newDealsMap);

        // Fetch pending data requests
        const requestQuery = query(
          collection(db, 'dataRequests'),
          where('startupId', 'in', items.map(s => s.id)),
          where('status', '==', 'pending')
        );
        const requestSnap = await getDocs(requestQuery);
        setDataRequests(requestSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'deals_listing');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMyData(); }, [user]);

  const resetStartupForm = () => {
    setStartupForm({
      name: '', summary: '', pitch: '', website: '', industry: '',
      marketSize: '', fundingStage: '', businessModel: '', logoUrl: '',
      socialLinks: { linkedin: '', twitter: '', github: '' },
      founders: [], docs: [], aiSummary: ''
    });
    setEditingStartupId(null);
  };

  const handleEditStartup = (startup: any) => {
    setStartupForm({
      name: startup.name || '',
      summary: startup.summary || '',
      pitch: startup.pitch || '',
      website: startup.website || '',
      industry: startup.industry || '',
      marketSize: startup.marketSize || '',
      fundingStage: startup.fundingStage || '',
      businessModel: startup.businessModel || '',
      logoUrl: startup.logoUrl || '',
      socialLinks: startup.socialLinks || { linkedin: '', twitter: '', github: '' },
      founders: startup.founders || [],
      docs: startup.docs || [],
      aiSummary: startup.aiSummary || ''
    });
    setEditingStartupId(startup.id);
    setShowAddStartup(true);
  };

  const handleAIOverview = async () => {
    if (!startupForm.name || !startupForm.pitch) {
      toast.error("Please fill Name and Pitch first");
      return;
    }
    try {
      setIsGeneratingAI(true);
      const { generateStartupOverview } = await import('../services/geminiService');
      const summary = await generateStartupOverview(startupForm.name, startupForm.summary, startupForm.pitch);
      setStartupForm({ ...startupForm, aiSummary: summary });
      toast.success("AI Summary Generated!");
    } catch (error) {
      toast.error("Failed to generate AI summary");
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleEnrich = async () => {
    if (!startupForm.name && !startupForm.website) {
      toast.error("Please provide at least a Company Name or Website");
      return;
    }
    try {
      setIsEnriching(true);
      const { enrichStartupData } = await import('../services/geminiService');
      const enriched = await enrichStartupData(startupForm.name, startupForm.website, startupForm.pitch);
      
      setStartupForm(prev => ({
        ...prev,
        industry: enriched.industry || prev.industry,
        marketSize: enriched.marketSize || prev.marketSize,
        businessModel: enriched.businessModel || prev.businessModel,
        summary: enriched.summary || prev.summary,
        website: enriched.officialWebsite || prev.website,
        socialLinks: {
          ...prev.socialLinks,
          linkedin: enriched.companyLinkedin || prev.socialLinks.linkedin
        },
        founders: enriched.founders && enriched.founders.length > 0 ? enriched.founders : prev.founders
      }));
      
      toast.success("Profile enriched with market data!");
    } catch (error) {
      toast.error("Failed to enrich data. Try again with more info.");
    } finally {
      setIsEnriching(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'logo' | 'doc', docIdx?: number) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_SIZE_MB = 2058;
    const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

    // Direct upload limit for institutional workflows
    if (file.size > MAX_SIZE_BYTES) {
      toast.error(`File exceeds high-performance limit of ${MAX_SIZE_MB}MB.`);
      return;
    }

    // Safety warning for database-direct storage
    // Firestore has a 1MB limit per document. Base64 encoding adds ~33% overhead.
    if (file.size > 700 * 1024) {
      toast.error("Large files (>700KB) should be provided via Link for maximum database performance.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      if (type === 'logo') {
        setStartupForm(prev => ({ ...prev, logoUrl: base64String }));
      } else if (type === 'doc' && docIdx !== undefined) {
        setStartupForm(prev => {
          const newDocs = [...prev.docs];
          newDocs[docIdx] = { 
            ...newDocs[docIdx], 
            url: base64String, 
            title: newDocs[docIdx].title || file.name,
            isDirect: true 
          };
          return { ...prev, docs: newDocs };
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddStartup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      if (editingStartupId) {
        const { updateDoc, doc } = await import('firebase/firestore');
        await updateDoc(doc(db, 'startups', editingStartupId), {
          ...startupForm,
          updatedAt: serverTimestamp(),
        });
        toast.success('Startup updated!');
      } else {
        await addDoc(collection(db, 'startups'), {
          ...startupForm,
          creatorId: user.uid,
          createdAt: serverTimestamp(),
        });
        
        // Add 'founder' role to user profile if not present
        const userRef = doc(db, 'investors', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const roles = userSnap.data().roles || [];
          if (!roles.includes('founder')) {
            const { updateDoc } = await import('firebase/firestore');
            await updateDoc(userRef, {
              roles: [...roles, 'founder']
            });
          }
        }
        
        toast.success('Startup created!');
      }
      setShowAddStartup(false);
      resetStartupForm();
      fetchMyData();
    } catch (error) {
      toast.error('Failed to save startup');
    }
  };

  const handleAddDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStartupId) return;
    try {
      const dealDoc = await addDoc(collection(db, 'deals'), {
        startupId: selectedStartupId,
        creatorId: user.uid,
        targetAmount: Number(dealForm.targetAmount),
        minTicket: Number(dealForm.minTicket),
        deadline: dealForm.deadline,
        status: 'open',
        isApproved: false,
        totalSoftCommitted: 0,
        createdAt: serverTimestamp(),
      });

      // Find the startup name for the notification
      const startup = startups.find(s => s.id === selectedStartupId);
      
      // Notify Admin
      fetch('/api/notify-deal-created', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          founderName: user.displayName || user.email,
          startupName: startup?.name || 'A new startup',
          dealId: dealDoc.id
        })
      }).catch(err => console.error("Notification failed:", err));

      toast.success('Funding deal opened! Pending admin approval.');
      setShowAddDeal(false);
      fetchMyData();
    } catch (error) {
      toast.error('Failed to open deal');
    }
  };

  const handleResolveRequest = async (requestId: string) => {
    try {
      const { updateDoc, doc } = await import('firebase/firestore');
      await updateDoc(doc(db, 'dataRequests', requestId), {
        status: 'completed',
        resolvedAt: serverTimestamp()
      });
      toast.success('Action item resolved');
      setDataRequests(prev => prev.filter(r => r.id !== requestId));
    } catch (error) {
      toast.error('Failed to resolve request');
    }
  };

  return (
    <div className="space-y-10">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-slate-900">Founder Portal</h1>
          <p className="text-slate-500 font-medium leading-relaxed">Manage your listings and aggregate institutional demand.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => setShowAddStartup(true)}
            className="button-primary flex items-center gap-2"
          >
            <Plus size={16} /> List Startup
          </button>
        </div>
      </div>

      {dataRequests.length > 0 && (
        <section className="bg-amber-50 border-2 border-amber-200 rounded-[2rem] p-8 overflow-hidden relative">
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-32 h-32 bg-amber-200 rounded-full blur-[60px] opacity-20" />
          <div className="relative">
            <div className="flex items-center gap-3 mb-6 text-amber-900">
              <AlertCircle className="text-amber-600" />
              <h2 className="text-xl font-bold uppercase tracking-tight">Outstanding Actions Required</h2>
            </div>
            <div className="space-y-4">
              {dataRequests.map((req) => {
                const startup = startups.find(s => s.id === req.startupId);
                return (
                  <motion.div 
                    key={req.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="bg-white border border-amber-100 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase text-amber-600">{startup?.name || 'Your Startup'}</span>
                        <span className="text-[10px] text-slate-300">•</span>
                        <span className="text-[10px] font-bold text-slate-400">Requested by {req.requesterName}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-700">"{req.description}"</p>
                    </div>
                    <div className="flex gap-3">
                      <button 
                        onClick={() => {
                          const startup = startups.find(s => s.id === req.startupId);
                          if (startup) handleEditStartup(startup);
                        }}
                        className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-indigo-600 transition-colors"
                      >
                        Update Profile
                      </button>
                      <button 
                        onClick={() => handleResolveRequest(req.id)}
                        className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200 transition-all flex items-center gap-2"
                      >
                        <CheckCircle size={14} /> Mark Resolved
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {startups.map((startup) => (
          <motion.div 
            key={startup.id}
            layoutId={startup.id}
            className="card-polish p-8 group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 p-4 flex gap-2">
               <button 
                onClick={() => handleEditStartup(startup)}
                className="text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-indigo-600 underline underline-offset-4"
              >
                Edit
              </button>
              {dealsMap[startup.id] ? (
                <Link 
                  to={`/deals/${dealsMap[startup.id].id}`}
                  className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 hover:text-indigo-700 underline underline-offset-4 flex items-center gap-1"
                >
                  Manage Raise <ArrowRight size={10} />
                </Link>
              ) : (
                <button 
                  onClick={() => {
                    setSelectedStartupId(startup.id);
                    setShowAddDeal(true);
                  }}
                  className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 hover:text-indigo-700 underline underline-offset-4"
                >
                  Capital Call
                </button>
              )}
            </div>

            <div className="flex justify-between items-start mb-6">
              {startup.logoUrl ? (
                <img 
                  src={startup.logoUrl} 
                  alt={startup.name} 
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain bg-white rounded-xl border border-slate-200 shadow-sm"
                />
              ) : (
                <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-xl border border-slate-200 shadow-sm text-slate-200">
                  <Building2 size={32} />
                </div>
              )}
              {dealsMap[startup.id] && (
                <div className="flex flex-col items-end gap-2">
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-tighter ${
                    dealsMap[startup.id].isApproved 
                      ? 'bg-emerald-50 text-emerald-600' 
                      : 'bg-amber-50 text-amber-600'
                  }`}>
                    {dealsMap[startup.id].isApproved ? 'Approved' : 'Pending Approval'}
                  </span>
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-tighter ${
                    dealsMap[startup.id].status === 'open' 
                      ? 'bg-indigo-50 text-indigo-600' 
                      : 'bg-slate-100 text-slate-500'
                  }`}>
                    {dealsMap[startup.id].status}
                  </span>
                </div>
              )}
            </div>
            <h3 className="font-bold text-lg mb-1 text-slate-800">{startup.name}</h3>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-4 border-b border-slate-50 pb-2">{startup.industry}</p>
            <p className="text-sm text-slate-500 line-clamp-2 mb-6 font-medium leading-relaxed">{startup.summary}</p>
            
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 tracking-widest uppercase">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              Operational Platform
            </div>
          </motion.div>
        ))}
      </div>

      {loading && startups.length === 0 && <div className="text-center py-20 text-gray-400 font-mono">FETCHING_YOUR_ENTITIES...</div>}
      {!loading && startups.length === 0 && (
        <div className="bg-white border-2 border-dashed border-gray-200 rounded-3xl py-20 text-center">
          <Building2 className="mx-auto w-12 h-12 text-gray-300 mb-4" />
          <h2 className="text-xl font-bold mb-2">No startups listed yet</h2>
          <p className="text-gray-500 mb-6">List your startup to start raising from our angel network.</p>
          <button 
             onClick={() => setShowAddStartup(true)}
             className="bg-black text-white px-6 py-3 rounded-full font-bold inline-flex items-center gap-2"
          >
            <Plus size={18} /> Add Your First Startup
          </button>
        </div>
      )}

      {/* MODALS */}
      <AnimatePresence>
        {showAddStartup && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl w-full max-w-2xl p-8 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold">{editingStartupId ? 'Edit Startup' : 'List Startup'}</h2>
                <button
                  type="button"
                  onClick={handleEnrich}
                  disabled={isEnriching}
                  className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-100 transition-colors disabled:opacity-50"
                >
                  <Plus size={14} className={isEnriching ? "animate-spin" : ""} />
                  {isEnriching ? 'Searching...' : 'Smart Fill Profile'}
                </button>
              </div>
              <div className="mb-8 flex items-center gap-6 p-6 bg-slate-50 border border-slate-100 rounded-3xl">
                <div className="relative group/logo">
                  {startupForm.logoUrl ? (
                    <img 
                      src={startupForm.logoUrl} 
                      alt="Logo" 
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-2xl object-contain bg-white border-2 border-white shadow-xl" 
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-2xl bg-slate-200 flex flex-col items-center justify-center text-slate-400">
                      <Upload size={24} className="mb-1" />
                      <span className="text-[10px] font-bold">LOGO</span>
                    </div>
                  )}
                  <input 
                    type="file" 
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'logo')}
                    className="absolute inset-0 opacity-0 cursor-pointer" 
                  />
                  {startupForm.logoUrl && (
                    <button 
                      type="button"
                      onClick={() => setStartupForm({...startupForm, logoUrl: ''})}
                      className="absolute -top-2 -right-2 bg-white border border-slate-200 rounded-full p-1 text-slate-400 hover:text-red-500 shadow-sm"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 mb-1">Brand Identity</h4>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-[200px]">Uppercase your brand with a high-resolution logo (Max 500KB).</p>
                </div>
              </div>
              <form onSubmit={handleAddStartup} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Company Name</label>
                    <input 
                      required 
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                      value={startupForm.name} 
                      onChange={e => setStartupForm({...startupForm, name: e.target.value})}
                      onBlur={() => {
                        if (startupForm.name && !startupForm.summary && !isEnriching) {
                          handleEnrich();
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Industry</label>
                    <select 
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                      value={startupForm.industry} 
                      onChange={e => setStartupForm({...startupForm, industry: e.target.value})}
                    >
                      <option value="">Select Industry</option>
                      {['AI/ML', 'Fintech', 'SaaS', 'HealthTech', 'E-commerce', 'CleanTech', 'Web3', 'Other'].map(i => (
                        <option key={i} value={i}>{i}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Funding Stage</label>
                    <select 
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                      value={startupForm.fundingStage} 
                      onChange={e => setStartupForm({...startupForm, fundingStage: e.target.value})}
                    >
                      <option value="">Select Stage</option>
                      {['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C+'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Website</label>
                    <input 
                      placeholder="https://"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                      value={startupForm.website} 
                      onChange={e => setStartupForm({...startupForm, website: e.target.value})}
                      onBlur={() => {
                        if (startupForm.website && !startupForm.summary && !isEnriching) {
                          handleEnrich();
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Market Size (TAM)</label>
                    <select 
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                      value={startupForm.marketSize} 
                      onChange={e => setStartupForm({...startupForm, marketSize: e.target.value})}
                    >
                      <option value="">Select Market Size</option>
                      {[`< ${getCurrencySymbol()}100M`, `${getCurrencySymbol()}100M - ${getCurrencySymbol()}1B`, `${getCurrencySymbol()}1B - ${getCurrencySymbol()}10B`, `${getCurrencySymbol()}10B+`].map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Business Model</label>
                  <input 
                    placeholder="e.g. B2B SaaS, Transactional commission"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                    value={startupForm.businessModel} 
                    onChange={e => setStartupForm({...startupForm, businessModel: e.target.value})}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">One-Line Summary</label>
                  <input 
                    required 
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none"
                    value={startupForm.summary} 
                    onChange={e => setStartupForm({...startupForm, summary: e.target.value})}
                    placeholder="Briefly describe what you do"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Company Socials</label>
                  <div className="grid grid-cols-2 gap-4">
                    <input 
                      placeholder="LinkedIn URL"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 text-sm"
                      value={startupForm.socialLinks.linkedin} 
                      onChange={e => setStartupForm({...startupForm, socialLinks: {...startupForm.socialLinks, linkedin: e.target.value}})}
                    />
                    <input 
                      placeholder="Twitter URL"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2 text-sm"
                      value={startupForm.socialLinks.twitter} 
                      onChange={e => setStartupForm({...startupForm, socialLinks: {...startupForm.socialLinks, twitter: e.target.value}})}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Full Pitch</label>
                  <textarea 
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 h-32 focus:outline-none text-sm"
                    value={startupForm.pitch} 
                    onChange={e => setStartupForm({...startupForm, pitch: e.target.value})}
                  />
                </div>

                <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
                  <div className="flex justify-between items-center mb-4">
                    <label className="text-xs font-bold uppercase text-indigo-400 tracking-widest">AI Performance Overview</label>
                    <button 
                      type="button"
                      onClick={handleAIOverview}
                      disabled={isGeneratingAI}
                      className="bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {isGeneratingAI ? 'Generating...' : 'Generate with Gemini'}
                    </button>
                  </div>
                  <textarea 
                    placeholder="Generates a professional summary for investors..."
                    className="w-full bg-white/50 border border-indigo-200 rounded-xl px-4 py-3 h-24 text-sm focus:outline-none italic"
                    value={startupForm.aiSummary}
                    onChange={e => setStartupForm({...startupForm, aiSummary: e.target.value})}
                  />
                </div>

                {/* Founders Section */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-bold uppercase text-gray-400">Founders</label>
                    <button 
                      type="button"
                      onClick={() => setStartupForm({...startupForm, founders: [...startupForm.founders, { name: '', role: '', bio: '', linkedin: '' }]})}
                      className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-1 rounded"
                    >
                      + Add Founder
                    </button>
                  </div>
                  <div className="space-y-3">
                    {startupForm.founders.map((founder, idx) => (
                      <div key={idx} className="p-4 bg-slate-50 border border-slate-100 rounded-xl space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <input 
                            placeholder="Full Name"
                            className="bg-white border rounded-lg px-3 py-2 text-sm"
                            value={founder.name}
                            onChange={e => {
                              const newFounders = [...startupForm.founders];
                              newFounders[idx].name = e.target.value;
                              setStartupForm({...startupForm, founders: newFounders});
                            }}
                          />
                          <input 
                            placeholder="Role (e.g. CEO)"
                            className="bg-white border rounded-lg px-3 py-2 text-sm"
                            value={founder.role}
                            onChange={e => {
                              const newFounders = [...startupForm.founders];
                              newFounders[idx].role = e.target.value;
                              setStartupForm({...startupForm, founders: newFounders});
                            }}
                          />
                        </div>
                        <input 
                          placeholder="LinkedIn Profile URL"
                          className="w-full bg-white border rounded-lg px-3 py-2 text-sm"
                          value={founder.linkedin}
                          onChange={e => {
                            const newFounders = [...startupForm.founders];
                            newFounders[idx].linkedin = e.target.value;
                            setStartupForm({...startupForm, founders: newFounders});
                          }}
                        />
                        <button 
                          type="button"
                          onClick={() => {
                            const newFounders = startupForm.founders.filter((_, i) => i !== idx);
                            setStartupForm({...startupForm, founders: newFounders});
                          }}
                          className="text-[10px] text-red-500 font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Documents Section */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-xs font-bold uppercase text-gray-400">Data Room Documents</label>
                    <button 
                      type="button"
                      onClick={() => setStartupForm({...startupForm, docs: [...startupForm.docs, { title: '', url: '', isDirect: false }]})}
                      className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-1 rounded"
                    >
                      + Add Doc
                    </button>
                  </div>
                  <div className="space-y-3">
                    {startupForm.docs.map((doc, idx) => (
                      <div key={idx} className="p-4 bg-slate-50 border border-slate-100 rounded-2xl space-y-3">
                        <div className="flex gap-3">
                          <input 
                            placeholder="e.g. Financial Model"
                            className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm focus:outline-none"
                            value={doc.title}
                            onChange={e => {
                              const newDocs = [...startupForm.docs];
                              newDocs[idx].title = e.target.value;
                              setStartupForm({...startupForm, docs: newDocs});
                            }}
                          />
                          <button 
                            type="button"
                            onClick={() => {
                              const newDocs = startupForm.docs.filter((_, i) => i !== idx);
                              setStartupForm({...startupForm, docs: newDocs});
                            }}
                            className="text-slate-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                        
                        <div className="flex items-center gap-4">
                          {!doc.url || !doc.isDirect ? (
                            <div className="flex-1 relative h-10 bg-white border border-dashed border-slate-300 rounded-xl flex items-center justify-center text-xs font-bold text-slate-500 hover:bg-slate-50 transition-all">
                              <Upload size={14} className="mr-2" /> {doc.isDirect ? 'Change File' : 'Direct Upload'}
                              <input 
                                type="file" 
                                className="absolute inset-0 opacity-0 cursor-pointer" 
                                onChange={(e) => handleFileUpload(e, 'doc', idx)}
                              />
                            </div>
                          ) : (
                            <div className="flex-1 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center px-4 gap-2">
                              <FileText size={14} className="text-emerald-500" />
                              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest truncate max-w-[150px]">Direct Content Ready</span>
                              <button 
                                type="button" 
                                onClick={() => {
                                  const newDocs = [...startupForm.docs];
                                  newDocs[idx].url = '';
                                  newDocs[idx].isDirect = false;
                                  setStartupForm({...startupForm, docs: newDocs});
                                }}
                                className="ml-auto text-emerald-400 hover:text-red-500"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          )}
                          {!doc.isDirect && (
                            <div className="flex-1">
                              <input 
                                placeholder="Or Paste Link (Drive/Docs)"
                                className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs focus:outline-none"
                                value={doc.url}
                                onChange={e => {
                                  const newDocs = [...startupForm.docs];
                                  newDocs[idx].url = e.target.value;
                                  newDocs[idx].isDirect = false;
                                  setStartupForm({...startupForm, docs: newDocs});
                                }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-6 font-bold pb-4">
                  <button type="submit" className="flex-1 bg-black text-white py-4 rounded-2xl hover:bg-gray-800 transition-all active:scale-95">
                    {editingStartupId ? 'Save Changes' : 'Create Profile'}
                  </button>
                  <button type="button" onClick={() => { setShowAddStartup(false); resetStartupForm(); }} className="flex-1 border border-gray-200 py-4 rounded-2xl hover:bg-gray-50">Cancel</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showAddDeal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl w-full max-w-lg p-8"
            >
              <h2 className="text-2xl font-bold mb-2">Open Funding Round</h2>
              <p className="text-gray-500 mb-6 text-sm">Set your targets and start accepting soft commits.</p>
              <form onSubmit={handleAddDeal} className="space-y-4">
                <div className="relative">
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Target Amount ({getCurrencySymbol()})</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">{getCurrencySymbol()}</span>
                    <input 
                      required 
                      type="number"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-12 pr-4 py-3 focus:outline-none"
                      value={dealForm.targetAmount} 
                      onChange={e => setDealForm({...dealForm, targetAmount: e.target.value})}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Minimum Ticket</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">{getCurrencySymbol()}</span>
                    <input 
                      required 
                      type="number"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-12 pr-4 py-3 focus:outline-none"
                      value={dealForm.minTicket} 
                      onChange={e => setDealForm({...dealForm, minTicket: e.target.value})}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-gray-400 mb-1 block">Deadline</label>
                  <div className="relative">
                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input 
                      required 
                      type="date"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-12 pr-4 py-3 focus:outline-none"
                      value={dealForm.deadline} 
                      onChange={e => setDealForm({...dealForm, deadline: e.target.value})}
                    />
                  </div>
                </div>
                <div className="flex gap-3 pt-4 font-bold">
                  <button type="submit" className="flex-1 bg-black text-white py-4 rounded-2xl hover:bg-gray-800">Launch Round</button>
                  <button type="button" onClick={() => setShowAddDeal(false)} className="flex-1 border border-gray-200 py-4 rounded-2xl hover:bg-gray-50">Cancel</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
