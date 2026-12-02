/**
 * Convert a command-line value to a number.
 *
 * Unlike `Number.parseFloat`, the whole value must be numeric: `"3000abc"` and
 * `"12px"` give `NaN` instead of silently dropping the trailing text, and an
 * empty value is `NaN` rather than `0`.
 *
 * @internal
 */
export function toNumber(value: string): number {
  const trimmed = value.trim();
  return trimmed === '' ? Number.NaN : Number(trimmed);
}
