import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { motion } from 'motion/react';
import { Briefcase, Activity, CheckCircle, Clock, ArrowRight } from 'lucide-react';
import { formatCurrency, cn, getCurrencySymbol } from '../lib/utils';
import { Link } from 'react-router-dom';

export const Dashboard = () => {
  const { user, profile } = useAuth();
  const [myCommits, setMyCommits] = useState<any[]>([]);
  const [myDeals, setMyDeals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      // 1. Fetch user's soft commits
      const commitQuery = query(collection(db, 'softCommits'), where('userId', '==', user.uid));
      const commitSnap = await getDocs(commitQuery);
      
      const commitsWithDetails = await Promise.all(commitSnap.docs.map(async (cDoc) => {
        const cData = cDoc.data();
        const dealSnap = await getDoc(doc(db, 'deals', cData.dealId));
        const dealData = dealSnap.exists() ? dealSnap.data() : null;
        let startupData = null;
        if (dealData) {
          const startupSnap = await getDoc(doc(db, 'startups', dealData.startupId));
          startupData = startupSnap.exists() ? startupSnap.data() : null;
        }
        return { id: cDoc.id, ...cData, deal: dealData, startup: startupData };
      }));
      setMyCommits(commitsWithDetails.filter(c => c.deal && c.startup));

      // 2. If founder, fetch their deals and who committed
      const startupQuery = query(collection(db, 'startups'), where('creatorId', '==', user.uid));
      const startupSnap = await getDocs(startupQuery);
      const startupIds = startupSnap.docs.map(d => d.id);

      if (startupIds.length > 0) {
        const dealsQuery = query(collection(db, 'deals'), where('startupId', 'in', startupIds));
        const dealsSnap = await getDocs(dealsQuery);
        setMyDeals(dealsSnap.docs.map(d => ({ id: d.id, ...d.data(), startup: startupSnap.docs.find(s => s.id === d.data().startupId)?.data() })));
      }

    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDashboardData(); }, [user]);

  if (loading) return <div className="text-center py-24 font-mono tracking-widest text-gray-400">SYNCING_PORTFOLIO...</div>;

  const totalCommitted = myCommits.reduce((acc, c) => acc + c.amount, 0);

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
           <h1 className="text-4xl font-bold tracking-tight text-slate-800">Deal Dashboard</h1>
           <p className="text-slate-500 font-medium">Track your investment pipeline and signaling history.</p>
        </div>
        <div className="flex gap-4">
           <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm min-w-[180px]">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Total Pledged</p>
              <p className="text-2xl font-bold text-slate-900 italic">{formatCurrency(totalCommitted)}</p>
           </div>
           <div className="bg-indigo-600 p-5 rounded-xl shadow-md min-w-[180px]">
              <p className="text-xs font-bold text-indigo-100 uppercase tracking-widest mb-1">Active Stakes</p>
              <p className="text-2xl font-bold text-white">{myCommits.length}</p>
           </div>
        </div>
      </header>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Left Column: My Commits */}
        <div className="lg:col-span-2 space-y-6">
           <h2 className="text-lg font-bold flex items-center gap-2 text-slate-800">
             <Activity size={20} className="text-indigo-600" /> Signaling Pipeline
           </h2>
           
           {myCommits.length === 0 ? (
             <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-20 text-center">
                <Briefcase className="mx-auto text-slate-300 mb-4" size={32} />
                <p className="text-slate-500 mb-6 font-medium">No soft commits actively signaling interest.</p>
                <Link to="/deals" className="button-primary inline-block">Browse Pipeline</Link>
             </div>
           ) : (
             <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/50 border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Startup</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Signal Date</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Commitment</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {myCommits.map((commit) => (
                      <tr key={commit.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-6 py-4">
                          <Link to={`/deals/${commit.dealId}`} className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-indigo-50 text-indigo-700 rounded flex items-center justify-center font-bold text-xs border border-indigo-100">
                              {commit.startup.name.charAt(0)}
                            </div>
                            <span className="font-bold text-sm text-slate-900 group-hover:text-indigo-600">{commit.startup.name}</span>
                          </Link>
                        </td>
                        <td className="px-6 py-4 text-xs font-medium text-slate-500">
                           {new Date(commit.timestamp?.toDate()).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4">
                           <span className="text-sm font-bold text-slate-900">{formatCurrency(commit.amount)}</span>
                        </td>
                        <td className="px-6 py-4">
                           <div className="w-32">
                             <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-indigo-500" 
                                  style={{ width: `${Math.min(100, (commit.deal.totalSoftCommitted / commit.deal.targetAmount) * 100)}%` }}
                                />
                             </div>
                           </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
             </div>
           )}
        </div>

        {/* Right Column: High Level Fund Stats */}
        <div className="lg:col-span-1 space-y-6">
           <h2 className="text-lg font-bold flex items-center gap-2 text-slate-800">
             <CheckCircle size={20} className="text-emerald-500" /> Fund Intelligence
           </h2>
           
           <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6 shadow-sm">
              <div className="p-4 bg-slate-900 rounded-xl text-white">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-2">Network Capacity</p>
                <div className="flex items-end justify-between">
                  <span className="text-3xl font-bold tracking-tight italic">{getCurrencySymbol()}24.8M</span>
                  <span className="text-emerald-400 text-xs font-bold mb-1 underline">+12.4%</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-tighter">Total Signal Strength Q3</p>
              </div>

              {myDeals.length > 0 && (
                <div className="space-y-4 pt-2">
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active Raising</p>
                   {myDeals.map((deal) => (
                      <div key={deal.id} className="p-4 bg-slate-50 rounded-lg border border-slate-100">
                         <div className="flex justify-between items-center mb-1">
                           <span className="text-xs font-bold text-slate-800">{deal.startup.name}</span>
                           <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-bold uppercase">{Math.round((deal.totalSoftCommitted / deal.targetAmount) * 100)}%</span>
                         </div>
                         {!deal.isApproved && (
                           <p className="text-[8px] font-black text-amber-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                             <Clock size={8} /> Pending Approval
                           </p>
                         )}
                         <div className="h-1 bg-slate-200 rounded-full overflow-hidden">
                           <div className="h-full bg-indigo-600" style={{ width: `${(deal.totalSoftCommitted/deal.targetAmount)*100}%` }} />
                         </div>
                      </div>
                   ))}
                </div>
              )}
           </div>

           <div className="bg-indigo-700 rounded-xl p-6 text-white shadow-xl shadow-indigo-600/20">
              <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
                <Activity size={16} /> Market Insight
              </h3>
              <p className="text-xs text-indigo-100 leading-relaxed font-medium">
                Equity Flow OS data shows that rounds with {' > '} 50% soft commits in the first week close 3x faster than the average.
              </p>
           </div>
        </div>
      </div>
    </div>
  );
};
