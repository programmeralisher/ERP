/** The bill being made, and bills put aside, both kept on this device. */
export interface CartItem {
  id: string;
  pack: boolean;
  qty: string;
  price: string;
}

export interface Cart {
  lines: CartItem[];
  discount: string;
}

export interface HeldBill extends Cart {
  key: string;
  note: string;
  at: string;
}

export const emptyCart: Cart = { lines: [], discount: "" };

const read = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) =>
  window.localStorage.setItem(key, JSON.stringify(value));

export const readCart = (userId: string) => read<Cart>(`erp-cart:${userId}`, emptyCart);
export const saveCart = (userId: string, cart: Cart) => write(`erp-cart:${userId}`, cart);
export const readHeld = (shopId: string) => read<HeldBill[]>(`erp-held:${shopId}`, []);
export const saveHeld = (shopId: string, held: HeldBill[]) => write(`erp-held:${shopId}`, held);
