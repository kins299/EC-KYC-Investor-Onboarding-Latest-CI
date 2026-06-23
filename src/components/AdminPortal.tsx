import React, { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, getDocs, doc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { useAuth } from '../lib/AuthContext';
import { motion } from 'motion/react';
import { Shield, ShieldAlert, Users, Trash2, UserPlus, CheckCircle2, XCircle, Search, Clock, Building2, Lock, Fingerprint } from 'lucide-react';
import toast from 'react-hot-toast';
import { updateDoc } from 'firebase/firestore';

export const AdminPortal: React.FC = () => {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [startups, setStartups] = useState<any[]>([]);
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdmin, setNewAdmin] = useState({ email: '', password: '', displayName: '', role: 'admin' });
  const [isAdminCreating, setIsAdminCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'admins' | 'investors' | 'pending' | 'startups'>('pending');

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    
    try {
      setIsAdminCreating(true);
      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAdmin)
      });
      
      let data;
      const text = await res.text();
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Server error (${res.status}): ${text.slice(0, 100)}`);
      }

      if (!res.ok) throw new Error(data.error || 'Failed to create admin');
      
      toast.success("Admin account created successfully");
      setShowAddAdmin(false);
      setNewAdmin({ email: '', password: '', displayName: '', role: 'admin' });
      fetchData();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsAdminCreating(false);
    }
  };

  const handleResetPassword = async (uid: string) => {
    if (!isSuperAdmin) return;
    const newPass = prompt("Enter new password for this user:");
    if (!newPass) return;
    
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, newPassword: newPass })
      });
      
      let data;
      const text = await res.text();
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Server error (${res.status}): ${text.slice(0, 100)}`);
      }
      
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      
      toast.success("Password reset successfully. User must change it on next login.");
    } catch (error: any) {
      toast.error(error.message);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [usersSnap, adminsSnap, startupsSnap] = await Promise.all([
        getDocs(query(collection(db, 'investors'), orderBy('createdAt', 'desc'))),
        getDocs(collection(db, 'admins')),
        getDocs(query(collection(db, 'startups'), orderBy('createdAt', 'desc')))
      ]);

      setUsers(usersSnap.docs.map(d => ({ uid: d.id, ...d.data() })));
      setAdmins(adminsSnap.docs.map(d => ({ uid: d.id, ...d.data() })));
      setStartups(startupsSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'admin_data');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (uid: string, status: 'approved' | 'rejected') => {
    try {
      const userRef = doc(db, 'investors', uid);
      await updateDoc(userRef, { approvalStatus: status });
      toast.success(`Account ${status}`);
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `investors/${uid}`);
    }
  };

  const handleRequestAadharVerification = async (uid: string, email?: string) => {
    const isConfirmed = window.confirm(
      `Are you sure you want to manually request Aadhaar KYC verification for ${email || 'this investor'}?\n\n` +
      `This resets their Aadhaar verified status, marks them as uncompleted onboarding, and forces them to re-verify using live camera OCR or the Digio client gateway.`
    );
    if (!isConfirmed) return;

    try {
      const userRef = doc(db, 'investors', uid);
      await updateDoc(userRef, {
        aadharVerified: false,
        onboarded: false,
        aadharKycRequested: true,
        aadharKycRequestedAt: new Date(),
        approvalStatus: 'pending',
        updatedAt: new Date()
      });
      toast.success(`Manually requested Aadhaar re-verification for investor.`);
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `investors/${uid}`);
    }
  };

  const handleToggleRole = async (uid: string, currentRoles: string[]) => {
    if (!isSuperAdmin) {
      toast.error("Only Super Admins can change user roles.");
      return;
    }

    try {
      let newRoles = [...currentRoles];
      if (currentRoles.includes('founder')) {
        newRoles = newRoles.filter(r => r !== 'founder');
        if (!newRoles.includes('investor')) newRoles.push('investor');
      } else {
        newRoles = newRoles.filter(r => r !== 'investor');
        if (!newRoles.includes('founder')) newRoles.push('founder');
      }

      const userRef = doc(db, 'investors', uid);
      await updateDoc(userRef, { roles: newRoles });
      toast.success("User role updated");
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `investors/${uid}`);
    }
  };

  const handlePromote = async (user: any) => {
    if (!isSuperAdmin) {
      toast.error("Only Super Admins can manage other admins.");
      return;
    }

    try {
      const adminRef = doc(db, 'admins', user.uid);
      await setDoc(adminRef, {
        email: user.email,
        role: 'admin',
        promotedAt: new Date().toISOString()
      });
      toast.success(`${user.email} is now an Admin`);
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
    }
  };

  const handleDemote = async (adminId: string) => {
    if (!isSuperAdmin) {
      toast.error("Only Super Admins can manage other admins.");
      return;
    }

    try {
      await deleteDoc(doc(db, 'admins', adminId));
      toast.success("Admin access revoked");
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `admins/${adminId}`);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (!isSuperAdmin) {
      toast.error("Only Super Admins can delete users.");
      return;
    }
    if (!confirm("Are you sure you want to permanently delete this user? This cannot be undone.")) return;

    try {
      await deleteDoc(doc(db, 'investors', uid));
      toast.success("User profile deleted");
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `investors/${uid}`);
    }
  };

  const handleDeleteStartup = async (id: string, name: string) => {
    if (!isAdmin) return;
    if (!confirm(`Delete ${name}? All associated deal data will remain (if orphans) or should be cleaned up separately.`)) return;

    try {
      await deleteDoc(doc(db, 'startups', id));
      toast.success("Startup deleted");
      fetchData();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `startups/${id}`);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <ShieldAlert className="text-red-500 w-16 h-16 mb-4" />
        <h2 className="text-2xl font-bold">Access Denied</h2>
        <p className="text-slate-500 max-w-xs">You do not have administrative privileges to view this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Shield className="text-indigo-600" /> Admin Portal
          </h1>
          <p className="text-slate-500 font-medium">Control platform access and system roles.</p>
        </div>
      </header>

      <div className="flex gap-4 p-1 bg-slate-100 rounded-2xl w-fit mb-8 overflow-x-auto max-w-full">
        {[
          { id: 'pending', label: 'Queue', icon: Clock },
          { id: 'startups', label: 'Startups', icon: Building2 },
          { id: 'admins', label: 'Admins', icon: Shield },
          { id: 'investors', label: 'Users', icon: Users },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${
              activeTab === tab.id 
                ? 'bg-white text-indigo-600 shadow-sm' 
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {activeTab === 'pending' && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50/50">
              <h2 className="font-black uppercase tracking-widest text-xs text-indigo-600">Verification Queue</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {users.filter(u => u.approvalStatus === 'pending').length === 0 ? (
                <div className="p-20 text-center">
                  <CheckCircle2 className="mx-auto text-emerald-500 mb-4" size={40} />
                  <div className="font-black text-slate-800 uppercase tracking-widest">Queue Clear</div>
                  <p className="text-slate-400 text-xs mt-1">No pending applications at the moment.</p>
                </div>
              ) : (
                users.filter(u => u.approvalStatus === 'pending').map((investor) => (
                  <div key={investor.uid} className="p-6 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-start justify-between gap-6">
                      <div className="flex gap-4">
                        <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 font-black">
                          {investor.displayName?.[0] || 'U'}
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-black text-slate-900">{investor.panName || investor.displayName}</h3>
                          <div className="text-xs text-slate-500 font-medium">{investor.email}</div>
                          <div className="flex gap-4 mt-4">
                            <div className="space-y-0.5">
                              <span className="text-[8px] font-black uppercase text-slate-400 tracking-widest block">PAN</span>
                              <span className="text-[10px] font-bold text-slate-700">{investor.panCard || 'N/A'}</span>
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-[8px] font-black uppercase text-slate-400 tracking-widest block">Aadhaar (KYC Status)</span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-slate-700">{investor.aadhar || 'N/A'}</span>
                                {investor.aadharVerified ? (
                                  <span className="text-[8px] font-black uppercase bg-emerald-50 text-emerald-600 px-1 rounded border border-emerald-200">Verified</span>
                                ) : (
                                  <span className="text-[8px] font-black uppercase bg-amber-50 text-amber-600 px-1 rounded border border-amber-200">Unverified</span>
                                )}
                              </div>
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-[8px] font-black uppercase text-slate-400 tracking-widest block">Company</span>
                              <span className="text-[10px] font-bold text-slate-700">{investor.companyName || 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleRequestAadharVerification(investor.uid, investor.email)}
                          className="px-4 py-2 border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1"
                          title="Request manually verify Aadhaar"
                        >
                          <Fingerprint size={12} /> Request Aadhaar KYC
                        </button>
                        <button 
                          onClick={() => handleUpdateStatus(investor.uid, 'approved')}
                          className="px-6 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                        >
                          Approve
                        </button>
                        <button 
                          onClick={() => handleUpdateStatus(investor.uid, 'rejected')}
                          className="px-6 py-2 bg-white text-slate-400 border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 transition-all font-bold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {activeTab === 'startups' && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50/50">
              <h2 className="font-bold flex items-center gap-2">
                <Building2 size={18} className="text-indigo-600" /> Platform Startups
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {startups.length === 0 ? (
                <div className="p-20 text-center text-slate-400 font-medium">No startups listed yet.</div>
              ) : (
                startups.map((startup) => (
                  <div key={startup.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3">
                      {startup.logoUrl ? (
                        <img src={startup.logoUrl} alt="" className="w-10 h-10 rounded-lg object-contain bg-slate-50 border" />
                      ) : (
                        <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400">
                          <Building2 size={20} />
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-slate-800">{startup.name}</div>
                        <div className="text-xs text-slate-500">{startup.industry} • {startup.fundingStage}</div>
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => handleDeleteStartup(startup.id, startup.name)}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {activeTab === 'admins' && (
          <div className="space-y-6">
            {isSuperAdmin && (
              <section className="bg-indigo-600 rounded-3xl p-8 text-white shadow-xl shadow-indigo-100">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-xl font-black uppercase tracking-tight">Privileged Access Control</h2>
                    <p className="text-indigo-100 text-sm opacity-80">Provision new administrative credentials manually.</p>
                  </div>
                  <button 
                    onClick={() => setShowAddAdmin(!showAddAdmin)}
                    className="px-6 py-2 bg-white text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-sm"
                  >
                    {showAddAdmin ? 'Close Form' : 'New Administrator'}
                  </button>
                </div>

                {showAddAdmin && (
                  <motion.form 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    onSubmit={handleCreateAdmin} 
                    className="grid md:grid-cols-2 gap-4 pt-4 border-t border-indigo-500/30"
                  >
                    <input 
                      placeholder="Full Name" 
                      className="bg-indigo-700/50 border border-indigo-400/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/50 placeholder:text-indigo-300"
                      value={newAdmin.displayName}
                      onChange={e => setNewAdmin({...newAdmin, displayName: e.target.value})}
                      required
                    />
                    <input 
                      type="email"
                      placeholder="Email Address" 
                      className="bg-indigo-700/50 border border-indigo-400/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/50 placeholder:text-indigo-300"
                      value={newAdmin.email}
                      onChange={e => setNewAdmin({...newAdmin, email: e.target.value})}
                      required
                    />
                    <input 
                      type="password"
                      placeholder="Initial Password" 
                      className="bg-indigo-700/50 border border-indigo-400/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/50 placeholder:text-indigo-300"
                      value={newAdmin.password}
                      onChange={e => setNewAdmin({...newAdmin, password: e.target.value})}
                      required
                    />
                    <button 
                      type="submit" 
                      disabled={isAdminCreating}
                      className="bg-emerald-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-emerald-600 transition-all disabled:opacity-50"
                    >
                      {isAdminCreating ? 'PROVISIONING...' : 'CREATE ACCESS CREDENTIALS'}
                    </button>
                  </motion.form>
                )}
              </section>
            )}

            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                <h2 className="font-bold flex items-center gap-2">
                  <ShieldAlert size={18} className="text-indigo-600" /> Current Administrators
                </h2>
                <span className="text-xs font-bold bg-slate-200 px-2 py-0.5 rounded-full">{admins.length}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {admins.length === 0 ? (
                  <div className="p-12 text-center text-slate-400">No admins defined in database yet.</div>
                ) : (
                  admins.map((admin) => (
                    <div key={admin.uid} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                      <div>
                        <div className="font-bold text-slate-800">{admin.email}</div>
                        <div className="text-xs font-mono text-indigo-600 uppercase tracking-widest">{admin.role}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isSuperAdmin && (
                          <button 
                            onClick={() => handleResetPassword(admin.uid)}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                            title="Reset Password"
                          >
                            <Lock size={18} />
                          </button>
                        )}
                        {isSuperAdmin && admin.role !== 'super_admin' && (
                          <button 
                            onClick={() => handleDemote(admin.uid)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'investors' && (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50/50">
              <h2 className="font-bold flex items-center gap-2">
                <Users size={18} className="text-indigo-600" /> Platform Profiles
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {users.map((investor) => {
                const actingAdmin = admins.find(a => a.uid === investor.uid);
                return (
                  <div key={investor.uid} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3">
                      {investor.photoURL ? (
                        <img src={investor.photoURL} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full" />
                      ) : (
                        <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center text-xs font-bold">
                          {investor.displayName?.[0]}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-sm text-slate-800">{investor.displayName || 'Unnamed'}</div>
                        <div className="text-xs text-slate-500">{investor.email}</div>
                        <div className="flex gap-2 mt-1 items-center">
                          {investor.roles?.map((r: string) => (
                            <span key={r} className="text-[7px] font-black uppercase bg-slate-100 px-1.5 py-0.5 rounded text-slate-400">
                              {r}
                            </span>
                          ))}
                          <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                            investor.approvalStatus === 'approved' ? 'bg-emerald-50 text-emerald-600' :
                            investor.approvalStatus === 'pending' ? 'bg-amber-50 text-amber-600' :
                            'bg-slate-50 text-slate-400'
                          }`}>
                            {investor.approvalStatus || 'New'}
                          </span>
                          {investor.aadharVerified && (
                            <span className="text-[7px] font-black uppercase bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded flex items-center gap-1 border border-emerald-100">
                              <CheckCircle2 size={10} /> KYC OK
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      {!actingAdmin && (
                        <button 
                          onClick={() => handleRequestAadharVerification(investor.uid, investor.email)}
                          className="px-3 py-1.5 border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                          title="Force re-run of Aadhaar KYC verify wizard"
                        >
                          <Fingerprint size={12} /> Request Aadhaar KYC
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button 
                          onClick={() => handleToggleRole(investor.uid, investor.roles || [])}
                          className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-200 transition-all"
                          title="Toggle Founder/Investor"
                        >
                          Switch Role
                        </button>
                      )}
                      {isSuperAdmin && !actingAdmin && (
                        <button 
                          onClick={() => handlePromote(investor)}
                          className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                        >
                          <UserPlus size={14} /> Promote
                        </button>
                      )}
                      {actingAdmin && (
                        <div className="flex items-center gap-1 text-green-600 font-bold text-[10px] uppercase tracking-wider">
                          <CheckCircle2 size={12} /> Active Admin
                        </div>
                      )}
                      {isSuperAdmin && investor.uid !== user?.uid && (
                        <button 
                          onClick={() => handleDeleteUser(investor.uid)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
