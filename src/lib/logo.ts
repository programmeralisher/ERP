/**
 * The shop's logo: an emoji or a picture from the gallery, kept on this device.
 * "" means the app's own mark.
 */
import * as React from "react";

export const LOGO_EMOJIS = [
  ["🏪", "Shop"],
  ["💊", "Pharmacy"],
  ["✈️", "Travel"],
  ["🚗", "Car"],
  ["🏍️", "Bike"],
  ["🛒", "Grocery"],
  ["👕", "Clothing"],
  ["📱", "Mobile"],
  ["🍔", "Food"],
  ["🔧", "Hardware"],
  ["📚", "Books"],
  ["💎", "Jewellery"],
] as const;

const keyOf = (shopId: string) => `erp-logo:${shopId}`;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useLogo = (shopId: string) =>
  React.useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(keyOf(shopId)) ?? "",
    () => "",
  );

export function setLogo(shopId: string, value: string) {
  if (value) window.localStorage.setItem(keyOf(shopId), value);
  else window.localStorage.removeItem(keyOf(shopId));
  listeners.forEach((l) => l());
}

/** Crops a picture to a small square, so it fits in device storage. */
export async function toLogoImage(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
  image.close();
  return canvas.toDataURL("image/png");
}
