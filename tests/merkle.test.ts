import { describe, expect, it } from 'vitest'
import {
  HASH_BYTES,
  SALT_BYTES,
  bytesToHex,
  hexToBytes,
  leafHash,
  merkleRoot,
  randomSalt,
  sha256,
} from '../src/engine/merkle'

describe('leaf hashing', () => {
  it('hashes a canonical text leaf', async () => {
    const salt = new Uint8Array(SALT_BYTES).fill(7)
    const first = await leafHash(salt, { kind: 'text', page: 0, index: 2, text: 'Cafe\u0301' })
    const second = await leafHash(salt, { kind: 'text', page: 0, index: 2, text: 'Café' })
    expect(first).toHaveLength(HASH_BYTES)
    expect(first).toEqual(second)
  })

  it('binds page image bytes and page number', async () => {
    const salt = new Uint8Array(SALT_BYTES).fill(3)
    const jpegBytes = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)
    const pageZero = await leafHash(salt, { kind: 'image', page: 0, jpegBytes })
    const changedPage = await leafHash(salt, { kind: 'image', page: 1, jpegBytes })
    const changedImage = await leafHash(salt, {
      kind: 'image',
      page: 0,
      jpegBytes: Uint8Array.of(0xff, 0xd8, 0xfe, 0xd9),
    })
    expect(pageZero).not.toEqual(changedPage)
    expect(pageZero).not.toEqual(changedImage)
  })

  it('rejects malformed salts and empty roots', async () => {
    await expect(
      leafHash(new Uint8Array(15), { kind: 'text', page: 0, index: 0, text: 'line' }),
    ).rejects.toThrow(/16 bytes/)
    await expect(merkleRoot([])).rejects.toThrow(/At least one/)
  })

  it('round-trips hash hex', async () => {
    const digest = await sha256(new TextEncoder().encode('veilproof'))
    expect(hexToBytes(bytesToHex(digest), HASH_BYTES)).toEqual(digest)
  })
})

describe('randomSalt', () => {
  it('returns 16 bytes', () => {
    expect(randomSalt()).toHaveLength(SALT_BYTES)
  })
})
