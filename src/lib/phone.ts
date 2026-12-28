/**
 * Phone numbers as digits with the country code. A number starting with 0 is taken
 * to be Pakistani; others need + or 00 and their country code.
 */
export function normalizePhone(text: string): string | null {
  if (!/^\s*\+?[\d\s()-]+$/.test(text)) return null;
  const plus = text.trim().startsWith("+");
  let digits = text.replace(/\D/g, "");
  if (!plus && digits.startsWith("00")) digits = digits.slice(2);
  else if (!plus && digits.startsWith("0")) digits = "92" + digits.slice(1);
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}
