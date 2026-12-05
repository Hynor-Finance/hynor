/**
 * CNPJ: validation and the one printed form. No imports on purpose — the
 * ticker normalizer (`portfolio/csv.ts`) and the CVM reader both use it.
 */

/** Any typing of a CNPJ (`12.345.678/0001-90`, `12345678000190`) → 14 digits, or null if invalid. */
export function normalizeCnpj(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) return null;
  const check = (base: string) => {
    const weights = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = [...base].reduce((total, digit, index) => total + Number(digit) * weights[index]!, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const first = check(digits.slice(0, 12));
  const second = check(digits.slice(0, 12) + first);
  return digits.endsWith(`${first}${second}`) ? digits : null;
}

/** `12345678000190` → `12.345.678/0001-90`. */
export function formatCnpj(digits: string): string {
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}
