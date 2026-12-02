import { describe, expect, it } from 'vitest'
import { describePrice, formatInr, formFromModel, hasPrice, validatePricingForm } from '../model-pricing'

const form = (over = {}) => ({ price: '', discount: '', campus: '', forSale: false, ...over })

describe('describePrice', () => {
  it('shows Free, a price, or a discount with the old price', () => {
    expect(describePrice({})).toBe('Free')
    expect(describePrice({ price_inr: 0 })).toBe('Free')
    expect(describePrice({ price_inr: 499 })).toBe('₹499')
    expect(describePrice({ price_inr: 499, discount_price_inr: 299 })).toBe('₹299 (was ₹499)')
    expect(formatInr(125000)).toBe('₹1,25,000')
  })
  it('knows whether a model carries a price', () => {
    expect(hasPrice({ price_inr: 10 })).toBe(true)
    expect(hasPrice({ price_inr: null })).toBe(false)
  })
})

describe('formFromModel', () => {
  it('fills the form from a model and leaves empty values blank', () => {
    expect(formFromModel({ price_inr: 499, discount_price_inr: 299, campus_price_inr: null, is_for_sale: true }))
      .toEqual({ price: '499', discount: '299', campus: '', forSale: true })
    expect(formFromModel({})).toEqual({ price: '', discount: '', campus: '', forSale: false })
  })
})

describe('validatePricingForm', () => {
  it('accepts a valid price set and builds the request body', () => {
    expect(validatePricingForm(form({ price: '499', discount: '299', campus: '4999', forSale: true })).body)
      .toEqual({ price_inr: 499, discount_price_inr: 299, campus_price_inr: 4999, is_for_sale: true })
  })
  it('an empty form means free and off sale', () => {
    expect(validatePricingForm(form()).body).toEqual({ price_inr: null, discount_price_inr: null, campus_price_inr: null, is_for_sale: false })
  })
  it.each([
    [form({ price: '12.5' }), 'whole rupees'],
    [form({ price: '-5' }), 'whole rupees'],
    [form({ price: '₹499' }), 'whole rupees'],
    [form({ price: '99999999' }), 'whole rupees'],
    [form({ price: '100', discount: '100' }), 'lower than the price'],
    [form({ price: '100', discount: '150' }), 'lower than the price'],
    [form({ discount: '50' }), 'Set a price before setting a discount'],
    [form({ campus: '900' }), 'Set a price before setting a campus'],
    [form({ forSale: true }), 'needs a price'],
  ])('rejects %#', (values, fragment) => {
    const result = validatePricingForm(values)
    expect(result.body).toBeUndefined()
    expect(result.error).toContain(fragment)
  })
  it('rejects a price on a model that is not in the library', () => {
    expect(validatePricingForm(form({ price: '100' }), false).error).toContain('library')
    expect(validatePricingForm(form(), false).body).toBeDefined()
  })
})
