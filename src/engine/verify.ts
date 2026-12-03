import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib'
import { groupTextItemsIntoLines, type PdfTextItemLike } from './lines'
import { HASH_BYTES, bytesToHex, hexToBytes, leafHash, merkleRoot } from './merkle'
import {
  parseSeal,
  sealSigningPayload,
  SEAL_ATTACHMENT_NAME,
  type SealBundle,
  type SealLeaf,
} from './seal'
import { fingerprint, verifySignature } from './sign'

export type LeafStatus = 'valid' | 'tampered' | 'redacted' | 'missing' | 'unexpected'

export interface LeafVerification {
  kind: 'text' | 'image'
  page: number
  index?: number
  status: LeafStatus
  expectedHash?: string
  actualHash?: string
  actualText?: string
}

export interface VerifyResult {
  valid: boolean
  error?: string
  visibleCount: number
  redactedCount: number
  fingerprint?: string
  issuerSealPresent: boolean
  leafResults: LeafVerification[]
}

function failure(error: string): VerifyResult {
  return {
    valid: false,
    error,
    visibleCount: 0,
    redactedCount: 0,
    issuerSealPresent: false,
    leafResults: [],
  }
}

async function extractSeal(document: Awaited<ReturnType<typeof getDocument>['promise']>): Promise<SealBundle> {
  const attachments = await document.getAttachments()
  if (!attachments) throw new Error('VeilProof seal attachment is missing')
  for (const [id, attachment] of attachments) {
    if (attachment.filename !== SEAL_ATTACHMENT_NAME) continue
    const content = attachment.content ?? (await document.getAttachmentContent(id))
    if (!content) throw new Error('VeilProof seal attachment is empty')
    return parseSeal(content)
  }
  throw new Error('VeilProof seal attachment is missing')
}

async function extractVisibleLines(
  document: Awaited<ReturnType<typeof getDocument>['promise']>,
): Promise<Map<number, ReturnType<typeof groupTextItemsIntoLines>>> {
  const result = new Map<number, ReturnType<typeof groupTextItemsIntoLines>>()
  for (let pageIndex = 0; pageIndex < document.numPages; pageIndex += 1) {
    const page = await document.getPage(pageIndex + 1)
    const content = await page.getTextContent()
    const items = content.items
      .filter(
        (item): item is typeof item & PdfTextItemLike =>
          'str' in item && 'transform' in item && 'width' in item && 'height' in item,
      )
      .map((item) => ({
        str: item.str,
        transform: item.transform as PdfTextItemLike['transform'],
        width: item.width,
        height: item.height,
      }))
    result.set(pageIndex, groupTextItemsIntoLines(items))
  }
  return result
}

async function extractJpegBytes(bytes: Uint8Array): Promise<Map<number, Uint8Array>> {
  const document = await PDFDocument.load(bytes, { updateMetadata: false })
  const result = new Map<number, Uint8Array>()
  document.getPages().forEach((page, pageIndex) => {
    const resources = page.node.Resources()
    const xObjects = resources?.lookupMaybe(PDFName.XObject, PDFDict)
    const images: Uint8Array[] = []
    for (const value of xObjects?.values() ?? []) {
      const object = document.context.lookup(value)
      if (!(object instanceof PDFStream)) continue
      const subtype = object.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)
      const filter = object.dict.lookupMaybe(PDFName.of('Filter'), PDFName)
      if (subtype?.asString() === '/Image' && filter?.asString() === '/DCTDecode') {
        images.push(Uint8Array.from(object.getContents()))
      }
    }
    if (images.length !== 1) throw new Error(`Page ${pageIndex + 1} must contain exactly one JPEG image`)
    result.set(pageIndex, images[0])
  })
  return result
}

function visibleTextLeavesByPage(leaves: readonly SealLeaf[]): Map<number, SealLeaf[]> {
  const result = new Map<number, SealLeaf[]>()
  for (const leaf of leaves) {
    if (leaf.kind !== 'text' || leaf.redacted) continue
    const pageLeaves = result.get(leaf.page) ?? []
    pageLeaves.push(leaf)
    result.set(leaf.page, pageLeaves)
  }
  for (const pageLeaves of result.values()) {
    pageLeaves.sort((left, right) =>
      left.kind === 'text' && right.kind === 'text' ? left.index - right.index : 0,
    )
  }
  return result
}

