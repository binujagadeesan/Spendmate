/**
 * Convert a rupee amount (e.g., 125.5) into integer paise (12550).
 */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error('Invalid monetary amount.');
  }
  return Math.round(rupees * 100);
}

/**
 * Convert integer paise into rupees rounded to 2 decimal places.
 */
export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Format integer paise as Indian Rupee display string (e.g. ₹1,380 or ₹1,380.50).
 */
export function formatInrFromPaise(paise: number): string {
  const rupees = paiseToRupees(paise);
  const hasDecimals = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);
}

/**
 * Split totalPaise equally across count participants, distributing any remainder
 * paise deterministically (1 paisa each to the first remainder slots) so the
 * sum of shares ALWAYS equals totalPaise.
 */
export function splitEqualPaise(totalPaise: number, count: number): number[] {
  if (!Number.isInteger(totalPaise) || totalPaise < 0) {
    throw new Error('totalPaise must be a non-negative integer.');
  }
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error('Participant count must be a positive integer.');
  }
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}
