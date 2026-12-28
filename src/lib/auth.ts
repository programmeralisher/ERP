/** The only file the UI talks to for authentication (Firebase Email/Password). */
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  type User,
} from "firebase/auth";
import { auth } from "./firebase";

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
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
  return toUser(user);
}

const toUser = (u: User): AuthUser => ({
  uid: u.uid,
  email: u.email ?? "",
  emailVerified: u.emailVerified,
});

export async function sendVerification() {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}

/** The security rules read "verified" from the login token, which can lag behind. */
async function refreshToken(user: User) {
  const { claims } = await user.getIdTokenResult();
  if (!claims["email_verified"]) await user.getIdToken(true);
}

/** Asks Firebase whether the link has been clicked. */
export async function checkVerification(): Promise<AuthUser | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  if (user.emailVerified) await refreshToken(user);
  return toUser(user);
}

/**
 * Firebase signs in by email only, so an admin username stands for an address at
 * the app's own domain. The address grants nothing by itself: see lib/admin.ts.
 */
const ADMIN_DOMAIN = "@b2b-erp-d0096.web.app";
export const isAdminEmail = (email: string) => email.endsWith(ADMIN_DOMAIN);
export const adminUsername = (email: string) => email.replace(ADMIN_DOMAIN, "");

/** The email address behind what was typed as "Email or username". */
export function loginEmail(login: string) {
  const name = login.trim();
  return name.includes("@") ? name : name.toLowerCase() + ADMIN_DOMAIN;
}

export async function signIn(login: string, password: string) {
  await signInWithEmailAndPassword(auth, loginEmail(login), password);
}

export async function changePassword(current: string, next: string) {
  if (next.length < 8) throw new AuthError("The new password needs at least 8 characters.");
  if (!(await reauthenticate(current)))
    throw new AuthError("The current password is wrong, or there is no internet connection.");
  await updatePassword(auth.currentUser!, next);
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
  return onAuthStateChanged(auth, async (u) => {
    // Offline, the refresh fails; the next check tries again.
    if (u?.emailVerified) await refreshToken(u).catch(() => {});
    cb(u ? toUser(u) : null);
  });
}
