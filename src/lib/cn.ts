type ClassValue = string | false | null | undefined;

/** Junta classes condicionais. Sem tailwind-merge: os componentes daqui nao
 *  sobrescrevem utilitarios uns dos outros, entao a concatenacao basta. */
export function cn(...parts: ClassValue[]): string {
  return parts.filter(Boolean).join(" ");
}
