/**
 * Auth service — the ONLY file the UI talks to for authentication.
 *
 * Right now it uses a DEV-ONLY local adapter (accounts live in this browser's
 * localStorage, passwords are PBKDF2-hashed). This is a placeholder so the
 * login/signup UI can be built and tested.
 *
 * When Firebase is connected, replace the body of each exported function with
 * the Firebase equivalent (see src/lib/auth.firebase.example.ts). The function
 * signatures below must stay the same, so no UI code changes are needed.
 */

export interface AuthUser {
  uid: string;
  email: string;
  name: string;
}

export class AuthError extends Error {}

type Listener = (user: AuthUser | null) => void;

const USERS_KEY = "erp-dev-users-v1";
const SESSION_KEY = "erp-dev-session-v1";
const listeners = new Set<Listener>();

interface StoredUser extends AuthUser {
  salt: string;
  hash: string;
}

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(b instanceof Uint8Array ? b : new Uint8Array(b))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");

async function hashPassword(password: string, saltHex: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 150_000 },
    key,
    256,
  );
  return toHex(bits);
}

const readUsers = (): StoredUser[] => {
  try {
    return JSON.parse(window.localStorage.getItem(USERS_KEY) || "[]");
  } catch {
    return [];
  }
};
const writeUsers = (u: StoredUser[]) => window.localStorage.setItem(USERS_KEY, JSON.stringify(u));

const publicUser = ({ uid, email, name }: StoredUser): AuthUser => ({ uid, email, name });

function setSession(user: AuthUser | null) {
  if (user) window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  else window.localStorage.removeItem(SESSION_KEY);
  listeners.forEach((l) => l(user));
}

export const validateEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export async function signUp(name: string, email: string, password: string): Promise<AuthUser> {
  const e = email.trim().toLowerCase();
  if (!name.trim()) throw new AuthError("Please enter your name.");
  if (!validateEmail(e)) throw new AuthError("Please enter a valid email address.");
  if (password.length < 8) throw new AuthError("Password must be at least 8 characters.");
  const users = readUsers();
  if (users.some((u) => u.email === e))
    throw new AuthError("An account with this email already exists.");
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const user: StoredUser = {
    uid: crypto.randomUUID(),
    email: e,
    name: name.trim(),
    salt,
    hash: await hashPassword(password, salt),
  };
  writeUsers([...users, user]);
  const pub = publicUser(user);
  setSession(pub);
  return pub;
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const e = email.trim().toLowerCase();
  const user = readUsers().find((u) => u.email === e);
  if (!user || (await hashPassword(password, user.salt)) !== user.hash)
    throw new AuthError("Incorrect email or password.");
  const pub = publicUser(user);
  setSession(pub);
  return pub;
}

export async function signOut(): Promise<void> {
  setSession(null);
}

/** Re-checks the current user's password (used before destructive actions). */
export async function reauthenticate(password: string): Promise<boolean> {
  const session = getCurrentUser();
  if (!session) return false;
  const user = readUsers().find((u) => u.uid === session.uid);
  return !!user && (await hashPassword(password, user.salt)) === user.hash;
}

export function getCurrentUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(window.localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

/** Subscribe to auth changes. Fires once immediately with the current user. */
export function onAuthChange(cb: Listener): () => void {
  listeners.add(cb);
  cb(getCurrentUser());
  return () => {
    listeners.delete(cb);
  };
}
