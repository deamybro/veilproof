export type CanonicalValue =
  | null
  | boolean
  | number
  | string
  | CanonicalValue[]
  | { [key: string]: CanonicalValue }

const encoder = new TextEncoder()

function normalizeValue(value: unknown, seen: Set<object>): CanonicalValue {
  if (value === null || typeof value === 'boolean') return value

  if (typeof value === 'string') return value.normalize('NFC')

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Canonical JSON only supports finite numbers')
    return Object.is(value, -0) ? 0 : value
  }

  if (typeof value !== 'object') {
    throw new TypeError(`Canonical JSON does not support ${typeof value}`)
  }

  if (seen.has(value)) throw new TypeError('Canonical JSON does not support cyclic values')
  seen.add(value)

  try {
    if (Array.isArray(value)) {
      return value.map((entry) => normalizeValue(entry, seen))
    }

    const prototype = Object.getPrototypeOf(value)
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Canonical JSON only supports plain objects and arrays')
    }

    const normalizedEntries = Object.entries(value).map(([key, entry]) => [
      key.normalize('NFC'),
      normalizeValue(entry, seen),
    ] as const)
    normalizedEntries.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))

    const result: Record<string, CanonicalValue> = Object.create(null) as Record<string, CanonicalValue>
    for (const [key, entry] of normalizedEntries) {
      if (Object.hasOwn(result, key)) {
        throw new TypeError('Canonical JSON contains duplicate keys after NFC normalization')
      }
      result[key] = entry
    }
    return result
  } finally {
    seen.delete(value)
  }
}

export function canonicalize(value: unknown): string {
  return JSON.stringify(normalizeValue(value, new Set()))
}

export function canonicalBytes(value: unknown): Uint8Array {
  return encoder.encode(canonicalize(value))
}
