import * as noble from '@noble/ed25519'
import { bytesToHex, sha256 } from './merkle'

export type PrivateSigningKey =
  | { implementation: 'webcrypto'; key: CryptoKey }
  | { implementation: 'noble'; key: Uint8Array }

export interface SigningKeys {
  publicKey: Uint8Array
  privateKey: PrivateSigningKey
}

function ownedBytes(value: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(value.length)
  copy.set(value)
  return copy
}

function isUnsupportedEd25519(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotSupportedError' || error.name === 'OperationError')
  )
}

async function generateNativeKeys(): Promise<SigningKeys> {
  const pair = (await crypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  return {
    publicKey,
    privateKey: { implementation: 'webcrypto', key: pair.privateKey },
  }
}

async function generateFallbackKeys(): Promise<SigningKeys> {
  const pair = await noble.keygenAsync()
  return {
    publicKey: ownedBytes(pair.publicKey),
    privateKey: { implementation: 'noble', key: ownedBytes(pair.secretKey) },
  }
}

export async function generateKeys(options: { forceFallback?: boolean } = {}): Promise<SigningKeys> {
  if (options.forceFallback) return generateFallbackKeys()
  try {
    return await generateNativeKeys()
  } catch (error) {
    if (!isUnsupportedEd25519(error)) throw error
    return generateFallbackKeys()
  }
}

export async function sign(message: Uint8Array, privateKey: PrivateSigningKey): Promise<Uint8Array> {
  const data = ownedBytes(message)
  if (privateKey.implementation === 'webcrypto') {
    return new Uint8Array(await crypto.subtle.sign('Ed25519', privateKey.key, data.buffer))
  }
  return ownedBytes(await noble.signAsync(data, privateKey.key))
}

async function verifyNative(
  message: Uint8Array,
  signature: Uint8Array,
  publicKey: Uint8Array,
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'raw',
    ownedBytes(publicKey).buffer,
    { name: 'Ed25519' },
    false,
    ['verify'],
  )
  return crypto.subtle.verify(
    'Ed25519',
    key,
    ownedBytes(signature).buffer,
    ownedBytes(message).buffer,
  )
}

export async function verifySignature(
  message: Uint8Array,
  signature: Uint8Array,
  publicKey: Uint8Array,
): Promise<boolean> {
  if (publicKey.length !== 32 || signature.length !== 64) return false
  try {
    return await verifyNative(message, signature, publicKey)
  } catch (error) {
    if (!isUnsupportedEd25519(error)) return false
    try {
      return await noble.verifyAsync(signature, message, publicKey)
    } catch {
      return false
    }
  }
}

export async function fingerprint(publicKey: Uint8Array): Promise<string> {
  if (publicKey.length !== 32) throw new RangeError('Ed25519 public keys must contain 32 bytes')
  return bytesToHex(await sha256(publicKey)).slice(0, 16)
}
