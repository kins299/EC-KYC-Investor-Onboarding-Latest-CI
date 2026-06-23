import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, db, testConnection, signOutUser } from './firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  profile: any | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({ 
  user: null, 
  loading: true, 
  profile: null,
  isAdmin: false,
  isSuperAdmin: false,
  signOut: async () => {}
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const signOut = async () => {
    await signOutUser();
  };

  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        // Hardcoded bootstrap email check for UI state (must match security rules)
        const isBootstrapAdmin = user.email === 'kins299@gmail.com';
        
        try {
          // Sync/Fetch user profile
          const userRef = doc(db, 'investors', user.uid);
          const adminRef = doc(db, 'admins', user.uid);
          
          const [userSnap, adminSnap] = await Promise.all([
            getDoc(userRef),
            getDoc(adminRef)
          ]);
          
          if (adminSnap.exists() || isBootstrapAdmin) {
            setIsAdmin(true);
            setIsSuperAdmin(adminSnap.data()?.role === 'super_admin' || isBootstrapAdmin);
          } else {
            setIsAdmin(false);
            setIsSuperAdmin(false);
          }
          
          if (!userSnap.exists()) {
            const pendingRole = localStorage.getItem('pending_role') || 'investor';
            const newProfile = {
              uid: user.uid,
              displayName: user.displayName,
              email: user.email,
              photoURL: user.photoURL,
              roles: [pendingRole],
              createdAt: serverTimestamp(),
            };
            await setDoc(userRef, newProfile);
            setProfile(newProfile);
            localStorage.removeItem('pending_role');
          } else {
            setProfile(userSnap.data());
          }
        } catch (error) {
          console.error("Error syncing profile:", error);
          // Fallback minimal profile if Firestore is unreachable
          setProfile({
            uid: user.uid,
            displayName: user.displayName,
            email: user.email,
            photoURL: user.photoURL,
            roles: ['investor'],
          });
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, profile, isAdmin, isSuperAdmin, signOut }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
