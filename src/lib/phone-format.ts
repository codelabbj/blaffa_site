/** Numéro pour API (enregistrement / envoi) — jamais de préfixe "+". */
export function formatPhoneForApi(phoneNumber: string, indication?: string): string {
  const digits = phoneNumber.replace(/\s+/g, '').replace(/^\+/, '');
  const code = (indication || '').replace(/^\+/, '');
  if (!code) return digits;
  if (digits.startsWith(code)) return digits;
  return `${code}${digits}`;
}

/** Affichage — préfixe "+" uniquement visuel si absent. */
export function formatPhoneForDisplay(phoneNumber: string, indication?: string): string {
  const apiFormat = formatPhoneForApi(phoneNumber, indication);
  if (!apiFormat) return phoneNumber;
  return apiFormat.startsWith('+') ? apiFormat : `+${apiFormat}`;
}
