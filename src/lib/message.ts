/** The shop's WhatsApp bill message. The words in braces are filled in for each customer. */
export const DEFAULT_TEMPLATE =
  "Assalam o Alaikum {name}, your bill at {shop} for {month} is {amount}. Kindly clear your payment. Shukriya.";

export const PLACEHOLDERS = ["name", "amount", "shop", "month"] as const;
export const MAX_TEMPLATE = 1000;

export const fillTemplate = (
  template: string,
  values: Record<(typeof PLACEHOLDERS)[number], string>,
) =>
  (template.trim() || DEFAULT_TEMPLATE).replace(
    /\{(name|amount|shop|month)\}/g,
    (_, key: (typeof PLACEHOLDERS)[number]) => values[key],
  );
