import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { groupTextItemsIntoLines, type PdfTextItemLike } from '../src/engine/lines'
import { buildFixturePdf, fixtureLines, type FixtureName } from './fixtures/documents'

const fixtureNames: FixtureName[] = ['payslip', 'invoice', 'bank-statement']

async function extractFixture(name: FixtureName) {
  const loadingTask = getDocument({ data: await buildFixturePdf(name) })
  const document = await loadingTask.promise
  try {
    const page = await document.getPage(1)
    const content = await page.getTextContent()
    return groupTextItemsIntoLines(
      content.items
        .filter((item): item is typeof item & { str: string } => 'str' in item)
        .map((item) => ({
          str: item.str,
          transform: item.transform as PdfTextItemLike['transform'],
          width: item.width,
          height: item.height,
        })),
    )
  } finally {
    await loadingTask.destroy()
  }
}

describe.each(fixtureNames)('%s PDF line grouping', (name) => {
  it('groups the real pdf.js text items into expected lines', async () => {
    const lines = await extractFixture(name)
    expect(lines.map((line) => line.text)).toEqual(fixtureLines(name))
    for (const line of lines) {
      expect(line.bbox.width).toBeGreaterThan(0)
      expect(line.bbox.height).toBeGreaterThan(0)
    }
  })
})

describe('groupTextItemsIntoLines', () => {
  it('sorts items on a shared baseline into reading order', () => {
    const lines = groupTextItemsIntoLines([
      { str: 'world', transform: [1, 0, 0, 1, 60, 100], width: 30, height: 10 },
      { str: 'Hello', transform: [1, 0, 0, 1, 10, 101], width: 28, height: 10 },
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0].text).toBe('Hello world')
  })

  it('rejects invalid baseline tolerances', () => {
    expect(() => groupTextItemsIntoLines([], -1)).toThrow(RangeError)
  })
})
