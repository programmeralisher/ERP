/** What a worker may do in the POS. The owner may do all of it. */
export const PERMS = [
  { id: "edit", label: "Edit and remove products" },
  { id: "price", label: "Change selling prices" },
  { id: "discount", label: "Give discounts" },
  { id: "cancel", label: "Cancel bills and take returns" },
  { id: "stock", label: "Receive stock, suppliers, counts and cost prices" },
  { id: "reports", label: "See reports, cost and profit" },
] as const;

export type Perm = (typeof PERMS)[number]["id"];
export type Perms = Record<Perm, boolean>;

export const permsOf = (member: { role: "owner" | "worker"; perms: Partial<Perms> }): Perms =>
  Object.fromEntries(
    PERMS.map(({ id }) => [id, member.role === "owner" || member.perms[id] === true]),
  ) as Perms;
