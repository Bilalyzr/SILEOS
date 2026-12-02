/** Price helpers for admin library 3D models. Whole rupees, like courses and ebooks. */

export interface ModelPriceFields {
  price_inr?: number | null
  discount_price_inr?: number | null
  campus_price_inr?: number | null
  is_for_sale?: boolean
  is_library?: boolean
}

export interface PricingFormValues {
  price: string
  discount: string
  campus: string
  forSale: boolean
}

export const MAX_PRICE_INR = 10_000_000

export function formatInr(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

/** "Free", "₹499" or "₹299 (was ₹499)". */
export function describePrice(model: ModelPriceFields): string {
  const price = Number(model.price_inr || 0)
  if (price <= 0) return 'Free'
  const discount = model.discount_price_inr
  if (discount !== null && discount !== undefined && discount < price) return `${formatInr(discount)} (was ${formatInr(price)})`
  return formatInr(price)
}

export function hasPrice(model: ModelPriceFields): boolean {
  return Number(model.price_inr || 0) > 0
}

export function formFromModel(model: ModelPriceFields): PricingFormValues {
  const text = (v?: number | null) => (v === null || v === undefined || v === 0 ? '' : String(v))
  return {
    price: text(model.price_inr),
    discount: text(model.discount_price_inr),
    campus: text(model.campus_price_inr),
    forSale: Boolean(model.is_for_sale),
  }
}

function wholeRupees(raw: string): number | null | 'bad' {
  const text = raw.trim()
  if (text === '') return null
  if (!/^\d+$/.test(text)) return 'bad'
  const value = Number(text)
  return value > MAX_PRICE_INR ? 'bad' : value
}

export type PricingBody = {
  price_inr: number | null
  discount_price_inr: number | null
  campus_price_inr: number | null
  is_for_sale: boolean
}

/** The same rules the server enforces, so an admin sees the problem before saving. */
export function validatePricingForm(values: PricingFormValues, isLibrary = true): { body?: PricingBody; error?: string } {
  const price = wholeRupees(values.price)
  const discount = wholeRupees(values.discount)
  const campus = wholeRupees(values.campus)
  if (price === 'bad' || discount === 'bad' || campus === 'bad') {
    return { error: 'Prices must be whole rupees (no decimals or symbols), up to ₹1,00,00,000.' }
  }
  const priced = Boolean(price) || Boolean(discount) || Boolean(campus)
  if (priced && !isLibrary) return { error: 'Only library models can have a price.' }
  if (discount !== null && !price) return { error: 'Set a price before setting a discount price.' }
  if (discount !== null && price !== null && discount >= price) return { error: 'The discount price must be lower than the price.' }
  if (campus && !price) return { error: 'Set a price before setting a campus price.' }
  if (values.forSale && !price) return { error: 'A model needs a price before it can be put on sale.' }
  return {
    body: {
      price_inr: price || null,
      discount_price_inr: price ? discount : null,
      campus_price_inr: price ? campus || null : null,
      is_for_sale: Boolean(values.forSale && price),
    },
  }
}
