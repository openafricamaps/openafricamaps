/**
 * Nettoyage et formatage strict du numéro de téléphone malien
 */
export function cleanPhoneNumber(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 8) {
    return `+223 ${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 8)}`;
  }
  if (digits.length === 11 && digits.startsWith('223')) {
    const local = digits.slice(3);
    return `+223 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
  }
  if (digits.length >= 8) {
    return rawPhone.trim();
  }
  return null;
}
