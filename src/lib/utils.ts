/**
 * Fusionne les classes CSS (filtre les valeurs vides).
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}
