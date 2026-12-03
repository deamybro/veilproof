import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import fc from 'fast-check'
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
  StandardFonts,
} from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { buildSealedPdf, type SealedPageInput } from '../../src/engine/pdf'
import { SEAL_ATTACHMENT_NAME } from '../../src/engine/seal'
import { generateKeys } from '../../src/engine/sign'
import { verifyPdf } from '../../src/engine/verify'
import { whiteJpeg } from '../fixtures/jpeg'

const encoder = new TextEncoder()
const tokenArbitrary = fc
  .array(fc.constantFrom(...'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'), { minLength: 4, maxLength: 12 })
  .map((characters) => characters.join(''))

function includesBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let start = 0; start <= haystack.length - needle.length; start += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) continue outer
    }
    return true
  }
  return false
}

function pageWith(visible: string, secret?: string): SealedPageInput {
  return {
    width: 300,
    height: 200,
    jpegBytes: whiteJpeg,
    lines: [
      { text: visible, bbox: { x: 24, y: 140, width: 200, height: 12 } },
      ...(secret
        ? [{ text: secret, bbox: { x: 24, y: 110, width: 180, height: 12 } }]
        : []),
    ],
  }
}

async function inspectPdf(bytes: Uint8Array): Promise<{
  text: string
  metadata: string
  seal: string
}> {
  const task = getDocument({ data: Uint8Array.from(bytes) })
  try {
    const document = await task.promise
    const textParts: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const content = await (await document.getPage(pageNumber)).getTextContent()
      textParts.push(...content.items.filter((item) => 'str' in item).map((item) => item.str))
    }
    const metadata = await document.getMetadata()
    const attachments = await document.getAttachments()
    let sealBytes: Uint8Array | null = null
    for (const [id, attachment] of attachments ?? []) {
      if (attachment.filename === SEAL_ATTACHMENT_NAME) {
        sealBytes = attachment.content ?? (await document.getAttachmentContent(id))
      }
    }
    if (!sealBytes) throw new Error('Expected seal attachment')
    return {
      text: textParts.join('\n'),
      metadata: JSON.stringify({ info: metadata.info, metadata: metadata.metadata?.getAll() ?? null }),
      seal: new TextDecoder().decode(sealBytes),
    }
  } finally {
    await task.destroy()
  }
}

async function rebuildWithOriginalSeal(
  original: Uint8Array,
  visibleText: string,
): Promise<Uint8Array> {
  const inspected = await inspectPdf(original)
  const document = await PDFDocument.create()
  const page = document.addPage([300, 200])
  const image = await document.embedJpg(whiteJpeg)
  const font = await document.embedFont(StandardFonts.Helvetica)
  page.drawImage(image, { x: 0, y: 0, width: 300, height: 200 })
  page.drawText(visibleText, { x: 24, y: 140, size: 12, font, opacity: 0 })
  await document.attach(encoder.encode(inspected.seal), SEAL_ATTACHMENT_NAME, {
    mimeType: 'application/json',
  })
  return document.save({ useObjectStreams: false })
}

async function mutateImageByte(original: Uint8Array, requestedOffset: number): Promise<Uint8Array> {
  const document = await PDFDocument.load(original, { updateMetadata: false })
  const page = document.getPage(0)
  const xObjects = page.node.Resources()?.lookupMaybe(PDFName.XObject, PDFDict)
  const image = (xObjects?.values() ?? [])
    .map((value) => document.context.lookup(value))
    .find((object): object is PDFStream => {
      if (!(object instanceof PDFStream)) return false
      return (
        object.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.asString() === '/Image' &&
        object.dict.lookupMaybe(PDFName.of('Filter'), PDFName)?.asString() === '/DCTDecode'
      )
    })
  if (!image) throw new Error('Expected one JPEG image')
  const contents = image.getContents()
  const offset = requestedOffset % contents.length
  contents[offset] ^= 1
  return document.save({ useObjectStreams: false })
}

describe('VeilProof invariants', () => {
  it('I1 zero leakage: every 4+ character secret substring is absent everywhere', async () => {
    const keys = await generateKeys()
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        const secret = `VPSECRET${token}`
        const bytes = await buildSealedPdf([pageWith('Visible total: 2400', secret)], [[1]], keys)
        const inspected = await inspectPdf(bytes)

        for (let start = 0; start <= secret.length - 4; start += 1) {
          for (let end = start + 4; end <= secret.length; end += 1) {
            const substring = secret.slice(start, end)
            expect(includesBytes(bytes, encoder.encode(substring))).toBe(false)
            expect(inspected.text).not.toContain(substring)
            expect(inspected.metadata).not.toContain(substring)
            expect(inspected.seal).not.toContain(substring)
          }
        }
      }),
      { numRuns: 12 },
    )
  }, 30_000)

  it('I2 tamper sensitivity: a visible character change identifies that exact text leaf', async () => {
    const keys = await generateKeys()
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        const visible = `VISIBLE${token}`
        const sealed = await buildSealedPdf([pageWith(visible)], [[]], keys)
        const changedCharacter = visible.endsWith('A') ? 'B' : 'A'
        const tampered = await rebuildWithOriginalSeal(sealed, visible.slice(0, -1) + changedCharacter)
        const result = await verifyPdf(tampered)

        expect(result.valid).toBe(false)
        expect(result.leafResults).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ kind: 'text', page: 0, index: 0, status: 'tampered' }),
          ]),
        )
      }),
      { numRuns: 12 },
    )
  }, 30_000)

  it('I2 tamper sensitivity: any changed JPEG byte identifies the image leaf', async () => {
    const keys = await generateKeys()
    await fc.assert(
      fc.asyncProperty(fc.nat(), async (offset) => {
        const sealed = await buildSealedPdf([pageWith('VISIBLE IMAGE')], [[]], keys)
        const tampered = await mutateImageByte(sealed, offset)
        const result = await verifyPdf(tampered)

        expect(result.valid).toBe(false)
        expect(result.leafResults).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ kind: 'image', page: 0, status: 'tampered' }),
          ]),
        )
      }),
      { numRuns: 12 },
    )
  }, 30_000)

  it('I3 idempotence: verification is read-only and re-sealing stays valid', async () => {
    const firstKeys = await generateKeys()
    const secondKeys = await generateKeys()
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        const page = pageWith(`VISIBLE${token}`)
        const first = await buildSealedPdf([page], [[]], firstKeys)
        const snapshot = Uint8Array.from(first)
        expect((await verifyPdf(first)).valid).toBe(true)
        expect(first).toEqual(snapshot)

        const resealed = await buildSealedPdf([page], [[]], secondKeys)
        const result = await verifyPdf(resealed)
        expect(result.valid).toBe(true)
        expect(result.visibleCount).toBe(1)
      }),
      { numRuns: 12 },
    )
  }, 30_000)
})
