import { describe, expect, it } from 'vitest'
import { buildSealedPdf, type SealedPageInput } from '../src/engine/pdf'
import { generateKeys } from '../src/engine/sign'
import { verifyPdf } from '../src/engine/verify'

const whiteJpeg = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAEf/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=',
    'base64',
  ),
)

const page: SealedPageInput = {
  width: 300,
  height: 200,
  jpegBytes: whiteJpeg,
  lines: [
    { text: 'Visible account summary', bbox: { x: 24, y: 140, width: 160, height: 12 } },
    { text: 'SECRET-8842', bbox: { x: 24, y: 110, width: 100, height: 12 } },
  ],
}

describe('sealed PDF verification', () => {
  it('builds a new PDF and verifies actual text and JPEG stream bytes', async () => {
    const bytes = await buildSealedPdf([page], [[1]], await generateKeys())
    const result = await verifyPdf(bytes)

    expect(result.valid).toBe(true)
    expect(result.visibleCount).toBe(1)
    expect(result.redactedCount).toBe(1)
    expect(result.leafResults.map((leaf) => leaf.status)).toEqual(['valid', 'valid', 'redacted'])
  })

  it('fails red when the seal is missing', async () => {
    const result = await verifyPdf(whiteJpeg)
    expect(result.valid).toBe(false)
    expect(result.error).toBeTruthy()
  })
})
