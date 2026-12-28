// Digits, with commas only where they group thousands (1,000,000) or lakhs (10,00,000).
const AMOUNT = /^(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/;

/** The amount typed, or null if it is not a plain positive number. */
export function parseAmount(text: string): number | null {
  const typed = text.trim();
  if (!AMOUNT.test(typed)) return null;
  const n = Number(typed.replace(/,/g, ""));
  return n > 0 && n <= 1_000_000_000 ? n : null;
}

export const invalidAmount = (text: string) =>
  `Invalid amount "${text}". Use numbers only, for example 2000 or 2,000.`;
