import "server-only";

export function whatsappConfig() {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!phoneNumberId || !accessToken || !appSecret || !verifyToken || !process.env.SUPABASE_SECRET_KEY) return null;
  return { phoneNumberId, accessToken, appSecret, verifyToken };
}

/** Nomor bot untuk tautan wa.me (hanya angka, mis. 62812...). null = fitur belum dinyalakan. */
export function whatsappNumber(): string | null {
  const digits = (process.env.WHATSAPP_NUMBER ?? "").replace(/\D/g, "").replace(/^0/, "62");
  return digits && whatsappConfig() ? digits : null;
}
