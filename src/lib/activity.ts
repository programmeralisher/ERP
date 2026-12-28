/** Records when an account last opened the app, and roughly where, for the admin portal. */
import * as React from "react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const EVERY = 60 * 60 * 1000;

type RegionLocale = Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };

/**
 * The country of the device's time zone, such as "PK"; "" if unknown. An estimate,
 * but it needs no location permission and no outside service.
 */
export function deviceCountry() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of letters)
    for (const b of letters) {
      const locale = new Intl.Locale(`und-${a}${b}`) as RegionLocale;
      const zones = locale.getTimeZones?.() ?? locale.timeZones ?? [];
      if (zones.includes(zone)) return a + b;
    }
  const region = new Intl.Locale(navigator.language).region ?? "";
  return region.length === 2 ? region : "";
}

/** At most one write an hour, to save battery and quota. */
export function useActivity(uid: string) {
  React.useEffect(() => {
    const key = `erp-active:${uid}`;
    const record = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - Number(window.localStorage.getItem(key)) < EVERY) return;
      window.localStorage.setItem(key, String(Date.now()));
      setDoc(doc(db, "activity", uid), {
        lastActiveAt: serverTimestamp(),
        country: deviceCountry(),
      }).catch(() => window.localStorage.removeItem(key));
    };
    record();
    document.addEventListener("visibilitychange", record);
    window.addEventListener("online", record);
    return () => {
      document.removeEventListener("visibilitychange", record);
      window.removeEventListener("online", record);
    };
  }, [uid]);
}
