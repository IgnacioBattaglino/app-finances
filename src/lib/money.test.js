import { describe, it, expect } from 'vitest'
import { parseAmount } from './money.js'

describe('parseAmount', () => {
  it.each([
    ['1500', 1500],
    ['1.500', 1500],
    ['12.345.678', 12345678],
    ['1.500,50', 1500.5],
    ['1500,5', 1500.5],
    ['1500.5', 1500.5],
    ['0.5', 0.5],
    ['0,05', 0.05],
    ['1.5', 1.5],
    ['1500.123', 1500.123],
    [' 2 500 ', 2500],
  ])('%s -> %s', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected)
  })

  it('devuelve NaN si no es un número', () => {
    expect(parseAmount('')).toBeNaN()
    expect(parseAmount(null)).toBeNaN()
    expect(parseAmount('abc')).toBeNaN()
    expect(parseAmount('1,2,3')).toBeNaN()
  })
})
