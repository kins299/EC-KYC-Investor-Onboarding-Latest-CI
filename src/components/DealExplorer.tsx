import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../lib/AuthContext';
import { LayoutGrid, List, ArrowRight, DollarSign, Users, ShieldAlert } from 'lucide-react';
import { formatCurrency, getCurrencySymbol } from '../lib/utils';

export const DealExplorer = () => {
  const { user, isAdmin } = useAuth();
  const [deals, setDeals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    industry: 'All',
    stage: 'All',
    marketSize: 'All'
  });

  const industries = ['All', 'AI/ML', 'Fintech', 'SaaS', 'HealthTech', 'E-commerce', 'CleanTech', 'Web3', 'Other'];
  const stages = ['All', 'Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C+'];
  const marketSizes = ['All', `< ${getCurrencySymbol()}100M`, `${getCurrencySymbol()}100M - ${getCurrencySymbol()}1B`, `${getCurrencySymbol()}1B - ${getCurrencySymbol()}10B`, `${getCurrencySymbol()}10B+`];

  const fetchDeals = async () => {
    setLoading(true);
    try {
      const q = isAdmin 
        ? query(collection(db, 'deals'), where('status', '==', 'open'))
        : query(collection(db, 'deals'), where('status', '==', 'open'), where('isApproved', '==', true));
      const snap = await getDocs(q);
      
      const dealsWithStartups = await Promise.all(snap.docs.map(async (dealDoc) => {
        const dealData = dealDoc.data();
        const startupSnap = await getDoc(doc(db, 'startups', dealData.startupId));
        return {
          id: dealDoc.id,
          ...dealData,
          startup: startupSnap.exists() ? startupSnap.data() : { name: 'Unknown Startup' }
        };
      }));

      setDeals(dealsWithStartups);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'deals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDeals(); }, []);

  const filteredDeals = deals.filter(deal => {
    const s = deal.startup;
    const matchesIndustry = filters.industry === 'All' || s.industry === filters.industry;
    const matchesStage = filters.stage === 'All' || s.fundingStage === filters.stage;
    
    // Market size is a bit fuzzy since it was free text, we'll try to match if possible 
    // or just assume "All" matches everything for now if we don't have structured data.
    const matchesMarket = filters.marketSize === 'All' || s.marketSize?.includes(filters.marketSize);

    return matchesIndustry && matchesStage && matchesMarket;
  });

  if (loading) return <div className="text-center py-20 text-gray-400 font-mono tracking-widest">FETCHING_ALL_ACTIVE_DEALS...</div>;

  return (
    <div className="space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-slate-800">Pitch Library</h1>
          <p className="text-slate-500 font-medium text-lg leading-relaxed">Curated active rounds from the Global Founders network.</p>
        </div>
        
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Industry</label>
            <select 
              value={filters.industry}
              onChange={(e) => setFilters({...filters, industry: e.target.value})}
              className="block bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {industries.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Stage</label>
            <select 
              value={filters.stage}
              onChange={(e) => setFilters({...filters, stage: e.target.value})}
              className="block bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {stages.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest ml-1">Market</label>
            <select 
              value={filters.marketSize}
              onChange={(e) => setFilters({...filters, marketSize: e.target.value})}
              className="block bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {marketSizes.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
      </div>

      {filteredDeals.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl py-24 text-center shadow-sm">
          <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">No opportunities match your current filters.</p>
          <button 
            onClick={() => setFilters({ industry: 'All', stage: 'All', marketSize: 'All' })}
            className="mt-4 text-indigo-600 font-bold text-xs uppercase tracking-widest hover:underline"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredDeals.map((deal) => (
            <Link to={`/deals/${deal.id}`} key={deal.id} className="block group">
              <motion.div 
                whileHover={{ y: -4 }}
                className="bg-white rounded-xl border border-slate-200 group-hover:border-indigo-400 transition-all p-8 flex flex-col h-full shadow-sm relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-4 flex flex-col items-end gap-2">
                   <div className="flex gap-2">
                     {deal.startup.fundingStage && (
                       <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md uppercase tracking-widest">
                         {deal.startup.fundingStage}
                       </span>
                     )}
                     <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-indigo-200 pb-1">
                       {deal.startup.industry || 'Tech'}
                     </span>
                   </div>
                   {isAdmin && !deal.isApproved && (
                     <span className="flex items-center gap-1 text-[8px] font-black bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                       <ShieldAlert size={10} /> Pending Approval
                     </span>
                   )}
                </div>

                <div className="flex items-center gap-4 mb-6">
                  {deal.startup.logoUrl ? (
                    <img 
                      src={deal.startup.logoUrl} 
                      alt={deal.startup.name} 
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 object-contain bg-white p-0.5 rounded-xl border border-slate-200 shadow-sm"
                    />
                  ) : (
                    <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-xl flex items-center justify-center border border-slate-200 shadow-sm">
                      <LayoutGrid size={20} />
                    </div>
                  )}
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 leading-tight group-hover:text-indigo-600 transition-colors">
                      {deal.startup.name}
                    </h3>
                    {deal.startup.website && (
                      <span className="text-[10px] text-slate-400 font-medium truncate block max-w-[120px]">
                        {deal.startup.website.replace('https://', '').replace('http://', '').split('/')[0]}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-slate-600 text-sm leading-relaxed mb-6 flex-grow line-clamp-3">
                  {deal.startup.summary}
                </p>

                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <div className="flex justify-between items-end">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Target Raise</p>
                      <p className="text-lg font-black text-slate-900 italic tracking-tight">{formatCurrency(deal.targetAmount)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Ticket Min</p>
                      <p className="text-sm font-bold text-slate-800">{formatCurrency(deal.minTicket)}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span className="text-indigo-600">{Math.round((deal.totalSoftCommitted / deal.targetAmount) * 100)}% Committed</span>
                      <span className="text-slate-400">{formatCurrency(deal.totalSoftCommitted)}</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden shadow-inner">
                      <div 
                        className="h-full bg-indigo-500 rounded-full transition-all duration-1000"
                        style={{ width: `${Math.min(100, (deal.totalSoftCommitted / deal.targetAmount) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-1 text-[10px] font-bold text-slate-900 group-hover:text-indigo-600 transition-all uppercase tracking-widest">
                    Access Data Room <ArrowRight size={12} />
                  </div>
                </div>
              </motion.div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
