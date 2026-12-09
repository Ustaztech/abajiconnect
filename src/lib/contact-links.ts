export function normalizeWhatsappNumber(phone: string) {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (trimmed.startsWith("+")) return digits.length >= 8 ? digits : null;
  if (digits.startsWith("00")) return digits.length >= 10 ? digits.slice(2) : null;
  if (digits.startsWith("234")) return digits.length >= 10 ? digits : null;
  if (digits.startsWith("0")) {
    const nationalNumber = digits.slice(1);
    return nationalNumber.length >= 7 ? `234${nationalNumber}` : null;
  }
  return digits.length >= 7 ? `234${digits}` : null;
}

export function buildWhatsappLink(phone: string, message?: string) {
  const number = normalizeWhatsappNumber(phone);
  if (!number) return null;
  const url = new URL(`https://wa.me/${number}`);
  if (message) url.searchParams.set("text", message);
  return url.toString();
}
