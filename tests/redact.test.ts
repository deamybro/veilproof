import { describe, expect, it } from 'vitest'
import { planRedaction } from '../src/engine/redact'

const lines = [
  { bbox: { x: 10, y: 80, width: 100, height: 12 } },
  { bbox: { x: 10, y: 60, width: 100, height: 12 } },
  { bbox: { x: 10, y: 40, width: 100, height: 12 } },
]

describe('planRedaction', () => {
  it('snaps intersecting boxes to whole line indexes', () => {
    expect(planRedaction(lines, [{ x: 30, y: 65, width: 20, height: 30 }])).toEqual({
      redactedIndexes: [0, 1],
      visibleIndexes: [2],
    })
  })

  it('keeps all lines visible when there are no boxes', () => {
    expect(planRedaction(lines, [])).toEqual({ redactedIndexes: [], visibleIndexes: [0, 1, 2] })
  })

  it('does not count boxes that only touch an edge', () => {
    expect(planRedaction(lines, [{ x: 110, y: 80, width: 10, height: 12 }]).redactedIndexes).toEqual([])
  })

  it('rejects invalid geometry', () => {
    expect(() => planRedaction(lines, [{ x: 0, y: 0, width: -1, height: 2 }])).toThrow(RangeError)
  })
})