export async function verifyPdf(bytes: Uint8Array): Promise<VerifyResult> {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return failure('PDF bytes are missing')
  const loadingTask = getDocument({ data: Uint8Array.from(bytes) })
  try {
    const pdfJsDocument = await loadingTask.promise
    const seal = await extractSeal(pdfJsDocument)
    const publicKey = hexToBytes(seal.publicKey, 32)
    const computedFingerprint = await fingerprint(publicKey)
    const fingerprintMatches = computedFingerprint === seal.fingerprint.toLowerCase()
    const signatureValid = await verifySignature(
      sealSigningPayload(seal.version, seal.root),
      hexToBytes(seal.signature, 64),
      publicKey,
    )

    const [visibleLines, jpegBytes] = await Promise.all([
      extractVisibleLines(pdfJsDocument),
      extractJpegBytes(bytes),
    ])
    const expectedVisibleByPage = visibleTextLeavesByPage(seal.leaves)
    const actualHashes: Uint8Array[] = []
    const leafResults: LeafVerification[] = []
    const actualTextOffsets = new Map<number, number>()

    for (const leaf of seal.leaves) {
      if (leaf.kind === 'text' && leaf.redacted) {
        actualHashes.push(hexToBytes(leaf.hash, HASH_BYTES))
        leafResults.push({
          kind: 'text',
          page: leaf.page,
          index: leaf.index,
          status: 'redacted',
          expectedHash: leaf.hash,
        })
        continue
      }

      if (leaf.kind === 'image') {
        const image = jpegBytes.get(leaf.page)
        if (!image) {
          actualHashes.push(new Uint8Array(HASH_BYTES))
          leafResults.push({ kind: 'image', page: leaf.page, status: 'missing', expectedHash: leaf.hash })
          continue
        }
        const actual = await leafHash(hexToBytes(leaf.salt, 16), {
          kind: 'image',
          page: leaf.page,
          jpegBytes: image,
        })
        const actualHex = bytesToHex(actual)
        actualHashes.push(actual)
        leafResults.push({
          kind: 'image',
          page: leaf.page,
          status: actualHex === leaf.hash ? 'valid' : 'tampered',
          expectedHash: leaf.hash,
          actualHash: actualHex,
        })
        continue
      }

      const offset = actualTextOffsets.get(leaf.page) ?? 0
      const actualLine = visibleLines.get(leaf.page)?.[offset]
      actualTextOffsets.set(leaf.page, offset + 1)
      if (!actualLine) {
        actualHashes.push(new Uint8Array(HASH_BYTES))
        leafResults.push({
          kind: 'text',
          page: leaf.page,
          index: leaf.index,
          status: 'missing',
          expectedHash: leaf.hash,
        })
        continue
      }
      const actual = await leafHash(hexToBytes(leaf.salt, 16), {
        kind: 'text',
        page: leaf.page,
        index: leaf.index,
        text: actualLine.text,
      })
      const actualHex = bytesToHex(actual)
      actualHashes.push(actual)
      leafResults.push({
        kind: 'text',
        page: leaf.page,
        index: leaf.index,
        status: actualHex === leaf.hash ? 'valid' : 'tampered',
        expectedHash: leaf.hash,
        actualHash: actualHex,
        actualText: actualLine.text,
      })
    }

    for (const [page, lines] of visibleLines) {
      const expectedCount = expectedVisibleByPage.get(page)?.length ?? 0
      for (const line of lines.slice(expectedCount)) {
        leafResults.push({ kind: 'text', page, status: 'unexpected', actualText: line.text })
      }
    }

    const actualRoot = bytesToHex(await merkleRoot(actualHashes))
    const leafSetValid = leafResults.every((leaf) => leaf.status === 'valid' || leaf.status === 'redacted')
    const valid =
      fingerprintMatches &&
      signatureValid &&
      actualRoot === seal.root &&
      leafSetValid &&
      pdfJsDocument.numPages === jpegBytes.size

    return {
      valid,
      error: valid ? undefined : 'PDF content or cryptographic seal does not match',
      visibleCount: seal.leaves.filter((leaf) => leaf.kind === 'text' && !leaf.redacted).length,
      redactedCount: seal.redactedCount,
      fingerprint: seal.fingerprint,
      issuerSealPresent: false,
      leafResults,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'PDF verification failed'
    return failure(message)
  } finally {
    await loadingTask.destroy()
  }
}
