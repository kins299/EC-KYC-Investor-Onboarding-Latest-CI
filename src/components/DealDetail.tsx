import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, getDoc, collection, addDoc, serverTimestamp, updateDoc, increment, query, where, getDocs, deleteDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { 
  ArrowLeft, ArrowRight, Building2, Globe, ExternalLink, ShieldAlert, 
  CheckCircle2, DollarSign, Info, Trash2, Settings, FileText, 
  Linkedin, Twitter, Github, Sparkles, User, Target, BarChart3, HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import toast from 'react-hot-toast';
import { formatCurrency, getCurrencySymbol } from '../lib/utils';
import ReactMarkdown from 'react-markdown';

export const DealDetail = () => {
  const { id } = useParams();
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [deal, setDeal] = useState<any>(null);
  const [startup, setStartup] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCommitModal, setShowCommitModal] = useState(false);
  const [commitAmount, setCommitAmount] = useState('');
  const [commitNotes, setCommitNotes] = useState('');
  const [existingCommits, setExistingCommits] = useState<any[]>([]);
  const [allCommits, setAllCommits] = useState<any[]>([]);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestDescription, setRequestDescription] = useState('');
  const [isRequesting, setIsRequesting] = useState(false);
  const [thesis, setThesis] = useState<string | null>(null);
  const [loadingThesis, setLoadingThesis] = useState(false);

  const canManage = isAdmin || isSuperAdmin;

  const fetchData = async () => {
    if (!id || !user) return;
    setLoading(true);
    try {
      const dealSnap = await getDoc(doc(db, 'deals', id));
      if (!dealSnap.exists()) {
        toast.error('Deal not found');
        navigate('/deals');
        return;
      }
      const dealData = dealSnap.data();
      setDeal({ id: dealSnap.id, ...dealData });

      const startupSnap = await getDoc(doc(db, 'startups', dealData.startupId));
      if (startupSnap.exists()) {
        setStartup(startupSnap.data());
      }

      // Check for user's existing commits to this deal
      const commitQuery = query(
        collection(db, 'softCommits'), 
        where('dealId', '==', id),
        where('userId', '==', user.uid)
      );
      const commitSnap = await getDocs(commitQuery);
      setExistingCommits(commitSnap.docs.map(d => ({ id: d.id, ...d.data() })));

      // If admin, fetch all commits for this deal
      if (isAdmin || isSuperAdmin) {
        const allQuery = query(
          collection(db, 'softCommits'),
          where('dealId', '==', id)
        );
        const allSnap = await getDocs(allQuery);
        const commitsData = await Promise.all(allSnap.docs.map(async (d) => {
          const data = d.data();
          const userSnap = await getDoc(doc(db, 'investors', data.userId));
          return { id: d.id, ...data, user: userSnap.data() };
        }));
        setAllCommits(commitsData);
      }

    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'deal-detail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [id, user]);

  useEffect(() => {
    const generateAIThesis = async () => {
      if (!startup || !startup.pitch || thesis || loadingThesis) return;
      
      setLoadingThesis(true);
      try {
        const deckTitle = startup.docs?.find((d: any) => d.title.toLowerCase().includes('pitch') || d.title.toLowerCase().includes('deck'))?.title;
        
        const response = await fetch('/api/gemini/generate-thesis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pitch: startup.pitch,
            startupName: startup.name,
            deckTitle: deckTitle
          })
        });

        if (response.ok) {
          const data = await response.json();
          setThesis(data.thesis);
        }
      } catch (error) {
        console.error("Thesis generation error:", error);
      } finally {
        setLoadingThesis(false);
      }
    };

    if (startup) {
      generateAIThesis();
    }
  }, [startup]);

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !deal || !id) return;
    
    const amount = Number(commitAmount);
    if (amount < deal.minTicket) {
      toast.error(`Minimum ticket is ${formatCurrency(deal.minTicket)}`);
      return;
    }

    try {
      await addDoc(collection(db, 'softCommits'), {
        userId: user.uid,
        dealId: id,
        startupId: deal.startupId,
        startupCreatorId: deal.creatorId,
        amount: amount,
        notes: commitNotes,
        timestamp: serverTimestamp(),
        status: 'pending'
      });

      await updateDoc(doc(db, 'deals', id), {
        totalSoftCommitted: increment(amount)
      });

      toast.success('Soft commit recorded successfully!');
      setShowCommitModal(false);
      setCommitNotes('');
      fetchData();
    } catch (error) {
      console.error(error);
      toast.error('Failed to record commit');
    }
  };

  const handleDeleteDeal = async () => {
    if (!canManage) return;
    if (!window.confirm("Are you sure you want to delete this entire deal? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, 'deals', id!));
      toast.success("Deal wiped from records");
      navigate('/deals');
    } catch (error) {
      toast.error("Failed to delete deal");
      handleFirestoreError(error, OperationType.DELETE, `deals/${id}`);
    }
  };

  const handleDeleteCommit = async (commitId: string, amount: number) => {
    if (!canManage) return;
    if (!window.confirm("Are you sure you want to delete this soft commit?")) return;
    try {
      await deleteDoc(doc(db, 'softCommits', commitId));
      // Decrement the total committed amount on the deal
      await updateDoc(doc(db, 'deals', id!), {
        totalSoftCommitted: increment(-amount)
      });
      toast.success("Capital call removed");
      fetchData();
    } catch (error) {
      toast.error("Failed to remove capital call");
      handleFirestoreError(error, OperationType.DELETE, `softCommits/${commitId}`);
    }
  };

  const toggleDealStatus = async () => {
    if (!canManage) return;
    const newStatus = deal.status === 'open' ? 'closed' : 'open';
    try {
      await updateDoc(doc(db, 'deals', id!), { status: newStatus });
      toast.success(`Deal marked as ${newStatus}`);
      fetchData();
    } catch (error) {
      toast.error("Failed to update status");
      handleFirestoreError(error, OperationType.UPDATE, `deals/${id}`);
    }
  };

  const handleApproveDeal = async () => {
    if (!canManage) return;
    try {
      await updateDoc(doc(db, 'deals', id!), { 
        isApproved: true,
        approvedBy: user?.uid 
      });

      // Get Founder Email for notification
      if (deal.creatorId) {
        const creatorSnap = await getDoc(doc(db, 'investors', deal.creatorId));
        if (creatorSnap.exists()) {
          const creator = creatorSnap.data();
          fetch('/api/notify-deal-approved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              founderEmail: creator.email,
              founderName: creator.displayName || creator.email,
              startupName: startup.name,
              dealId: id
            })
          }).catch(err => console.error("Approval notification failed:", err));
        }
      }

      toast.success("Deal approved and is now visible to investors");
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `deals/${id}`);
    }
  };

  const handleRequestData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !deal || !id || !requestDescription) return;

    setIsRequesting(true);
    try {
      await addDoc(collection(db, 'dataRequests'), {
        startupId: deal.startupId,
        dealId: id,
        requesterId: user.uid,
        requesterName: user.displayName || user.email,
        description: requestDescription,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      // Get Founder Email for notification
      if (deal.creatorId) {
        const creatorSnap = await getDoc(doc(db, 'investors', deal.creatorId));
        if (creatorSnap.exists()) {
          const creator = creatorSnap.data();
          fetch('/api/notify-data-request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              founderEmail: creator.email,
              founderName: creator.displayName || creator.email,
              requesterName: user.displayName || user.email,
              description: requestDescription
            })
          }).catch(err => console.error("Request notification failed:", err));
        }
      }

      toast.success('Information request sent to founder');
      setShowRequestModal(false);
      setRequestDescription('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'dataRequests');
    } finally {
      setIsRequesting(false);
    }
  };

  if (loading) return <div className="text-center py-24 font-mono tracking-widest text-gray-400">LOADING_DATA_ROOM...</div>;
  if (!deal || !startup) return null;

  return (
    <div className="max-w-7xl mx-auto space-y-12 pb-20">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <button 
          onClick={() => navigate('/deals')}
          className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft size={16} /> Exit Data Room
        </button>
        <div className="flex gap-3">
          {startup.socialLinks?.linkedin && (
            <a href={startup.socialLinks.linkedin} target="_blank" className="p-2 bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors border border-slate-100"><Linkedin size={18} /></a>
          )}
          {startup.socialLinks?.twitter && (
            <a href={startup.socialLinks.twitter} target="_blank" className="p-2 bg-slate-50 text-slate-400 hover:text-sky-500 rounded-lg transition-colors border border-slate-100"><Twitter size={18} /></a>
          )}
          {startup.website && (
            <a href={startup.website} target="_blank" className="p-2 bg-white text-slate-400 hover:text-slate-900 rounded-lg transition-colors border border-slate-200"><Globe size={18} /></a>
          )}
        </div>
      </header>

      <div className="grid lg:grid-cols-12 gap-12">
        {/* Left Column: Data Room Content */}
        <div className="lg:col-span-8 space-y-12">
          {/* Main Identity */}
          <section className="flex items-start gap-8">
            <div className="w-24 h-24 bg-white rounded-3xl border border-slate-200 shadow-sm flex items-center justify-center text-3xl font-black text-slate-800 shrink-0 overflow-hidden">
              {startup.logoUrl ? (
                <img 
                  src={startup.logoUrl} 
                  alt={startup.name} 
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-2" 
                />
              ) : (
                <div className="w-full h-full bg-slate-50 flex items-center justify-center text-slate-200">
                  <Building2 size={48} />
                </div>
              )}
            </div>
            <div className="pt-2">
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">{startup.name}</h1>
                <div className="flex gap-2">
                  <span className="bg-indigo-600 text-white px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">Active Round</span>
                  {!deal.isApproved && (
                    <span className="bg-amber-100 text-amber-700 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border border-amber-200">Pending Approval</span>
                  )}
                </div>
              </div>
              <p className="text-lg font-medium text-slate-500 max-w-xl">{startup.summary}</p>
            </div>
          </section>

          {/* AI Overview Section */}
          <AnimatePresence>
            {(thesis || loadingThesis) && (
              <motion.section 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-10 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <Sparkles size={120} className="text-white" />
                </div>
                <div className="relative">
                  <div className="flex items-center gap-2 mb-6 text-indigo-400">
                    <Sparkles size={20} />
                    <span className="text-xs font-black uppercase tracking-[0.3em]">Institutional Thesis • Enlighten AI</span>
                  </div>
                  
                  {loadingThesis ? (
                    <div className="space-y-4">
                      <div className="h-4 bg-slate-800 rounded-full w-3/4 animate-pulse" />
                      <div className="h-4 bg-slate-800 rounded-full w-1/2 animate-pulse" />
                      <div className="h-4 bg-slate-800 rounded-full w-2/3 animate-pulse" />
                    </div>
                  ) : (
                    <div className="prose prose-invert prose-sm max-w-none prose-headings:text-white prose-strong:text-indigo-300">
                      <ReactMarkdown>{thesis || ''}</ReactMarkdown>
                    </div>
                  )}
                </div>
              </motion.section>
            )}
            {startup.aiSummary && !thesis && !loadingThesis && (
              <motion.section 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 rounded-[2.5rem] p-10 ring-1 ring-white/20 relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <Sparkles size={120} className="text-indigo-600" />
                </div>
                <div className="relative">
                  <div className="flex items-center gap-2 mb-6 text-indigo-600">
                    <Sparkles size={20} />
                    <span className="text-xs font-black uppercase tracking-[0.3em]">Institutional Insight • AI Generated</span>
                  </div>
                  <div className="prose prose-slate prose-sm max-w-none prose-headings:text-slate-900 prose-strong:text-indigo-900">
                    <ReactMarkdown>{startup.aiSummary}</ReactMarkdown>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Market & Model Bento */}
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-slate-50 border border-slate-200 p-8 rounded-3xl">
              <div className="flex items-center gap-3 mb-4 text-slate-800">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100"><Target size={18} /></div>
                <h3 className="font-bold">Market Opportunity</h3>
              </div>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">{startup.marketSize || "N/A - Review deck for TAM details"}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-8 rounded-3xl">
              <div className="flex items-center gap-3 mb-4 text-slate-800">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100"><BarChart3 size={18} /></div>
                <h3 className="font-bold">Business Model</h3>
              </div>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">{startup.businessModel || "N/A - Review deck for unit economics"}</p>
            </div>
          </div>

          {/* Detailed Pitch */}
          <section className="space-y-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-3">
              <FileText className="text-indigo-600" /> Founder's Thesis
            </h2>
            <div className="prose prose-slate max-w-none text-slate-600 leading-relaxed text-base whitespace-pre-wrap font-medium">
              {startup.pitch}
            </div>
          </section>

          {/* Data Room / Documents */}
          <section className="space-y-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Virtual Data Room</h2>
            <div className="grid md:grid-cols-2 gap-4">
              {startup.docs?.map((doc: any, i: number) => (
                <a 
                  key={i}
                  href={doc.url} 
                  target="_blank" 
                  rel="noreferrer"
                  download={doc.isDirect ? doc.title : undefined}
                  className="flex items-center justify-between p-5 bg-white border border-slate-200 rounded-2xl hover:border-indigo-600 hover:shadow-md transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">
                      <FileText size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{doc.title}</p>
                      <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest">{doc.isDirect ? 'Internal Asset' : 'External Link'}</p>
                    </div>
                  </div>
                  <ExternalLink size={16} className="text-slate-300 group-hover:text-indigo-600" />
                </a>
              ))}
              {(!startup.docs || startup.docs.length === 0) && (
                <div className="col-span-full py-12 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center text-slate-400 font-mono text-xs uppercase">
                  No supplemental documents attached
                </div>
              )}
            </div>
          </section>

          {/* Founders Section */}
          <section className="space-y-8">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Leadership Team</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {startup.founders?.map((founder: any, i: number) => (
                <div key={i} className="flex gap-5 p-6 bg-white border border-slate-200 rounded-3xl shadow-sm">
                  <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 shrink-0">
                    <User size={32} />
                  </div>
                  <div>
                    <h4 className="font-bold text-lg text-slate-800">{founder.name}</h4>
                    <p className="text-indigo-600 text-xs font-bold uppercase tracking-widest mb-3">{founder.role}</p>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed mb-4">{founder.bio || "Serial entrepreneur with deep domain expertise in the space."}</p>
                    {founder.linkedin && (
                      <a href={founder.linkedin} target="_blank" className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase text-slate-400 hover:text-indigo-600 tracking-widest transition-colors">
                        <Linkedin size={12} /> LinkedIn Profile
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Admin: All Commits Section */}
          {(isAdmin || isSuperAdmin) && allCommits.length > 0 && (
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-3">
                  <ShieldAlert className="text-amber-500" /> Capital Call Registry
                </h2>
                <span className="text-xs font-black bg-slate-100 text-slate-500 px-3 py-1 rounded-full">{allCommits.length} Records</span>
              </div>
              <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Investor</th>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Commitment</th>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Status</th>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {allCommits.map((commit) => (
                      <tr key={commit.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs">
                              {commit.user?.displayName?.[0] || commit.user?.email?.[0]}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-800">{commit.user?.displayName || 'Unknown'}</p>
                              <p className="text-[10px] text-slate-400">{commit.user?.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-xs font-black text-slate-900">{formatCurrency(commit.amount)}</p>
                          <p className="text-[10px] text-slate-400">{new Date(commit.timestamp?.toDate()).toLocaleDateString()}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-[9px] font-black bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                            {commit.status}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <button 
                            onClick={() => handleDeleteCommit(commit.id, commit.amount)}
                            className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Capital Logistics */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 space-y-8">
            <aside className="bg-white border-4 border-slate-900 p-10 rounded-[3rem] shadow-2xl relative">
              <div className="absolute top-0 right-0 -mr-4 -mt-4 w-24 h-24 bg-indigo-600 rounded-full blur-[80px] opacity-20" />
              
              <div className="space-y-8 relative">
                <div className="space-y-2">
                  <p className="text-[11px] font-black text-indigo-600 uppercase tracking-[0.2em]">Raise Allocation</p>
                  <p className="text-5xl font-black tracking-tight text-slate-900">{formatCurrency(deal.targetAmount)}</p>
                </div>

                <div className="space-y-4">
                   <div className="flex justify-between items-end">
                      <div>
                        <p className="text-2xl font-bold text-slate-800 italic">{formatCurrency(deal.totalSoftCommitted)}</p>
                        <p className="text-[10px] uppercase font-black text-slate-400 tracking-widest">Aggregate Demand</p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-indigo-600">{Math.round((deal.totalSoftCommitted / deal.targetAmount) * 100)}%</p>
                        <p className="text-[10px] uppercase font-black text-slate-400 tracking-widest">Syndicated</p>
                      </div>
                   </div>
                   <div className="h-4 bg-slate-100 rounded-full overflow-hidden p-1 shadow-inner ring-1 ring-slate-200">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, (deal.totalSoftCommitted / deal.targetAmount) * 100)}%` }}
                        className="h-full bg-indigo-600 rounded-full shadow-[0_0_15px_rgba(79,70,229,0.4)]"
                      />
                   </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pb-4">
                   <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                      <p className="text-[9px] uppercase font-black text-slate-400 mb-1">Min. Entry</p>
                      <p className="font-bold text-slate-800">{formatCurrency(deal.minTicket)}</p>
                   </div>
                   <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-right">
                      <p className="text-[9px] uppercase font-black text-slate-400 mb-1">Target Close</p>
                      <p className="font-bold text-slate-800">{new Date(deal.deadline).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                   </div>
                </div>

                <button 
                  onClick={() => setShowCommitModal(true)}
                  className="w-full bg-indigo-600 text-white h-20 rounded-2xl font-black text-lg hover:bg-slate-900 transition-all shadow-xl shadow-indigo-200 active:scale-95 disabled:opacity-50 disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none uppercase tracking-widest"
                  disabled={existingCommits.length > 0 || deal.status === 'closed'}
                >
                  {existingCommits.length > 0 ? (
                    <span className="flex items-center justify-center gap-3">
                      <CheckCircle2 size={24} /> Interest Registered
                    </span>
                  ) : deal.status === 'closed' ? (
                    'Allocation Closed'
                  ) : (
                    'Signal Interest'
                  )}
                </button>

                <button 
                  onClick={() => setShowRequestModal(true)}
                  className="w-full h-14 border-2 border-slate-200 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-500 hover:border-slate-900 hover:text-slate-900 transition-all flex items-center justify-center gap-2"
                >
                  <HelpCircle size={14} /> Request Missing Data
                </button>
                
                <div className="flex gap-3 text-[10px] text-slate-400 p-4 border-t border-slate-50">
                  <ShieldAlert size={16} className="shrink-0 text-amber-500" />
                  <span className="leading-relaxed italic font-medium">Demand signals are indicative. Official cap-table entry Subject to KYC & final subscription agreements.</span>
                </div>
              </div>
            </aside>

            {canManage && (
              <div className="bg-slate-900 text-white p-8 rounded-[2.5rem] shadow-xl border border-slate-800 space-y-6">
                <div className="flex items-center gap-2 text-indigo-400 font-black text-[10px] uppercase tracking-[0.3em]">
                  <Settings size={14} /> Systems Override
                </div>
                <div className="flex flex-col gap-3 font-black uppercase text-[10px] tracking-widest font-mono">
                  {!deal.isApproved && (
                    <button 
                      onClick={handleApproveDeal}
                      className="w-full p-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl transition-all shadow-lg active:scale-95"
                    >
                      Approve Deal
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={toggleDealStatus}
                      className="p-4 bg-slate-800 hover:bg-indigo-600 rounded-2xl transition-all border border-slate-700 text-center"
                    >
                      State: {deal.status}
                    </button>
                    <button 
                      onClick={handleDeleteDeal}
                      className="p-4 bg-red-950/30 text-red-400 hover:bg-red-600 hover:text-white rounded-2xl transition-all border border-red-900/30 text-center"
                    >
                      Wipe Deal
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showRequestModal && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xl z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0, scale: 0.9, y: 30 }}
               animate={{ opacity: 1, scale: 1, y: 0 }}
               exit={{ opacity: 0, scale: 0.9, y: 30 }}
               className="bg-white rounded-[3rem] w-full max-w-lg p-10 relative overflow-hidden shadow-2xl"
             >
                <div className="relative space-y-8">
                  <div className="space-y-2">
                    <h2 className="text-2xl font-black tracking-tighter text-slate-900">Request Information</h2>
                    <p className="text-slate-500 font-medium text-sm">
                      Specify which documents or profile details are missing. The founder will be notified immediately.
                    </p>
                  </div>

                  <form onSubmit={handleRequestData} className="space-y-6">
                    <div className="space-y-4">
                       <label className="text-[10px] font-black uppercase tracking-widest text-indigo-600 ml-1">Description of missing data</label>
                       <textarea 
                         required
                         autoFocus
                         placeholder="e.g. Please upload the Cap Table PDF and update the TAM section."
                         className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 font-medium text-slate-700 focus:outline-none focus:border-indigo-600 transition-all h-40 resize-none"
                         value={requestDescription}
                         onChange={e => setRequestDescription(e.target.value)}
                       />
                    </div>

                    <div className="flex flex-col gap-3 pt-2">
                     <button 
                       type="submit" 
                       disabled={isRequesting}
                       className="w-full bg-slate-900 text-white h-16 rounded-2xl font-black text-sm hover:bg-indigo-600 transition-all uppercase tracking-widest disabled:opacity-50"
                     >
                       {isRequesting ? 'Sending Request...' : 'Send Request'}
                     </button>
                     <button 
                       type="button" 
                       onClick={() => setShowRequestModal(false)} 
                       className="w-full py-2 text-[10px] font-black uppercase text-slate-400 hover:text-slate-900 tracking-widest transition-colors"
                     >
                       Cancel
                     </button>
                  </div>
                </form>
                </div>
             </motion.div>
          </div>
        )}

        {showCommitModal && (
          <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xl z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0, scale: 0.9, y: 30 }}
               animate={{ opacity: 1, scale: 1, y: 0 }}
               exit={{ opacity: 0, scale: 0.9, y: 30 }}
               className="bg-white rounded-[4rem] w-full max-w-xl p-16 relative overflow-hidden shadow-[0_50px_100px_rgba(0,0,0,0.4)]"
             >
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-100 rounded-full blur-[100px] -mr-32 -mt-32 opacity-50" />
                
                <div className="relative space-y-10">
                  <div className="space-y-4">
                    <div className="w-16 h-16 bg-slate-900 rounded-3xl flex items-center justify-center shadow-lg">
                      <DollarSign className="text-white" size={32} />
                    </div>
                    <h2 className="text-4xl font-black tracking-tighter text-slate-900 italic">Declare Signal.</h2>
                    <p className="text-slate-500 font-medium text-lg leading-relaxed">
                      Registering interest in <strong>{startup.name}</strong> round. Syndicate leadership will reach out for final deployment.
                    </p>
                  </div>

                  <form onSubmit={handleCommit} className="space-y-10">
                    <div className="space-y-10">
                      <div className="space-y-4">
                         <label className="text-[11px] font-black uppercase tracking-[0.3em] text-indigo-600 ml-1">Allocation Value ({getCurrencySymbol() || 'USD'})</label>
                         <div className="relative">
                            <span className="absolute left-8 top-1/2 -translate-y-1/2 font-black text-3xl text-slate-300 italic">{getCurrencySymbol()}</span>
                            <input 
                              autoFocus
                              required
                              type="number"
                              min={deal.minTicket}
                              step="1000"
                              placeholder={deal.minTicket.toString()}
                              className="w-full bg-slate-50 border-4 border-slate-100 rounded-[2rem] py-10 pl-16 pr-8 font-black text-5xl tracking-tighter italic focus:outline-none focus:border-indigo-600 transition-all focus:bg-white focus:shadow-2xl"
                              value={commitAmount}
                              onChange={e => setCommitAmount(e.target.value)}
                            />
                         </div>
                         <div className="flex justify-between items-center px-2">
                           <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Min. {formatCurrency(deal.minTicket)}</span>
                           <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest italic">Non-Binding Intent</span>
                         </div>
                      </div>

                      <div className="space-y-4">
                         <label className="text-[11px] font-black uppercase tracking-[0.3em] text-indigo-600 ml-1">Optional Notes / Strategic Value</label>
                         <textarea 
                           placeholder="e.g. Can provide introductions to APAC distributors or support with series B scaling."
                           className="w-full bg-slate-50 border-4 border-slate-100 rounded-[2rem] py-6 px-8 font-medium text-slate-700 focus:outline-none focus:border-indigo-600 transition-all focus:bg-white focus:shadow-2xl h-32 resize-none"
                           value={commitNotes}
                           onChange={e => setCommitNotes(e.target.value)}
                         />
                      </div>

                      <div className="flex flex-col gap-4 pt-4">
                       <button type="submit" className="w-full bg-slate-900 text-white h-24 rounded-[2rem] font-black text-xl hover:bg-indigo-600 transition-all shadow-2xl active:scale-95 uppercase tracking-[0.2em]">
                         Execute Signal
                       </button>
                       <button type="button" onClick={() => setShowCommitModal(false)} className="w-full py-4 text-xs font-black uppercase text-slate-400 hover:text-slate-900 tracking-[0.3em] transition-colors">
                         Abort Session
                       </button>
                    </div>
                  </div>
                </form>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

