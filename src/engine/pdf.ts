import { PDFDocument, StandardFonts } from 'pdf-lib'
import type { Line } from './lines'
import { bytesToHex, leafHash, randomSalt } from './merkle'
import { createSeal, serializeSeal, SEAL_ATTACHMENT_NAME, type SealLeaf } from './seal'
import type { SigningKeys } from './sign'

export interface SealedPageInput {
  width: number
  height: number
  lines: readonly Line[]
  jpegBytes: Uint8Array
}

function validatePage(page: SealedPageInput, pageIndex: number): void {
  if (!Number.isFinite(page.width) || page.width <= 0) {
    throw new RangeError(`pages[${pageIndex}].width must be positive`)
  }
  if (!Number.isFinite(page.height) || page.height <= 0) {
    throw new RangeError(`pages[${pageIndex}].height must be positive`)
  }
  if (!(page.jpegBytes instanceof Uint8Array) || page.jpegBytes.length === 0) {
    throw new TypeError(`pages[${pageIndex}].jpegBytes must be non-empty`)
  }
}

export async function buildSealedPdf(
  pages: readonly SealedPageInput[],
  redactedIndexes: readonly (readonly number[])[],
  keys: SigningKeys,
): Promise<Uint8Array> {
  if (pages.length === 0) throw new RangeError('At least one page is required')
  if (pages.length !== redactedIndexes.length) {
    throw new RangeError('redactedIndexes must contain one entry per page')
  }

  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const leaves: SealLeaf[] = []

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const input = pages[pageIndex]
    validatePage(input, pageIndex)
    const redacted = new Set(redactedIndexes[pageIndex])
    for (const index of redacted) {
      if (!Number.isInteger(index) || index < 0 || index >= input.lines.length) {
        throw new RangeError(`Invalid redacted line index ${index} on page ${pageIndex}`)
      }
    }

    const page = document.addPage([input.width, input.height])
    const jpeg = await document.embedJpg(input.jpegBytes)
    page.drawImage(jpeg, { x: 0, y: 0, width: input.width, height: input.height })

    const imageSalt = randomSalt()
    leaves.push({
      kind: 'image',
      page: pageIndex,
      redacted: false,
      salt: bytesToHex(imageSalt),
      hash: bytesToHex(
        await leafHash(imageSalt, { kind: 'image', page: pageIndex, jpegBytes: input.jpegBytes }),
      ),
    })

    for (let lineIndex = 0; lineIndex < input.lines.length; lineIndex += 1) {
      const line = input.lines[lineIndex]
      const salt = randomSalt()
      const hash = bytesToHex(
        await leafHash(salt, { kind: 'text', page: pageIndex, index: lineIndex, text: line.text }),
      )
      if (redacted.has(lineIndex)) {
        leaves.push({ kind: 'text', page: pageIndex, index: lineIndex, redacted: true, hash })
        continue
      }

      leaves.push({
        kind: 'text',
        page: pageIndex,
        index: lineIndex,
        redacted: false,
        salt: bytesToHex(salt),
        hash,
      })
      page.drawText(line.text.normalize('NFC'), {
        x: line.bbox.x,
        y: line.bbox.y,
        size: Math.max(1, line.bbox.height),
        font,
        opacity: 0,
      })
    }
  }

  const seal = await createSeal(leaves, keys)
  await document.attach(serializeSeal(seal), SEAL_ATTACHMENT_NAME, {
    mimeType: 'application/json',
    description: 'VeilProof cryptographic seal',
    creationDate: new Date(0),
    modificationDate: new Date(0),
  })
  return document.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false })
}
