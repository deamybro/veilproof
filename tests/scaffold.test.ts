import { describe, expect, it } from 'vitest'

describe('project scaffold', () => {
  it('runs tests in Node', () => {
    expect(typeof globalThis.document).toBe('undefined')
  })
})
