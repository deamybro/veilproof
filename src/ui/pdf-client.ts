import { GlobalWorkerOptions, Util, getDocument } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import { groupTextItemsIntoLines, type Line, type PdfTextItemLike } from '../engine/lines'

GlobalWorkerOptions.workerSrc = workerUrl

export interface RenderedPage {
  canvas: HTMLCanvasElement
  lines: Line[]
}

interface PdfJsTextItem {
  str: string
  transform: number[]
  width: number
  height: number
}

function isTextItem(item: unknown): item is PdfJsTextItem {
  return (
    typeof item === 'object' && item !== null && 'str' in item && 'transform' in item &&
    'width' in item && 'height' in item
  )
}

export async function renderPdf(bytes: Uint8Array): Promise<RenderedPage[]> {
  const task = getDocument({ data: Uint8Array.from(bytes) })
  try {
    const document = await task.promise
    if (document.numPages > 50) throw new RangeError('VeilProof supports PDFs up to 50 pages.')
    const pages: RenderedPage[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1.5 })
      const canvas = window.document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      const content = await page.getTextContent()
      const items: PdfTextItemLike[] = content.items.flatMap((rawItem) => {
        if (!isTextItem(rawItem)) return []
        const item = rawItem as unknown as PdfJsTextItem
        const transform = Util.transform(viewport.transform, item.transform)
        const height = Math.max(1, Math.hypot(transform[2], transform[3]))
        return [{
          str: item.str,
          transform: [1, 0, 0, 1, transform[4], canvas.height - transform[5]],
          width: Math.abs(item.width * viewport.scale),
          height,
        }]
      })
      pages.push({ canvas, lines: groupTextItemsIntoLines(items, 3) })
    }
    return pages
  } finally {
    await task.destroy()
  }
}

export async function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => value ? resolve(value) : reject(new Error('Could not encode the redacted page')),
      'image/jpeg', 0.92,
    )
  })
  return new Uint8Array(await blob.arrayBuffer())
}
