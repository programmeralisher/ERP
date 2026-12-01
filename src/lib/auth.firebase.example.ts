/**
 * REFERENCE ONLY — not imported anywhere.
 * Next step: `npm i firebase`, create src/lib/firebase.ts with initializeApp(config),
 * then paste these implementations over the dev adapter in auth.ts
 * (keep the same exported function names/signatures).
 *
 * import { initializeApp } from "firebase/app";
 * import {
 *   getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
 *   updateProfile, signOut as fbSignOut, onAuthStateChanged,
 *   EmailAuthProvider, reauthenticateWithCredential,
 * } from "firebase/auth";
 *
 * const auth = getAuth(initializeApp({ apiKey: import.meta.env.VITE_FIREBASE_API_KEY, ... }));
 * const map = (u) => u && { uid: u.uid, email: u.email ?? "", name: u.displayName ?? "" };
 *
 * export async function signUp(name, email, password) {
 *   const c = await createUserWithEmailAndPassword(auth, email, password);
 *   await updateProfile(c.user, { displayName: name });
 *   return map(c.user);
 * }
 * export async function signIn(email, password) {
 *   return map((await signInWithEmailAndPassword(auth, email, password)).user);
 * }
 * export const signOut = () => fbSignOut(auth);
 * export const onAuthChange = (cb) => onAuthStateChanged(auth, (u) => cb(map(u)));
 * export async function reauthenticate(password) {
 *   try {
 *     await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, password));
 *     return true;
 *   } catch { return false; }
 * }
 * // Map Firebase error codes (auth/invalid-credential, auth/email-already-in-use,
 * // auth/weak-password) to AuthError messages.
 */
export {};
