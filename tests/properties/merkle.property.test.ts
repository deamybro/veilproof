import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { bytesToHex, merkleRoot, randomSalt } from '../../src/engine/merkle'

const hashArbitrary = fc.uint8Array({ minLength: 32, maxLength: 32 })

describe('Merkle properties', () => {
  it('P4: swapping two distinct leaves changes the root', async () => {
    await fc.assert(
      fc.asyncProperty(hashArbitrary, hashArbitrary, async (left, right) => {
        fc.pre(bytesToHex(left) !== bytesToHex(right))
        const forward = await merkleRoot([left, right])
        const reversed = await merkleRoot([right, left])
        expect(forward).not.toEqual(reversed)
      }),
      { numRuns: 100 },
    )
  })

  it('P5: salts are unique per leaf in a seal', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 256 }), (leafCount) => {
        const salts = Array.from({ length: leafCount }, () => bytesToHex(randomSalt()))
        expect(new Set(salts).size).toBe(leafCount)
      }),
      { numRuns: 100 },
    )
  })
})
