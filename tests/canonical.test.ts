import { describe, expect, it } from 'vitest'
import { canonicalBytes, canonicalize } from '../src/engine/canonical'

describe('canonicalize', () => {
  it('sorts keys recursively without whitespace', () => {
    expect(canonicalize({ z: 2, a: { y: true, b: null } })).toBe(
      '{"a":{"b":null,"y":true},"z":2}',
    )
  })

  it('normalizes text and keys to NFC', () => {
    expect(canonicalize({ ['e\u0301']: 'Cafe\u0301' })).toBe('{"é":"Café"}')
  })

  it('encodes the canonical form as UTF-8', () => {
    expect(new TextDecoder().decode(canonicalBytes({ text: 'Veil' }))).toBe('{"text":"Veil"}')
  })

  it('normalizes negative zero', () => {
    expect(canonicalize({ value: -0 })).toBe('{"value":0}')
  })

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY, 1n, new Date()])(
    'rejects unsupported value %s',
    (value) => {
      expect(() => canonicalize(value)).toThrow(TypeError)
    },
  )

  it('rejects cycles', () => {
    const value: Record<string, unknown> = {}
    value.self = value
    expect(() => canonicalize(value)).toThrow(/cyclic/)
  })

  it('rejects keys that collide after normalization', () => {
    expect(() => canonicalize({ é: 1, ['e\u0301']: 2 })).toThrow(/duplicate keys/)
  })
})
