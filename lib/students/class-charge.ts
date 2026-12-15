/**
 * Per-class price helpers.
 * Omitted charge = student’s normal rate. `0` = gift. Positive = custom price.
 */

export function isGiftCharge(chargeUsdCents: number | null | undefined): boolean {
  return chargeUsdCents === 0
}

export function hasCustomCharge(chargeUsdCents: number | null | undefined): boolean {
  return typeof chargeUsdCents === 'number' && Number.isInteger(chargeUsdCents) && chargeUsdCents >= 0
}

/**
 * Resolved USD cents for one class on a draft/invoice.
 * Returns null when the class needs the standing rate and none is set.
 */
export function resolveClassChargeUsdCents(
  chargeUsdCents: number | null | undefined,
  rateUsdCents: number | null,
): number | null {
  if (hasCustomCharge(chargeUsdCents)) return chargeUsdCents as number
  if (typeof rateUsdCents === 'number' && Number.isInteger(rateUsdCents) && rateUsdCents >= 0) {
    return rateUsdCents
  }
  return null
}
