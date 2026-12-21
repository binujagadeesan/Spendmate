/**
 * Normalizes a mobile number string to digits with an optional leading '+'.
 * Returns '' for empty/whitespace-only input.
 */
export function normalizeMobile(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

/**
 * Validates an optional mobile number input (empty allowed; otherwise 7-15 digits
 * to support international numbers across all countries).
 */
export function isValidMobileInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/^\+?[0-9\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Builds equivalent lookup forms for a mobile number so users can sign in
 * with or without a leading '+' / country code.
 */
export function mobileLookupCandidates(raw: string): string[] {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return [];
  const set = new Set<string>([normalizeMobile(trimmed), digits, `+${digits}`]);
  if (digits.length === 10) {
    set.add(`+91${digits}`);
    set.add(`91${digits}`);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    set.add(local);
    set.add(`+${digits}`);
  }
  return Array.from(set).filter(Boolean);
}

/**
 * Returns true if the login identifier looks like a mobile number rather than an email.
 */
export function looksLikeMobile(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  if (!/^\+?[0-9\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}
