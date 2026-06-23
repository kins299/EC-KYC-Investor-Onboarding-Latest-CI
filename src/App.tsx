import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { Landing } from './components/Landing';
import { Dashboard } from './components/Dashboard';
import { DealExplorer } from './components/DealExplorer';
import { DealDetail } from './components/DealDetail';
import { FounderPortal } from './components/FounderPortal';
import { AdminPortal } from './components/AdminPortal';
import { InvestorDashboard } from './components/InvestorDashboard';
import { Login } from './components/Login';
import { Navbar } from './components/Navbar';
import { Toaster } from 'react-hot-toast';

import { InvestorOnboarding } from './components/InvestorOnboarding';
import { PendingApproval } from './components/PendingApproval';
import { ResetPassword } from './components/ResetPassword';

const ProtectedRoute: React.FC<{ children: React.ReactNode; isAdmin?: boolean }> = ({ children, isAdmin: requiresAdmin = false }) => {
  const { user, loading, profile, isAdmin, isSuperAdmin } = useAuth();
  if (loading) return <div className="flex h-screen items-center justify-center font-mono text-[10px] tracking-widest text-slate-400">INITIALIZING_SESSION...</div>;
  if (!user) return <Navigate to={requiresAdmin ? "/mgmt" : "/login"} />;
  
  // Force password change if required
  if (profile?.requirePasswordChange && !window.location.pathname.includes('reset-password')) {
    return <Navigate to="/reset-password" />;
  }

  // Redirect investors to onboarding if not done
  const isInvestor = profile?.roles?.includes('investor');
  const bypass = isAdmin || isSuperAdmin;
  
  if (isInvestor && !bypass && !profile?.onboarded && !window.location.pathname.includes('onboarding')) {
    return <Navigate to="/onboarding" />;
  }

  // Redirect to pending approval if not approved
  if (isInvestor && !bypass && profile?.onboarded && profile?.approvalStatus !== 'approved' && !window.location.pathname.includes('pending-approval')) {
    return <Navigate to="/pending-approval" />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100">
          <Navbar />
          <main className="max-w-7xl mx-auto px-4 py-8">
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/mgmt" element={<Login isAdminPortal={true} />} />
              <Route path="/login/mgmt" element={<Login isAdminPortal={true} />} />
              <Route path="/onboarding" element={<ProtectedRoute><InvestorOnboarding /></ProtectedRoute>} />
              <Route path="/pending-approval" element={<ProtectedRoute><PendingApproval /></ProtectedRoute>} />
              <Route path="/reset-password" element={<ProtectedRoute><ResetPassword /></ProtectedRoute>} />
              <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/deals" element={<ProtectedRoute><DealExplorer /></ProtectedRoute>} />
              <Route path="/deals/:id" element={<ProtectedRoute><DealDetail /></ProtectedRoute>} />
              <Route path="/founder" element={<ProtectedRoute><FounderPortal /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute isAdmin={true}><AdminPortal /></ProtectedRoute>} />
              <Route path="/investor-dashboard" element={<ProtectedRoute><InvestorDashboard /></ProtectedRoute>} />
            </Routes>
          </main>
          <Toaster position="bottom-right" />
        </div>
      </Router>
    </AuthProvider>
  );
}
