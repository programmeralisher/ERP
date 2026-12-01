/** Display name used in headers, PDFs and WhatsApp messages. Set from the signed-in user's name. */
let brandName = "ERP";

export const setBrandName = (name: string) => {
  brandName = name.trim() || "ERP";
};
export const getBrandName = () => brandName;
