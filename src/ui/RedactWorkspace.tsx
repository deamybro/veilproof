import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react'
import { buildSealedPdf } from '../engine/pdf'
import { planRedaction } from '../engine/redact'
import { generateKeys } from '../engine/sign'
import type { BoundingBox } from '../engine/lines'
import { canvasToJpegBytes, renderPdf, type RenderedPage } from './pdf-client'

interface LoadedDocument { name: string; pages: RenderedPage[] }
interface Point { x: number; y: number }
interface PageEditorProps {
  page: RenderedPage
  pageIndex: number
  selected: readonly number[]
  onChange: (indexes: number[]) => void
}

function downloadBytes(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.length)
  copy.set(bytes)
  const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/pdf' }))
  const anchor = window.document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function displayBox(box: BoundingBox, canvas: HTMLCanvasElement) {
  return {
    left: `${(box.x / canvas.width) * 100}%`,
    top: `${((canvas.height - box.y - box.height) / canvas.height) * 100}%`,
    width: `${(box.width / canvas.width) * 100}%`,
    height: `${(box.height / canvas.height) * 100}%`,
  }
}

function PageEditor({ page, pageIndex, selected, onChange }: PageEditorProps) {
  const visibleCanvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState<Point | null>(null)
  const [current, setCurrent] = useState<Point | null>(null)

  useEffect(() => {
    const canvas = visibleCanvas.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    canvas.width = page.canvas.width
    canvas.height = page.canvas.height
    context.drawImage(page.canvas, 0, 0)
  }, [page])

  function pointFromEvent(event: PointerEvent<HTMLDivElement>): Point {
    const rect = stage.current!.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(page.canvas.width, (event.clientX - rect.left) * (page.canvas.width / rect.width))),
      y: Math.max(0, Math.min(page.canvas.height, (event.clientY - rect.top) * (page.canvas.height / rect.height))),
    }
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    setStart(point)
    setCurrent(point)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!start) return
    const end = pointFromEvent(event)
    const left = Math.min(start.x, end.x)
    const top = Math.min(start.y, end.y)
    const width = Math.abs(end.x - start.x)
    const height = Math.abs(end.y - start.y)
    if (width > 3 && height > 3) {
      const box = { x: left, y: page.canvas.height - top - height, width, height }
      const planned = planRedaction(page.lines, [box]).redactedIndexes
      onChange([...new Set([...selected, ...planned])].sort((a, b) => a - b))
    }
    setStart(null)
    setCurrent(null)
  }

  const dragBox = start && current ? {
    x: Math.min(start.x, current.x), y: Math.min(start.y, current.y),
    width: Math.abs(current.x - start.x), height: Math.abs(current.y - start.y),
  } : null

  return (
    <article className="page-card">
      <header className="page-heading">
        <span>Page {pageIndex + 1}</span>
        <span>{selected.length} line{selected.length === 1 ? '' : 's'} marked</span>
      </header>
      <div className="page-stage" ref={stage} onPointerDown={begin}
        onPointerMove={(event) => { if (start) setCurrent(pointFromEvent(event)) }}
        onPointerUp={finish} onPointerCancel={() => { setStart(null); setCurrent(null) }}>
        <canvas ref={visibleCanvas} aria-label={`PDF page ${pageIndex + 1}`} />
        {selected.map((index) => <span className="snapped-redaction"
          style={displayBox(page.lines[index].bbox, page.canvas)} key={index} />)}
        {dragBox && <span className="drag-selection" style={{
          left: `${(dragBox.x / page.canvas.width) * 100}%`,
          top: `${(dragBox.y / page.canvas.height) * 100}%`,
          width: `${(dragBox.width / page.canvas.width) * 100}%`,
          height: `${(dragBox.height / page.canvas.height) * 100}%`,
        }} />}
      </div>
      {selected.length > 0 && <button className="text-button" type="button"
        onClick={() => onChange([])}>Clear page marks</button>}
    </article>
  )
}

