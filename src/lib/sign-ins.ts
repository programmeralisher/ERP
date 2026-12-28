/**
 * Records who signed up or logged in, when, and from where, for the admin portal.
 * The browser asks for permission first; refusing never stops anyone getting in.
 */
import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { deviceCountry } from "./activity";
import { auth, db } from "./firebase";

export type SignInKind = "signup" | "login";

export interface Place {
  lat: number;
  lng: number;
  /** Metres. */
  accuracy: number;
}

// About 100 metres: enough to know the area, without storing an exact spot.
const round = (n: number) => Math.round(n * 1000) / 1000;

/** The device's location, or null if it is refused, unavailable or ignored for a minute. */
export function locate(): Promise<Place | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    // The browser's own timeout does not count the time its question is on screen.
    window.setTimeout(() => resolve(null), 60_000);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: round(coords.latitude),
          lng: round(coords.longitude),
          accuracy: Math.max(100, Math.round(coords.accuracy)),
        }),
      () => resolve(null),
      { timeout: 20_000, maximumAge: 10 * 60_000 },
    );
  });
}

/** Call once signed in. Never fails, and need not be waited for. */
export async function recordSignIn(kind: SignInKind, place: Promise<Place | null>) {
  const user = auth.currentUser;
  if (!user) return;
  // The oldest of 20 slots is reused, so the history cannot grow without limit.
  const ref = doc(db, "signIns", `${user.uid}_${Math.floor(Date.now() / 60_000) % 20}`);
  // Saved first, so it is kept even if the location question goes unanswered.
  // Signing in restarts the connection, which can send this twice. The rules refuse
  // the second copy, so an error here does not mean the record is missing.
  await setDoc(ref, {
    uid: user.uid,
    email: user.email,
    kind,
    at: serverTimestamp(),
    country: deviceCountry(),
    location: null,
  }).catch((err) => console.warn("Sign-in refused or already recorded", err));
  const location = await place;
  if (location)
    await updateDoc(ref, { location }).catch((err) => console.warn("Location not recorded", err));
}
