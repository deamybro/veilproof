export interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface PdfTextItemLike {
  str: string
  transform: readonly [number, number, number, number, number, number]
  width: number
  height: number
}

export interface Line {
  text: string
  bbox: BoundingBox
}

interface PositionedItem {
  text: string
  x: number
  baseline: number
  width: number
  height: number
}

interface LineBucket {
  baseline: number
  items: PositionedItem[]
}

function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be finite`)
  return value
}

function toPositionedItem(item: PdfTextItemLike): PositionedItem | null {
  if (typeof item.str !== 'string') throw new TypeError('Text item str must be a string')
  if (!Array.isArray(item.transform) || item.transform.length !== 6) {
    throw new TypeError('Text item transform must contain six numbers')
  }

  const text = item.str.normalize('NFC')
  if (text.trim().length === 0) return null
  return {
    text,
    x: finite(item.transform[4], 'Text item x'),
    baseline: finite(item.transform[5], 'Text item baseline'),
    width: Math.max(0, finite(item.width, 'Text item width')),
    height: Math.max(0, finite(item.height, 'Text item height')),
  }
}

function joinItems(items: PositionedItem[]): string {
  return items
    .map((item, index) => {
      if (index === 0) return item.text
      const previous = items[index - 1]
      const gap = item.x - (previous.x + previous.width)
      const needsSpace =
        gap > Math.max(0.5, Math.min(previous.height, item.height) * 0.12) &&
        !/\s$/u.test(previous.text) &&
        !/^\s/u.test(item.text)
      return `${needsSpace ? ' ' : ''}${item.text}`
    })
    .join('')
    .trim()
}

export function groupTextItemsIntoLines(
  textItems: readonly PdfTextItemLike[],
  baselineTolerance = 2,
): Line[] {
  if (!Number.isFinite(baselineTolerance) || baselineTolerance < 0) {
    throw new RangeError('baselineTolerance must be a non-negative finite number')
  }

  const buckets: LineBucket[] = []
  for (const rawItem of textItems) {
    const item = toPositionedItem(rawItem)
    if (!item) continue

    let bucket = buckets.find((candidate) =>
      Math.abs(candidate.baseline - item.baseline) <= baselineTolerance,
    )
    if (!bucket) {
      bucket = { baseline: item.baseline, items: [] }
      buckets.push(bucket)
    }
    bucket.items.push(item)
    bucket.baseline =
      bucket.items.reduce((total, entry) => total + entry.baseline, 0) / bucket.items.length
  }

  return buckets
    .sort((left, right) => right.baseline - left.baseline)
    .map((bucket) => {
      const items = bucket.items.sort((left, right) => left.x - right.x)
      const minX = Math.min(...items.map((item) => item.x))
      const maxX = Math.max(...items.map((item) => item.x + item.width))
      const minY = Math.min(...items.map((item) => item.baseline - item.height))
      const maxY = Math.max(...items.map((item) => item.baseline))
      return {
        text: joinItems(items),
        bbox: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
      }
    })
}
