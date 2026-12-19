import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from './config';

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Firebase authentication is not configured yet. Add real VITE_FIREBASE_* values in web/.env.local to sign in.',
    );
    this.name = 'FirebaseNotConfiguredError';
  }
}

export function subscribeToAuthChanges(callback: (user: User | null) => void): Unsubscribe {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) {
    return null;
  }
  return auth.currentUser.getIdToken();
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth || !isFirebaseConfigured) {
    throw new FirebaseNotConfiguredError();
  }
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const auth = getFirebaseAuth();
  if (!auth || !isFirebaseConfigured) {
    throw new FirebaseNotConfiguredError();
  }
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
  }
  return credential.user;
}

export async function logoutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return;
  }
  await signOut(auth);
}
