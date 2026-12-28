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
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { normalizePhone } from "./phone";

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

/** Signs a worker up, or back in if the number already has this password. */
export async function workerAccount(phone: string, password: string) {
  const email = await phoneEmail(phone);
  try {
    return { user: await signUp(email, password), created: true };
  } catch (err) {
    if (!(err instanceof FirebaseError && err.code === "auth/email-already-in-use")) throw err;
    try {
      const { user } = await signInWithEmailAndPassword(auth, email, password);
      return { user: toUser(user), created: false };
    } catch {
      throw new AuthError(
        "This number already has an account. Log in with its password, or ask your shop owner to reset it.",
      );
    }
  }
}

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
  return toUser(user);
}

/**
 * Firebase signs in by email only, so an admin username stands for an address at
 * the app's own domain. The address grants nothing by itself: see lib/admin.ts.
 */
const ADMIN_DOMAIN = "@b2b-erp-d0096.web.app";
export const isAdminEmail = (email: string) => email.endsWith(ADMIN_DOMAIN);
export const adminUsername = (email: string) => email.replace(ADMIN_DOMAIN, "");

/**
 * Workers sign in with a phone number. Firebase needs an email address, so the
 * number stands for one that no mailbox sits behind. The counter after it goes up
 * when the owner resets a forgotten password, which frees the number to sign up again.
 */
const PHONE_DOMAIN = "@phone.b2b-erp-d0096.web.app";
export const isPhoneEmail = (email: string) => email.endsWith(PHONE_DOMAIN);

export async function phoneEmail(phone: string) {
  const reset = await getDoc(doc(db, "phoneLogins", phone));
  return `p${phone}.${Number(reset.data()?.["n"] ?? 0)}${PHONE_DOMAIN}`;
}

/** The address behind what was typed as email, phone number or admin username. */
export async function loginEmail(login: string) {
  const name = login.trim();
  if (name.includes("@")) return name;
  const phone = normalizePhone(name);
  return phone ? phoneEmail(phone) : name.toLowerCase() + ADMIN_DOMAIN;
}

export async function signIn(login: string, password: string) {
  await signInWithEmailAndPassword(auth, await loginEmail(login), password);
}

export async function changePassword(current: string, next: string) {
  if (next.length < 8) throw new AuthError("The new password needs at least 8 characters.");
  if (!(await reauthenticate(current)))
    throw new AuthError("The current password is wrong, or there is no internet connection.");
  await updatePassword(auth.currentUser!, next);
}

/** Fetches a new login token and restarts nothing else. */
export const renewToken = async () => {
  await auth.currentUser?.getIdToken(true);
};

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
