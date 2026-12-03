import { canonicalBytes, canonicalize } from './canonical'
import { HASH_BYTES, SALT_BYTES, bytesToHex, hexToBytes, merkleRoot } from './merkle'
import { fingerprint, sign, type SigningKeys } from './sign'

export const SEAL_VERSION = '1' as const
export const SEAL_ATTACHMENT_NAME = 'veilproof.seal.json'

interface SealLeafBase {
  kind: 'text' | 'image'
  page: number
  hash: string
}

export interface VisibleTextSealLeaf extends SealLeafBase {
  kind: 'text'
  index: number
  redacted: false
  salt: string
}

export interface RedactedTextSealLeaf extends SealLeafBase {
  kind: 'text'
  index: number
  redacted: true
}

export interface ImageSealLeaf extends SealLeafBase {
  kind: 'image'
  redacted: false
  salt: string
}

export type SealLeaf = VisibleTextSealLeaf | RedactedTextSealLeaf | ImageSealLeaf

export interface SealBundle {
  version: typeof SEAL_VERSION
  algorithm: 'Ed25519'
  leaves: SealLeaf[]
  root: string
  signature: string
  publicKey: string
  fingerprint: string
  redactedCount: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertKeys(value: Record<string, unknown>, expected: readonly string[], label: string): void {
  const actual = Object.keys(value).sort()
  const wanted = [...expected].sort()
  if (actual.length !== wanted.length || actual.some((key, index) => key !== wanted[index])) {
    throw new TypeError(`${label} has unexpected or missing fields`)
  }
}

function assertUint32(value: unknown, label: string): asserts value is number {
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 0xffff_ffff) {
    throw new TypeError(`${label} must be an unsigned 32-bit integer`)
  }
}

function assertHex(value: unknown, bytes: number, label: string): asserts value is string {
  if (typeof value !== 'string' || !new RegExp(`^[0-9a-f]{${bytes * 2}}$`, 'i').test(value)) {
    throw new TypeError(`${label} must be ${bytes * 2} hexadecimal characters`)
  }
}

function validateLeaf(value: unknown, index: number): SealLeaf {
  if (!isRecord(value)) throw new TypeError(`leaves[${index}] must be an object`)
  const label = `leaves[${index}]`
  if (value.kind === 'image') {
    assertKeys(value, ['kind', 'page', 'hash', 'redacted', 'salt'], label)
    if (value.redacted !== false) throw new TypeError(`${label}.redacted must be false`)
    assertUint32(value.page, `${label}.page`)
    assertHex(value.hash, HASH_BYTES, `${label}.hash`)
    assertHex(value.salt, SALT_BYTES, `${label}.salt`)
    return value as unknown as ImageSealLeaf
  }

  if (value.kind !== 'text') throw new TypeError(`${label}.kind must be text or image`)
  if (value.redacted === true) {
    assertKeys(value, ['kind', 'page', 'index', 'hash', 'redacted'], label)
    assertUint32(value.page, `${label}.page`)
    assertUint32(value.index, `${label}.index`)
    assertHex(value.hash, HASH_BYTES, `${label}.hash`)
    return value as unknown as RedactedTextSealLeaf
  }

  assertKeys(value, ['kind', 'page', 'index', 'hash', 'redacted', 'salt'], label)
  if (value.redacted !== false) throw new TypeError(`${label}.redacted must be a boolean`)
  assertUint32(value.page, `${label}.page`)
  assertUint32(value.index, `${label}.index`)
  assertHex(value.hash, HASH_BYTES, `${label}.hash`)
  assertHex(value.salt, SALT_BYTES, `${label}.salt`)
  return value as unknown as VisibleTextSealLeaf
}

export function sealSigningPayload(version: string, root: string): Uint8Array {
  assertHex(root, HASH_BYTES, 'root')
  return canonicalBytes({ root: root.toLowerCase(), version })
}

export async function createSeal(
  leaves: readonly SealLeaf[],
  keys: SigningKeys,
): Promise<SealBundle> {
  const validatedLeaves = leaves.map((leaf, index) => validateLeaf(leaf, index))
  const root = bytesToHex(
    await merkleRoot(validatedLeaves.map((leaf) => hexToBytes(leaf.hash, HASH_BYTES))),
  )
  const signature = bytesToHex(await sign(sealSigningPayload(SEAL_VERSION, root), keys.privateKey))
  const publicKey = bytesToHex(keys.publicKey)
  return {
    version: SEAL_VERSION,
    algorithm: 'Ed25519',
    leaves: validatedLeaves,
    root,
    signature,
    publicKey,
    fingerprint: await fingerprint(keys.publicKey),
    redactedCount: validatedLeaves.filter((leaf) => leaf.kind === 'text' && leaf.redacted).length,
  }
}

export function serializeSeal(seal: SealBundle): Uint8Array {
  return new TextEncoder().encode(canonicalize(seal))
}

export function parseSeal(input: Uint8Array | string): SealBundle {
  let parsed: unknown
  try {
    const text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: true }).decode(input)
    parsed = JSON.parse(text)
  } catch {
    throw new TypeError('Seal is not valid UTF-8 JSON')
  }

  if (!isRecord(parsed)) throw new TypeError('Seal must be a JSON object')
  assertKeys(
    parsed,
    ['version', 'algorithm', 'leaves', 'root', 'signature', 'publicKey', 'fingerprint', 'redactedCount'],
    'seal',
  )
  if (parsed.version !== SEAL_VERSION) throw new TypeError('Unsupported seal version')
  if (parsed.algorithm !== 'Ed25519') throw new TypeError('Unsupported seal algorithm')
  if (!Array.isArray(parsed.leaves) || parsed.leaves.length === 0) {
    throw new TypeError('Seal leaves must be a non-empty array')
  }
  const leaves = parsed.leaves.map(validateLeaf)
  assertHex(parsed.root, HASH_BYTES, 'root')
  assertHex(parsed.signature, 64, 'signature')
  assertHex(parsed.publicKey, 32, 'publicKey')
  if (typeof parsed.fingerprint !== 'string' || !/^[0-9a-f]{16}$/i.test(parsed.fingerprint)) {
    throw new TypeError('fingerprint must be 16 hexadecimal characters')
  }
  assertUint32(parsed.redactedCount, 'redactedCount')
  const expectedRedactedCount = leaves.filter((leaf) => leaf.kind === 'text' && leaf.redacted).length
  if (parsed.redactedCount !== expectedRedactedCount) {
    throw new TypeError('redactedCount does not match leaves')
  }

  return { ...parsed, leaves } as unknown as SealBundle
}
