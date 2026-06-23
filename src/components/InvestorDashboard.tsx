import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { 
  TrendingUp, PieChart as PieChartIcon, BarChart3, Wallet, 
  ArrowUpRight, Building2, Calendar, Target, ShieldCheck
} from 'lucide-react';
import { motion } from 'motion/react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';

import { formatCurrency, getCurrencySymbol } from '../lib/utils';

export const InvestorDashboard = () => {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalCommitted: 0,
    activeStakes: 0,
    averageCheck: 0,
    portfolioGrowth: 12.4 // Mocked performance metric
  });
  const [commitments, setCommitments] = useState<any[]>([]);
  const [industryData, setIndustryData] = useState<any[]>([]);
  const [timelineData, setTimelineData] = useState<any[]>([]);

  const COLORS = ['#4f46e5', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b', '#10b981'];

  const fetchDashboardData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      // 1. Fetch user's soft commits
      const commitQuery = query(
        collection(db, 'softCommits'),
        where('investorId', '==', user.uid)
      );
      const commitSnap = await getDocs(commitQuery);
      const rawCommits = commitSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      let total = 0;
      const industryMap: Record<string, number> = {};
      const timelineMap: Record<string, number> = {};
      const enrichedCommits = [];

      // 2. Enrich with deal and startup data
      for (const commit of rawCommits as any[]) {
        total += commit.amount;
        
        // Fetch Deal
        const dealRef = doc(db, 'deals', commit.dealId);
        const dealSnap = await getDoc(dealRef);
        
        if (dealSnap.exists()) {
          const dealData = dealSnap.data();
          // Fetch Startup
          const startupRef = doc(db, 'startups', dealData.startupId);
          const startupSnap = await getDoc(startupRef);
          
          if (startupSnap.exists()) {
            const startupData = startupSnap.data();
            const industry = startupData.industry || 'Other';
            industryMap[industry] = (industryMap[industry] || 0) + commit.amount;
            
            const date = commit.createdAt?.toDate() || new Date();
            const month = date.toLocaleString('default', { month: 'short' });
            timelineMap[month] = (timelineMap[month] || 0) + commit.amount;

            enrichedCommits.push({
              ...commit,
              startup: startupData,
              deal: dealData
            });
          }
        }
      }

      setCommitments(enrichedCommits);
      setStats({
        totalCommitted: total,
        activeStakes: rawCommits.length,
        averageCheck: rawCommits.length > 0 ? total / rawCommits.length : 0,
        portfolioGrowth: 14.8 // Example calculated/target growth
      });

      setIndustryData(Object.entries(industryMap).map(([name, value]) => ({ name, value })));
      setTimelineData(Object.entries(timelineMap).map(([name, value]) => ({ name, value })));

    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'investor_dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  if (loading) return <div className="text-center py-20 text-gray-400 font-mono tracking-widest uppercase">GENERATING_PORTFOLIO_ANALYTICS...</div>;

  return (
    <div className="space-y-10 pb-20">
      <div className="flex justify-between items-end">
        <div className="space-y-2">
          <h1 className="text-4xl font-black tracking-tighter text-slate-900 uppercase">My Portfolio</h1>
          <p className="text-slate-500 font-medium">Aggregated performance and commitment tracking.</p>
        </div>
        {profile?.aadharVerified ? (
          <div className="hidden md:flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full border border-emerald-100">
            <ShieldCheck size={16} />
            <span className="text-[10px] font-black uppercase tracking-widest font-mono">Aadhaar KYC Verified</span>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2 bg-amber-50 text-amber-700 px-4 py-2 rounded-full border border-amber-100">
            <ShieldCheck size={16} className="animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-widest font-mono">Aadhaar KYC Pending</span>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Total Committed', value: `${getCurrencySymbol()}${(stats.totalCommitted / 1000).toFixed(1)}k`, icon: Wallet, color: 'text-indigo-600', bg: 'bg-indigo-50' },
          { label: 'Active Stakes', value: stats.activeStakes, icon: Building2, color: 'text-violet-600', bg: 'bg-violet-50' },
          { label: 'Average Ticket', value: `${getCurrencySymbol()}${(stats.averageCheck / 1000).toFixed(1)}k`, icon: Target, color: 'text-pink-600', bg: 'bg-pink-50' },
          { label: 'Implied IRR', value: `${stats.portfolioGrowth}%`, icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ].map((kpi, idx) => (
          <motion.div 
            key={idx}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1 }}
            className="bg-white border border-slate-200 p-8 rounded-[2rem] shadow-sm hover:shadow-md transition-all group"
          >
            <div className={`w-12 h-12 ${kpi.bg} ${kpi.color} rounded-2xl flex items-center justify-center mb-6 transition-transform group-hover:scale-110`}>
              <kpi.icon size={24} />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">{kpi.label}</p>
            <h3 className="text-3xl font-black tracking-tight text-slate-900">{kpi.value}</h3>
          </motion.div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Charts Section */}
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-white border border-slate-200 p-10 rounded-[3rem] shadow-sm">
            <div className="flex items-center justify-between mb-10">
              <div className="flex items-center gap-3">
                <BarChart3 className="text-indigo-600" />
                <h3 className="text-xl font-bold tracking-tight text-slate-900">Capital Deployment</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Monthly Commitment Volume</span>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }} />
                  <YAxis hide />
                  <Tooltip 
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '12px 20px' }}
                  />
                  <Bar dataKey="value" fill="#4f46e5" radius={[8, 8, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-10 rounded-[3rem] shadow-sm">
            <div className="flex items-center gap-3 mb-10">
              <Calendar className="text-indigo-600" />
              <h3 className="text-xl font-bold tracking-tight text-slate-900">Portfolio Stakes</h3>
            </div>
            <div className="space-y-6">
              {commitments.map((commit, idx) => {
                const deal = commit.deal;
                const status = !deal.isApproved ? 'Pending Approval' : 'Open';
                const statusColor = !deal.isApproved ? 'text-amber-600 bg-amber-50 border-amber-100' : 'text-emerald-600 bg-emerald-50 border-emerald-100';
                
                // Mocking a deadline for display since it's not in the schema yet
                const createdDate = deal.createdAt?.toDate() || new Date();
                const deadline = new Date(createdDate);
                deadline.setMonth(deadline.getMonth() + 3);
                const deadlineStr = deadline.toLocaleDateString('default', { month: 'short', day: 'numeric', year: 'numeric' });

                return (
                  <div key={idx} className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 hover:border-indigo-200 transition-all group">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
                      <div className="flex items-center gap-6">
                        {commit.startup.logoUrl ? (
                          <img 
                            src={commit.startup.logoUrl} 
                            alt="" 
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-2xl object-contain bg-white p-2 border border-slate-100 shadow-sm transition-transform group-hover:scale-105" 
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center border border-slate-100 shadow-sm transition-transform group-hover:scale-105">
                            <Building2 className="text-slate-200" size={32} />
                          </div>
                        )}
                        <div className="space-y-1">
                          <div className="flex items-center gap-3">
                            <h4 className="font-black text-slate-900 uppercase tracking-tighter text-lg">{commit.startup.name}</h4>
                            <span className={`px-3 py-1 rounded-full text-[8px] font-black uppercase tracking-widest border ${statusColor}`}>
                              {status}
                            </span>
                          </div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">{commit.startup.industry} • {deal.fundingStage}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-3 gap-8 md:gap-12">
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] block">My Stake</span>
                          <p className="text-lg font-black text-slate-900">{formatCurrency(commit.amount)}</p>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] block">Target</span>
                          <p className="text-lg font-black text-slate-900">{formatCurrency(deal.targetAmount || 0)}</p>
                        </div>
                        <div className="hidden md:block space-y-1">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] block">Deadline</span>
                          <p className="text-sm font-bold text-slate-600">{deadlineStr}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {commitments.length === 0 && (
                <div className="text-center py-20 text-slate-400 font-bold uppercase tracking-widest text-xs border-2 border-dashed border-slate-100 rounded-[2.5rem]">
                  No active stakes in your portfolio.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Analytics */}
        <div className="space-y-8">
          <div className="bg-white border border-slate-200 p-10 rounded-[3rem] shadow-sm">
            <div className="flex items-center gap-3 mb-10">
              <PieChartIcon className="text-violet-600" />
              <h3 className="text-xl font-bold tracking-tight text-slate-900">Allocation</h3>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={industryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={8}
                    dataKey="value"
                  >
                    {industryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-6 space-y-3">
              {industryData.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                    <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">{item.name}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-900">
                    {((item.value / stats.totalCommitted) * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-indigo-600 p-10 rounded-[3rem] text-white relative overflow-hidden shadow-xl">
             <div className="relative z-10 space-y-6">
                <ArrowUpRight className="text-white/40 mb-4" size={40} />
                <h3 className="text-2xl font-black tracking-tight leading-tight">Scale your venture portfolio.</h3>
                <p className="text-indigo-100 text-sm font-medium leading-relaxed">Browse the latest rounds approved by Enlighten Capital partners.</p>
                <button className="w-full bg-white text-indigo-600 h-14 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-50 transition-all shadow-lg active:scale-95">
                  Explore New Deals
                </button>
             </div>
             <div className="absolute top-0 right-0 -m-10 w-40 h-40 bg-indigo-500 rounded-full blur-[80px] opacity-50" />
             <div className="absolute bottom-0 left-0 -m-10 w-40 h-40 bg-indigo-400 rounded-full blur-[80px] opacity-30" />
          </div>
        </div>
      </div>
    </div>
  );
}
