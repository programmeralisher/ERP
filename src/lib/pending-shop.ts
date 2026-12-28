/** An owner's shop details, kept on this device until their email is verified. */
import type { ShopForm } from "./shop";
import type { Place } from "./sign-ins";

const KEY = "erp-pending-shop";

export interface PendingShop {
  email: string;
  form: ShopForm;
  place: Place | null;
}

export function stashShop(email: string, form: ShopForm, place: Promise<Place | null>) {
  const save = (p: Place | null) =>
    window.localStorage.setItem(KEY, JSON.stringify({ email, form, place: p }));
  save(null);
  // The location question may still be on screen.
  void place.then((p) => p && readShop(email) && save(p));
}

export function readShop(email: string): PendingShop | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as PendingShop | null;
    return saved?.email.toLowerCase() === email.toLowerCase() ? saved : null;
  } catch {
    return null;
  }
}

export const forgetShop = () => window.localStorage.removeItem(KEY);
