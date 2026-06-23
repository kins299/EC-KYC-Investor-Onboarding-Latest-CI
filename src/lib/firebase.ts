import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, sendEmailVerification, sendPasswordResetEmail, updatePassword } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, collection } from 'firebase/firestore';
import toast from 'react-hot-toast';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signUpWithEmail(email: string, pass: string) {
  const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
  try {
    await sendEmailVerification(userCredential.user);
  } catch (err) {
    console.warn("Failed to dispatch registration verification email:", err);
  }
  return userCredential;
}

export async function logInWithEmail(email: string, pass: string) {
  return signInWithEmailAndPassword(auth, email, pass);
}

export async function resetPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function changeUserPassword(newPass: string) {
  const user = auth.currentUser;
  if (!user) throw new Error("No authenticated user");
  return updatePassword(user, newPass);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function testConnection() {
  try {
    // Specifically use getDocFromServer to bypass local cache
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes('the client is offline') || errorMessage.includes('Could not reach Cloud Firestore backend')) {
      console.warn("Firebase is operating in offline mode. This may be due to a slow connection or initial setup delay.");
    } else if (errorMessage.includes('permission-denied') || errorMessage.includes('Missing or insufficient permissions')) {
      // This is actually a GOOD sign - it means we REACHED the backend, but were rejected
      console.log("Firebase connection verified (received expected permission error).");
    } else {
      console.error("Firebase connection error:", error);
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  
  // Show a user-friendly toast for common errors
  const message = errInfo.error.toLowerCase();
  if (message.includes('permission-denied') || message.includes('insufficient permissions')) {
    toast.error(`Security Access Denied: You do not have permission to ${operationType} this record.`);
  } else {
    toast.error(`System Error: Failed to ${operationType} data. Please try again.`);
  }
  
  throw new Error(JSON.stringify(errInfo));
}
