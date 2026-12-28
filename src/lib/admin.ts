/**
 * Admin portal data. An admin is an account with a document at admins/{uid}, which
 * can only be created in the Firebase console. Here a "user" is a shop owner: the
 * person who subscribes. Their workers are listed under them.
 */
import * as React from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { toast } from "sonner";
import { isAdminEmail, type AuthUser } from "./auth";
import { db } from "./firebase";
import { toMember, toShop, type Member, type Plan, type Shop } from "./shop";
import type { Place, SignInKind } from "./sign-ins";

export const INACTIVE_DAYS = 20;
export const NEW_DAYS = 30;

/** undefined while checking. Ordinary accounts are never looked up. */
export function useIsAdmin(user: AuthUser | null) {
  const uid = user && isAdminEmail(user.email) ? user.uid : null;
  const [found, setFound] = React.useState<{ uid: string; admin: boolean } | null>(null);
  React.useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, "admins", uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists() || !snap.metadata.fromCache) setFound({ uid, admin: snap.exists() });
      },
      () => setFound({ uid, admin: false }),
    );
  }, [uid]);
  if (!uid) return false;
  return found?.uid === uid ? found.admin : undefined;
}

export interface Activity {
  lastActiveAt: Date | null;
  country: string;
}

export interface Account {
  id: string; // the shop's id
  shop: Shop;
  owner: Member;
  workers: Member[];
  activity: Activity;
  active: boolean;
  isNew: boolean;
}

const within = (date: Date | null, days: number) =>
  !!date && Date.now() - date.getTime() < days * 24 * 60 * 60 * 1000;

function useAll<T>(path: string, convert: (id: string, data: Record<string, unknown>) => T) {
  const [all, setAll] = React.useState<Map<string, T> | null>(null);
  const read = React.useRef(convert);
  React.useEffect(
    () =>
      onSnapshot(
        collection(db, path),
        (snap) =>
          setAll(
            new Map(
              snap.docs.map((d) => [
                d.id,
                read.current(d.id, d.data({ serverTimestamps: "estimate" })),
              ]),
            ),
          ),
        () => toast.error(`Could not load ${path}. Check that the latest rules are published.`),
      ),
    [path],
  );
  return all;
}

const toActivity = (_: string, d: Record<string, unknown>): Activity => ({
  lastActiveAt: d["lastActiveAt"] instanceof Timestamp ? d["lastActiveAt"].toDate() : null,
  country: String(d["country"] ?? ""),
});
const NO_ACTIVITY: Activity = { lastActiveAt: null, country: "" };

export interface Accounts {
  live: Account[];
  deleted: Account[];
  activityOf: (uid: string) => Activity;
}

/** Every shop owner with their workers, newest first; null while loading. */
export function useAccounts(): Accounts | null {
  const shops = useAll("shops", toShop);
  const members = useAll("users", toMember);
  const activity = useAll("activity", toActivity);

  return React.useMemo(() => {
    if (!shops || !members || !activity) return null;
    const activityOf = (uid: string) => activity.get(uid) ?? NO_ACTIVITY;

    const workers = new Map<string, Member[]>();
    for (const m of members.values())
      if (m.role === "worker") workers.set(m.shopId, [...(workers.get(m.shopId) ?? []), m]);

    const all: Account[] = [];
    for (const shop of shops.values()) {
      const owner = members.get(shop.ownerId);
      if (!owner) continue;
      const seen = activityOf(owner.uid);
      all.push({
        id: shop.id,
        shop,
        owner,
        workers: workers.get(shop.id) ?? [],
        activity: seen,
        // Someone who has just signed up has not been away yet.
        active: within(seen.lastActiveAt ?? owner.requestedAt, INACTIVE_DAYS),
        isNew: within(owner.requestedAt, NEW_DAYS),
      });
    }
    all.sort((a, b) => Number(b.owner.requestedAt) - Number(a.owner.requestedAt));
    return {
      live: all.filter((a) => !a.shop.deletedAt),
      deleted: all.filter((a) => a.shop.deletedAt),
      activityOf,
    };
  }, [shops, members, activity]);
}

export interface SignIn {
  id: string;
  uid: string;
  email: string;
  kind: SignInKind;
  at: Date | null;
  country: string;
  location: Place | null;
}

/** The latest sign-ups and logins, newest first; null while loading. */
export function useSignIns(uids?: string[]) {
  const [list, setList] = React.useState<SignIn[] | null>(null);
  // Firestore accepts at most 30 people in one query.
  const only = uids?.slice(0, 30).join();
  React.useEffect(() => {
    const newest = [orderBy("at", "desc"), limit(20)];
    return onSnapshot(
      query(
        collection(db, "signIns"),
        ...(only ? [where("uid", "in", only.split(",")), ...newest] : newest),
      ),
      (snap) =>
        setList(
          snap.docs.map((d) => {
            const data = d.data({ serverTimestamps: "estimate" });
            return { ...data, id: d.id, at: data["at"]?.toDate() ?? null } as SignIn;
          }),
        ),
      () => toast.error("Could not load sign-ins."),
    );
  }, [only]);
  return list;
}

/** Matches an owner's name, email, shop name or Shop ID. */
export const matches = (a: Account, search: string) =>
  [a.owner.name, a.owner.email, a.shop.name, a.id, a.shop.code].some((v) =>
    v.toLowerCase().includes(search.trim().toLowerCase()),
  );

const shopRef = (id: string) => doc(db, "shops", id);
/** Locks the owner and all their workers out at once; nothing is erased. */
export const setDisabled = (id: string, disabled: boolean) => updateDoc(shopRef(id), { disabled });
export const setPlan = (id: string, plan: Plan) => updateDoc(shopRef(id), { plan });
export const deleteAccount = (id: string) =>
  updateDoc(shopRef(id), { deletedAt: serverTimestamp() });
export const restoreAccount = (id: string) => updateDoc(shopRef(id), { deletedAt: null });
export const setWorkerBlocked = (uid: string, blocked: boolean) =>
  updateDoc(doc(db, "users", uid), { status: blocked ? "blocked" : "approved" });

const names = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => (code ? (names.of(code) ?? code) : "Not known yet");

export const fmtSeen = (date: Date | null) =>
  date
    ? date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
    : "Not recorded yet";
