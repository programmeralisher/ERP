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
 */
import * as React from "react";
import { FirebaseError } from "firebase/app";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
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

export type Role = "owner" | "worker";
export type Status = "pending" | "approved" | "blocked";

export interface Member {
  uid: string;
  shopId: string;
  name: string;
  email: string;
  role: Role;
  status: Status;
  requestedAt: Date | null;
}

export interface Shop {
  id: string;
  name: string;
  ownerId: string;
  whatsapp: string;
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
  role: data["role"] as Role,
  status: data["status"] as Status,
  requestedAt: data["requestedAt"] instanceof Timestamp ? data["requestedAt"].toDate() : null,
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
}

export const emptyShopForm: ShopForm = {
  mode: "create",
  shopName: "",
  shopId: "",
  secretKey: "",
  name: "",
};

export function checkShopForm(f: ShopForm) {
  if (!f.name.trim()) throw new AuthError("Please enter your name.");
  if (f.mode === "create" && !f.shopName.trim()) throw new AuthError("Please enter a shop name.");
  if (f.mode === "join" && !f.shopId.trim()) throw new AuthError("Please enter the Shop ID.");
  checkKey(f.secretKey);
}

export async function createOrJoinShop(user: AuthUser, f: ShopForm) {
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

  try {
    // The security rules compare joinKey with the shop's secret key.
    await setDoc(doc(db, "users", user.uid), {
      ...membership,
      shopId: f.shopId.trim().toUpperCase(),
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
