/**
 * Shops and their members.
 *
 *   users/{uid}                    one membership per account
 *   activity/{uid}                 when the account last opened the app
 *   signIns/{id}                   one per sign-up and login, with location if allowed
 *   admins/{uid}                   portal admins, added in the Firebase console
 *   shops/{shopId}                 name, owner, WhatsApp number, plan, access
 *   shops/{shopId}/private/secret  secret key (owner only)
 *   shops/{shopId}/customers/{id}  credit ledgers
 *   shops/{shopId}/inventory/{id}  POS inventory
 *   shops/{shopId}/auditLogs/{id}  append-only history
 *   shops/{shopId}/proofs/{uid}    the secret key, as typed to erase an entry
 *   shopCodes/{code}               the Shop ID an owner chose, pointing to the shop
 *   shopContacts/{shopId}          who to ask when blocked
 *   phoneLogins/{phone}            how often a worker's login was reset
 */
import * as React from "react";
import { FirebaseError } from "firebase/app";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { AuthError, type AuthUser } from "./auth";
import { db } from "./firebase";
import type { Perm, Perms } from "./perms";

export type Role = "owner" | "worker";
export type Status = "pending" | "approved" | "blocked";

export interface Member {
  uid: string;
  shopId: string;
  name: string;
  email: string;
  /** Workers who sign in by phone number; "" otherwise. */
  phone: string;
  role: Role;
  status: Status;
  requestedAt: Date | null;
  /** What the owner lets a worker do in the POS. */
  perms: Partial<Perms>;
}

export interface Shop {
  id: string;
  name: string;
  ownerId: string;
  whatsapp: string;
  /** The Shop ID the owner chose; "" while it is still the generated one. */
  code: string;
  /** WhatsApp bill message; "" for the standard one. */
  template: string;
  /** Percent added to every bill; 0 for none. */
  tax: number;
  // Set from the admin portal only.
  plan: Plan;
  disabled: boolean;
  deletedAt: Date | null;
}

export type Plan = "free" | "subscription";

export const toShop = (id: string, d: Record<string, unknown>): Shop => ({
  id,
  name: String(d["name"]),
  ownerId: String(d["ownerId"]),
  whatsapp: String(d["whatsapp"] ?? ""),
  code: String(d["code"] ?? ""),
  template: String(d["template"] ?? ""),
  tax: typeof d["tax"] === "number" ? d["tax"] : 0,
  plan: d["plan"] === "subscription" ? "subscription" : "free",
  disabled: d["disabled"] === true,
  deletedAt: d["deletedAt"] instanceof Timestamp ? d["deletedAt"].toDate() : null,
});

export const MIN_KEY_LENGTH = 4;

export const toMember = (uid: string, data: Record<string, unknown>): Member => ({
  uid,
  shopId: String(data["shopId"]),
  name: String(data["name"]),
  email: String(data["email"]),
  phone: String(data["phone"] ?? ""),
  role: data["role"] as Role,
  status: data["status"] as Status,
  requestedAt: data["requestedAt"] instanceof Timestamp ? data["requestedAt"].toDate() : null,
  perms: (data["perms"] ?? {}) as Partial<Perms>,
});

// Short enough to read out to a worker; no look-alike characters.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newShopId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => ALPHABET[n % 32]).join("");

function checkKey(key: string) {
  if (key.trim().length < MIN_KEY_LENGTH)
    throw new AuthError(`The secret key needs at least ${MIN_KEY_LENGTH} characters.`);
}

export interface ShopForm {
  mode: "create" | "join";
  shopName: string;
  shopId: string;
  secretKey: string;
  name: string;
  phone: string;
}

export const emptyShopForm: ShopForm = {
  mode: "create",
  shopName: "",
  shopId: "",
  secretKey: "",
  name: "",
  phone: "",
};

export function checkShopForm(f: ShopForm) {
  if (!f.name.trim()) throw new AuthError("Please enter your name.");
  if (f.mode === "create" && !f.shopName.trim()) throw new AuthError("Please enter a shop name.");
  if (f.mode === "join" && !f.shopId.trim()) throw new AuthError("Please enter the Shop ID.");
  checkKey(f.secretKey);
}

export async function createOrJoinShop(user: AuthUser, f: ShopForm, phone = "") {
  checkShopForm(f);
  const membership = {
    name: f.name.trim(),
    email: user.email,
    requestedAt: serverTimestamp(),
  };

  if (f.mode === "create") {
    const shopId = newShopId();
    const batch = writeBatch(db);
    batch.set(doc(db, "shops", shopId), {
      name: f.shopName.trim(),
      ownerId: user.uid,
      whatsapp: "",
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, "shops", shopId, "private", "secret"), { key: f.secretKey.trim() });
    batch.set(doc(db, "users", user.uid), {
      ...membership,
      shopId,
      role: "owner",
      status: "approved",
    });
    await batch.commit();
    return;
  }

  const typed = f.shopId.trim().toUpperCase();
  const chosen = await getDoc(doc(db, "shopCodes", typed));
  try {
    // The security rules compare joinKey with the shop's secret key.
    await setDoc(doc(db, "users", user.uid), {
      ...membership,
      ...(phone ? { phone } : {}),
      shopId: String(chosen.data()?.["shopId"] ?? typed),
      role: "worker",
      status: "pending",
      joinKey: f.secretKey.trim(),
    });
  } catch (err) {
    if (err instanceof FirebaseError && err.code === "permission-denied")
      throw new AuthError("Incorrect Shop ID or secret key. Check both with the shop owner.");
    throw err;
  }
}

