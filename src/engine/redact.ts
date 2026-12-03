import type { BoundingBox, Line } from './lines'

export interface RedactionPlan {
  redactedIndexes: number[]
  visibleIndexes: number[]
}

function validateBox(box: BoundingBox, label: string): void {
  for (const [key, value] of Object.entries(box)) {
    if (!Number.isFinite(value)) throw new TypeError(`${label}.${key} must be finite`)
  }
  if (box.width < 0 || box.height < 0) {
    throw new RangeError(`${label} width and height must be non-negative`)
  }
}

function intersects(left: BoundingBox, right: BoundingBox): boolean {
  return (
    left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y
  )
}

export function planRedaction(
  lines: readonly Pick<Line, 'bbox'>[],
  boxes: readonly BoundingBox[],
): RedactionPlan {
  lines.forEach((line, index) => validateBox(line.bbox, `lines[${index}].bbox`))
  boxes.forEach((box, index) => validateBox(box, `boxes[${index}]`))

  const redactedIndexes: number[] = []
  const visibleIndexes: number[] = []
  lines.forEach((line, index) => {
    if (boxes.some((box) => intersects(line.bbox, box))) redactedIndexes.push(index)
    else visibleIndexes.push(index)
  })

  return { redactedIndexes, visibleIndexes }
}
