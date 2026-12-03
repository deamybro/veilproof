import { describe, expect, it } from 'vitest'
import { bytesToHex, leafHash } from '../src/engine/merkle'
import {
  createSeal,
  parseSeal,
  sealSigningPayload,
  serializeSeal,
  type SealLeaf,
} from '../src/engine/seal'
import { fingerprint, generateKeys, verifySignature } from '../src/engine/sign'
import { hexToBytes } from '../src/engine/merkle'

async function sampleLeaves(): Promise<SealLeaf[]> {
  const visibleSalt = new Uint8Array(16).fill(1)
  const redactedSalt = new Uint8Array(16).fill(2)
  const imageSalt = new Uint8Array(16).fill(3)
  return [
    {
      kind: 'image',
      page: 0,
      redacted: false,
      salt: bytesToHex(imageSalt),
      hash: bytesToHex(
        await leafHash(imageSalt, {
          kind: 'image',
          page: 0,
          jpegBytes: Uint8Array.of(0xff, 0xd8, 0xff, 0xd9),
        }),
      ),
    },
    {
      kind: 'text',
      page: 0,
      index: 0,
      redacted: false,
      salt: bytesToHex(visibleSalt),
      hash: bytesToHex(await leafHash(visibleSalt, { kind: 'text', page: 0, index: 0, text: 'Visible' })),
    },
    {
      kind: 'text',
      page: 0,
      index: 1,
      redacted: true,
      hash: bytesToHex(await leafHash(redactedSalt, { kind: 'text', page: 0, index: 1, text: 'Secret' })),
    },
  ]
}

describe('seal', () => {
  it('creates, serializes and parses a signed seal without redacted plaintext or salt', async () => {
    const keys = await generateKeys()
    const seal = await createSeal(await sampleLeaves(), keys)
    const bytes = serializeSeal(seal)
    const text = new TextDecoder().decode(bytes)
    const parsed = parseSeal(bytes)

    expect(text).not.toContain('Secret')
    expect(parsed.redactedCount).toBe(1)
    expect(parsed.leaves[2]).not.toHaveProperty('salt')
    expect(parsed.fingerprint).toBe(await fingerprint(keys.publicKey))
    await expect(
      verifySignature(
        sealSigningPayload(parsed.version, parsed.root),
        hexToBytes(parsed.signature, 64),
        hexToBytes(parsed.publicKey, 32),
      ),
    ).resolves.toBe(true)
  })

  it('rejects redacted leaf salt or plaintext fields', async () => {
    const keys = await generateKeys()
    const seal = await createSeal(await sampleLeaves(), keys)
    const unsafe = JSON.parse(new TextDecoder().decode(serializeSeal(seal)))
    unsafe.leaves[2].salt = '00'.repeat(16)
    expect(() => parseSeal(JSON.stringify(unsafe))).toThrow(/unexpected or missing fields/)
    delete unsafe.leaves[2].salt
    unsafe.leaves[2].text = 'Secret'
    expect(() => parseSeal(JSON.stringify(unsafe))).toThrow(/unexpected or missing fields/)
  })

  it('rejects malformed or internally inconsistent seals', async () => {
    expect(() => parseSeal('{')).toThrow(/valid UTF-8 JSON/)
    const keys = await generateKeys()
    const seal = await createSeal(await sampleLeaves(), keys)
    const value = JSON.parse(new TextDecoder().decode(serializeSeal(seal)))
    value.redactedCount = 0
    expect(() => parseSeal(JSON.stringify(value))).toThrow(/redactedCount/)
  })
})
