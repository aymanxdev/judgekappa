export type AgreementBand = 'poor' | 'weak' | 'moderate' | 'strong';

/**
 * Agreement bands used everywhere judgekappa prints a kappa or alpha. These are
 * deliberately coarse and slightly stricter than the classic Landis and Koch
 * table, because an LLM judge that lands at 0.5 is not something to ship.
 *
 *   poor      < 0.40
 *   weak      0.40 to 0.60
 *   moderate  0.60 to 0.80
 *   strong    > 0.80
 */
export const BANDS: ReadonlyArray<{ max: number; label: AgreementBand }> = [
  { max: 0.4, label: 'poor' },
  { max: 0.6, label: 'weak' },
  { max: 0.8, label: 'moderate' },
  { max: Number.POSITIVE_INFINITY, label: 'strong' },
];

export function band(value: number): AgreementBand | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  for (const b of BANDS) {
    if (value < b.max) {
      return b.label;
    }
  }
  return 'strong';
}
