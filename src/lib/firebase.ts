import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

// These values identify the project and are meant to be public. Access is
// controlled by Firebase Authentication and firestore.rules, not by hiding them.
const firebaseConfig = {
  apiKey: "AIzaSyBXtbfBJzxuZPeBLdBbCAaolOIdssuUzw0",
  authDomain: "b2b-erp-d0096.firebaseapp.com",
  projectId: "b2b-erp-d0096",
  storageBucket: "b2b-erp-d0096.firebasestorage.app",
  messagingSenderId: "369346418426",
  appId: "1:369346418426:web:bcbe2ee4ae2e1b758bdb43",
  measurementId: "G-P6J5EDHNJB",
};

const fresh = getApps().length === 0;
export const app = fresh ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const db = getFirestore(app);

const useEmulators = import.meta.env["VITE_FIREBASE_EMULATORS"] === "true";

if (fresh && useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8085);
}

// Analytics only works in a browser.
if (fresh && !useEmulators && typeof window !== "undefined") {
  isSupported()
    .then((ok) => ok && getAnalytics(app))
    .catch(() => {});
}
