/** A message for the login screen that has to survive a reload. */
const KEY = "erp-login-notice";

export const setLoginNotice = (text: string) => window.sessionStorage.setItem(KEY, text);

export function takeLoginNotice() {
  const text = window.sessionStorage.getItem(KEY) ?? "";
  // Left until the next tick: React may ask twice while first drawing the screen.
  if (text) window.setTimeout(() => window.sessionStorage.removeItem(KEY));
  return text;
}
