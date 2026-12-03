import { canonicalBytes } from './canonical'

export const SALT_BYTES = 16
export const HASH_BYTES = 32

export interface TextLeafInput {
  kind: 'text'
  page: number
  index: number
  text: string
}

export interface ImageLeafInput {
  kind: 'image'
  page: number
  jpegBytes: Uint8Array
}

export type LeafInput = TextLeafInput | ImageLeafInput

function assertUint32(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new RangeError(`${label} must be an unsigned 32-bit integer`)
  }
}

function assertLength(value: Uint8Array, length: number, label: string): void {
  if (value.length !== length) throw new RangeError(`${label} must contain exactly ${length} bytes`)
}

function uint32Bytes(value: number): Uint8Array {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, false)
  return bytes
}

export function concatBytes(...values: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(values.reduce((total, value) => total + value.length, 0))
  let offset = 0
  for (const value of values) {
    result.set(value, offset)
    offset += value.length
  }
  return result
}

export async function sha256(value: Uint8Array): Promise<Uint8Array> {
  const data = new Uint8Array(value.length)
  data.set(value)
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data.buffer))
}

export function randomSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(SALT_BYTES))
}

export async function leafHash(salt: Uint8Array, input: LeafInput): Promise<Uint8Array> {
  assertLength(salt, SALT_BYTES, 'salt')
  assertUint32(input.page, 'page')

  if (input.kind === 'text') {
    assertUint32(input.index, 'index')
    return sha256(concatBytes(salt, canonicalBytes({ page: input.page, index: input.index, text: input.text })))
  }

  if (!(input.jpegBytes instanceof Uint8Array) || input.jpegBytes.length === 0) {
    throw new TypeError('jpegBytes must be a non-empty Uint8Array')
  }
  return sha256(concatBytes(salt, uint32Bytes(input.page), input.jpegBytes))
}

export async function merkleRoot(orderedLeafHashes: readonly Uint8Array[]): Promise<Uint8Array> {
  if (orderedLeafHashes.length === 0) throw new RangeError('At least one leaf hash is required')
  for (const hash of orderedLeafHashes) assertLength(hash, HASH_BYTES, 'leaf hash')
  return sha256(concatBytes(...orderedLeafHashes))
}

export function bytesToHex(value: Uint8Array): string {
  return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function hexToBytes(value: string, expectedLength?: number): Uint8Array {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) throw new TypeError('Expected an even-length hexadecimal string')
  const result = Uint8Array.from(value.match(/.{2}/g)!.map((pair) => Number.parseInt(pair, 16)))
  if (expectedLength !== undefined) assertLength(result, expectedLength, 'decoded value')
  return result
}
