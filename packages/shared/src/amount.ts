/**
 * Parsing for money the user types or pastes. Both apps use this, so the same
 * text always means the same amount.
 *
 * Vietnamese and English swap the meaning of "." and ",", so the separator
 * alone is ambiguous. Rules:
 *   - both present         -> the last one is the decimal: 1,234.56 / 1.234,56
 *   - one kind, repeated   -> thousands: 1.500.000
 *   - one, then 3 digits   -> thousands: 50,000 / 50.000 (money has no 3-digit cents)
 *   - otherwise            -> decimal: 12,5 / 12.50 / 0.125
 *
 * Don't use it for rates or quantities, where 1.125 is a normal value.
 * Returns 0 for empty text and NaN for malformed text.
 */
export function parseMoneyText(raw: string): number {
  const text = raw.replace(/[^\d.,]/g, "");
  if (!text) return 0;

  const decimal = decimalSeparator(text);
  const [whole = "", fraction = "", ...extra] = decimal ? text.split(decimal) : [text];
  if (extra.length > 0) return NaN;

  const digits = whole.replace(/[.,]/g, "");
  if (!digits && !fraction) return NaN;
  // The whole part must be plain digits or well-formed groups of three.
  if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return NaN;
  return Number(`${digits || "0"}.${fraction || "0"}`);
}

function decimalSeparator(text: string): "." | "," | null {
  const dot = text.lastIndexOf(".");
  const comma = text.lastIndexOf(",");
  if (dot === -1 && comma === -1) return null;
  if (dot !== -1 && comma !== -1) return dot > comma ? "." : ",";

  const separator = dot !== -1 ? "." : ",";
  if (text.indexOf(separator) !== text.lastIndexOf(separator)) return null;
  return /^[1-9]\d{0,2}[.,]\d{3}$/.test(text) ? null : separator;
}

/** Keeps only the characters parseMoneyText understands, for live inputs. */
export function sanitizeMoneyInput(raw: string): string {
  return raw.replace(/[^\d.,]/g, "");
}
