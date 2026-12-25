/** The only file the UI talks to for authentication (Firebase Email/Password). */
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth } from "./firebase";

export interface AuthUser {
  uid: string;
  email: string;
}

export class AuthError extends Error {}

export const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const messages: Record<string, string> = {
  "auth/email-already-in-use":
    "An account with this email already exists. Log in instead, then finish joining.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/weak-password": "Please choose a stronger password.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/network-request-failed": "No internet connection.",
  "auth/operation-not-allowed":
    "Email/password sign-in is not enabled in the Firebase console yet.",
  "auth/configuration-not-found": "Authentication is not set up in the Firebase console yet.",
};

/** Turns any error from Firebase into a sentence we can show. */
export function errorMessage(err: unknown, fallback: string) {
  if (err instanceof AuthError) return err.message;
  if (err instanceof FirebaseError) return messages[err.code] ?? `${fallback} (${err.code})`;
  return fallback;
}

export async function signUp(email: string, password: string): Promise<AuthUser> {
  if (!validateEmail(email)) throw new AuthError("Please enter a valid email address.");
  if (password.length < 8) throw new AuthError("Password must be at least 8 characters.");
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return { uid: user.uid, email: user.email ?? "" };
}

export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export const signOut = () => firebaseSignOut(auth);

export async function resetPassword(email: string) {
  if (!validateEmail(email)) throw new AuthError("Enter your email address first.");
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    // Stay silent, so this cannot be used to find out which emails have accounts.
    if (!(err instanceof FirebaseError && err.code === "auth/user-not-found")) throw err;
  }
}

/** Removes a just-created account when joining or creating a shop fails. */
export async function discardNewAccount() {
  if (auth.currentUser) await deleteUser(auth.currentUser);
}

/** Re-checks the current user's password (used before destructive actions). */
export async function reauthenticate(password: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user?.email || !password) return false;
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    return true;
  } catch {
    return false;
  }
}

export function onAuthChange(cb: (user: AuthUser | null) => void): () => void {
  return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email ?? "" } : null));
}