export function RedactWorkspace() {
  const [loaded, setLoaded] = useState<LoadedDocument | null>(null)
  const [selected, setSelected] = useState<number[][]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadFile(file: File) {
    setError(null)
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Choose a PDF file.')
      return
    }
    setBusy(true)
    try {
      const pages = await renderPdf(new Uint8Array(await file.arrayBuffer()))
      setLoaded({ name: file.name, pages })
      setSelected(pages.map(() => []))
    } catch (reason) {
      setLoaded(null)
      setError(reason instanceof Error ? reason.message : 'The PDF could not be opened.')
    } finally { setBusy(false) }
  }

  async function burnAndSeal() {
    if (!loaded) return
    setBusy(true)
    setError(null)
    try {
      const pages = await Promise.all(loaded.pages.map(async (page, pageIndex) => {
        const burned = window.document.createElement('canvas')
        burned.width = page.canvas.width
        burned.height = page.canvas.height
        const context = burned.getContext('2d')
        if (!context) throw new Error('Canvas rendering is unavailable.')
        context.drawImage(page.canvas, 0, 0)
        context.fillStyle = '#050507'
        for (const index of selected[pageIndex]) {
          const box = page.lines[index].bbox
          context.fillRect(box.x, burned.height - box.y - box.height, box.width, box.height)
        }
        return { width: burned.width, height: burned.height, lines: page.lines,
          jpegBytes: await canvasToJpegBytes(burned) }
      }))
      const bytes = await buildSealedPdf(pages, selected, await generateKeys())
      downloadBytes(bytes, `${loaded.name.replace(/\.pdf$/i, '')}.veilproof.pdf`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Burn & Seal failed.')
    } finally { setBusy(false) }
  }

  function acceptDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void loadFile(file)
  }

  const markedCount = selected.reduce((total, page) => total + page.length, 0)
  return (
    <section className="workspace" aria-labelledby="redact-title">
      <div className="workspace-intro"><div><p className="section-index">01 / Redact</p>
        <h2 id="redact-title">Burn the secret.<br />Keep the proof.</h2></div>
        <p className="lede">Drag across sensitive text. VeilProof snaps to whole lines, burns them into page pixels, rebuilds the PDF, then seals what remains.</p></div>
      {!loaded ? <label className={`drop-zone ${busy ? 'is-busy' : ''}`}
        onDragOver={(event) => event.preventDefault()} onDrop={acceptDrop}>
        <input type="file" accept="application/pdf,.pdf" disabled={busy}
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void loadFile(file) }} />
        <span className="drop-sigil" aria-hidden="true">⌁</span>
        <strong>{busy ? 'Reading locally…' : 'Drop a PDF into the veil'}</strong>
        <span>or choose a file · never uploaded</span>
      </label> : <>
        <div className="document-toolbar"><div><span className="file-name">{loaded.name}</span>
          <span>{loaded.pages.length} page{loaded.pages.length === 1 ? '' : 's'} · {markedCount} line{markedCount === 1 ? '' : 's'} marked</span></div>
          <div className="toolbar-actions"><button className="secondary-button" type="button"
            onClick={() => { setLoaded(null); setSelected([]) }} disabled={busy}>Replace PDF</button>
            <button className="burn-button" type="button" onClick={() => void burnAndSeal()} disabled={busy}>
              {busy ? 'Sealing…' : 'Burn & Seal'}</button></div></div>
        <p className="gesture-hint">Drag a box across text. The violet frame shows the whole line that will be removed.</p>
        <div className="page-list">{loaded.pages.map((page, pageIndex) => <PageEditor
          page={page} pageIndex={pageIndex} selected={selected[pageIndex] ?? []}
          onChange={(indexes) => setSelected((current) => current.map((value, index) => index === pageIndex ? indexes : value))}
          key={pageIndex} />)}</div>
      </>}
      {error && <p className="error-message" role="alert">{error}</p>}
    </section>
  )
}
