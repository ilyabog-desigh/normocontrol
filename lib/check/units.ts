/** Twentieths of a point. 1440 twips = 1 inch = 25.4 mm. */
export const TWIP_PER_MM = 1440 / 25.4

export function mmToTwip(mm: number): number {
  return Math.round(mm * TWIP_PER_MM)
}

export function twipToMm(twip: number): number {
  return (twip * 25.4) / 1440
}

export function ptToTwip(pt: number): number {
  return Math.round(pt * 20)
}

export function twipToPt(twip: number): number {
  return twip / 20
}

export function nearly(actual: number, expected: number, tolerance: number): boolean {
  return Math.abs(actual - expected) <= tolerance
}

export function formatMm(mm: number): string {
  const rounded = Math.round(mm * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}
