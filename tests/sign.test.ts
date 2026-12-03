import { describe, expect, it } from 'vitest'
import { fingerprint, generateKeys, sign, verifySignature } from '../src/engine/sign'

const message = new TextEncoder().encode('veilproof:v1:root')

describe('Ed25519 signing', () => {
  it('generates native keys and verifies a signature', async () => {
    const keys = await generateKeys()
    const signature = await sign(message, keys.privateKey)

    expect(keys.publicKey).toHaveLength(32)
    expect(signature).toHaveLength(64)
    await expect(verifySignature(message, signature, keys.publicKey)).resolves.toBe(true)
  })

  it('uses the bundled noble fallback when requested', async () => {
    const keys = await generateKeys({ forceFallback: true })
    const signature = await sign(message, keys.privateKey)

    expect(keys.privateKey.implementation).toBe('noble')
    await expect(verifySignature(message, signature, keys.publicKey)).resolves.toBe(true)
  })

  it('rejects a changed message', async () => {
    const keys = await generateKeys()
    const signature = await sign(message, keys.privateKey)
    const changed = Uint8Array.from(message)
    changed[0] ^= 1

    await expect(verifySignature(changed, signature, keys.publicKey)).resolves.toBe(false)
  })

  it('rejects malformed key and signature lengths', async () => {
    await expect(verifySignature(message, new Uint8Array(63), new Uint8Array(32))).resolves.toBe(false)
    await expect(verifySignature(message, new Uint8Array(64), new Uint8Array(31))).resolves.toBe(false)
  })

  it('derives the documented 16-hex fingerprint', async () => {
    const keys = await generateKeys()
    await expect(fingerprint(keys.publicKey)).resolves.toMatch(/^[0-9a-f]{16}$/)
  })
})