export type Profile =
  | { state: "loading" }
  | { state: "error"; code: string }
  | { state: "none" }
  | { state: "ready"; member: Member };

/** Live membership of the signed-in account. */
export function useProfile(uid: string | null): Profile {
  const [result, setResult] = React.useState<{ uid: string; profile: Profile } | null>(null);

  React.useEffect(() => {
    if (!uid) return;
    const set = (profile: Profile) => setResult({ uid, profile });
    return onSnapshot(
      doc(db, "users", uid),
      { includeMetadataChanges: true },
      (snap) => {
        // Wait for the server: a local write may still be rejected by the rules.
        if (snap.metadata.hasPendingWrites) return;
        const data = snap.data();
        if (data) set({ state: "ready", member: toMember(uid, data) });
        else if (!snap.metadata.fromCache) set({ state: "none" });
      },
      (err) => set({ state: "error", code: err.code }),
    );
  }, [uid]);

  return result && result.uid === uid ? result.profile : { state: "loading" };
}

export function useShop(shopId: string): Shop | null {
  const [shop, setShop] = React.useState<Shop | null>(null);
  React.useEffect(
    () =>
      onSnapshot(
        doc(db, "shops", shopId),
        (snap) => {
          const d = snap.data();
          if (d) setShop(toShop(shopId, d));
        },
        () => setShop(null),
      ),
    [shopId],
  );
  return shop;
}

/** Owner only. */
export function useMembers(shopId: string) {
  const [members, setMembers] = React.useState<Member[]>([]);
  React.useEffect(
    () =>
      onSnapshot(
        query(collection(db, "users"), where("shopId", "==", shopId)),
        (snap) => setMembers(snap.docs.map((d) => toMember(d.id, d.data()))),
        () => setMembers([]),
      ),
    [shopId],
  );
  return members;
}

/** Owner only. */
export function useSecretKey(shopId: string) {
  const [key, setKey] = React.useState("");
  React.useEffect(
    () =>
      onSnapshot(
        doc(db, "shops", shopId, "private", "secret"),
        (snap) => setKey(snap.data()?.["key"] ?? ""),
        () => setKey(""),
      ),
    [shopId],
  );
  return key;
}

export async function updateSecretKey(shopId: string, key: string) {
  checkKey(key);
  await setDoc(doc(db, "shops", shopId, "private", "secret"), { key: key.trim() });
}

export const setMemberStatus = (uid: string, status: Status) =>
  updateDoc(doc(db, "users", uid), { status, joinKey: deleteField() });

export const renameMember = (uid: string, name: string) =>
  updateDoc(doc(db, "users", uid), { name: name.trim() });

export const removeMember = (uid: string) => deleteDoc(doc(db, "users", uid));

export const setShopWhatsapp = (shopId: string, whatsapp: string) =>
  updateDoc(doc(db, "shops", shopId), { whatsapp });

export const setShopTemplate = (shopId: string, template: string) =>
  updateDoc(doc(db, "shops", shopId), { template: template.trim() });

export const setShopTax = (shopId: string, tax: number) =>
  updateDoc(doc(db, "shops", shopId), { tax });

export const setMemberPerm = (uid: string, perm: Perm, allowed: boolean) =>
  updateDoc(doc(db, "users", uid), { [`perms.${perm}`]: allowed });

export const SHOP_CODE = /^[A-Z0-9]{4,20}$/;

/** Owner only. Workers use the new ID to join; nothing else about the shop moves. */
export async function changeShopCode(shop: Shop, input: string) {
  const code = input.trim().toUpperCase();
  if (!SHOP_CODE.test(code))
    throw new AuthError("A Shop ID is 4 to 20 letters and numbers, without spaces.");
  if (code === (shop.code || shop.id)) return;
  const batch = writeBatch(db);
  batch.set(doc(db, "shopCodes", code), { shopId: shop.id });
  if (shop.code) batch.delete(doc(db, "shopCodes", shop.code));
  batch.update(doc(db, "shops", shop.id), { code });
  try {
    await batch.commit();
  } catch (err) {
    if (err instanceof FirebaseError && err.code === "permission-denied")
      throw new AuthError("That Shop ID is already taken. Choose another.");
    throw err;
  }
}

/** Writes only when something changed since this device last did. */
export function publishShopContact(shop: Shop, ownerName: string, ownerEmail: string) {
  const contact = { shopName: shop.name, ownerName, ownerEmail };
  const key = `erp-contact:${shop.id}`;
  const next = JSON.stringify(contact);
  if (window.localStorage.getItem(key) === next) return;
  setDoc(doc(db, "shopContacts", shop.id), contact).then(
    () => window.localStorage.setItem(key, next),
    () => {},
  );
}

export interface ShopContact {
  shopName: string;
  ownerName: string;
  ownerEmail: string;
}

export function useShopContact(shopId: string) {
  const [contact, setContact] = React.useState<ShopContact | null>(null);
  React.useEffect(
    () =>
      onSnapshot(
        doc(db, "shopContacts", shopId),
        (snap) => setContact((snap.data() as ShopContact | undefined) ?? null),
        () => setContact(null),
      ),
    [shopId],
  );
  return contact;
}

/**
 * Owner only, for a worker who forgot their password. The old login is left
 * behind and they sign up again with the same number.
 */
export async function resetWorkerLogin(member: Member) {
  const ref = doc(db, "phoneLogins", member.phone);
  const n = Number((await getDoc(ref)).data()?.["n"] ?? 0);
  const batch = writeBatch(db);
  batch.set(ref, { n: n + 1, uid: member.uid });
  batch.delete(doc(db, "users", member.uid));
  await batch.commit();
}
