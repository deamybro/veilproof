import { GlobalWorkerOptions as LegacyWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import { useState, type DragEvent } from 'react'
import { verifyPdf, type VerifyResult } from '../engine/verify'

LegacyWorkerOptions.workerSrc = workerUrl

interface VerifiedFile {
  name: string
  result: VerifyResult
}

function ResultPanel({ verified }: { verified: VerifiedFile }) {
  const { result } = verified
  const failedLeaves = result.leafResults.filter(
    (leaf) => leaf.status !== 'valid' && leaf.status !== 'redacted',
  )

  return (
    <div className={`verification-result ${result.valid ? 'is-valid' : 'is-invalid'}`}>
      <div className="result-stamp" aria-hidden="true">{result.valid ? '✓' : '×'}</div>
      <div className="result-copy">
        <p className="result-kicker">{verified.name}</p>
        <h3>{result.valid ? 'Seal intact' : 'Verification failed'}</h3>
        <p>{result.valid
          ? 'The visible text and page image bytes match the signed seal.'
          : result.error ?? 'The PDF content does not match its signed seal.'}</p>
      </div>
      <dl className="verification-facts">
        <div><dt>Visible lines</dt><dd>{result.visibleCount}</dd></div>
        <div><dt>Redacted lines</dt><dd>{result.redactedCount}</dd></div>
        <div><dt>Issuer seal</dt><dd>{result.issuerSealPresent ? 'Present' : 'Not present'}</dd></div>
        <div className="fingerprint-fact"><dt>Signer fingerprint</dt><dd>{result.fingerprint ?? 'Unavailable'}</dd></div>
      </dl>
      {!result.valid && failedLeaves.length > 0 && (
        <div className="tamper-list">
          <h4>Tampered leaves</h4>
          {failedLeaves.map((leaf, position) => (
            <div className="tampered-leaf" key={`${leaf.kind}-${leaf.page}-${leaf.index ?? position}`}>
              <span>{leaf.kind === 'image' ? 'Image' : 'Line'} · page {leaf.page + 1}{leaf.index === undefined ? '' : ` · index ${leaf.index}`}</span>
              <strong>{leaf.status}</strong>
              {leaf.actualText && <p>{leaf.actualText}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function VerifyWorkspace() {
  const [verified, setVerified] = useState<VerifiedFile | null>(null)
  const [busy, setBusy] = useState(false)

  async function checkFile(file: File) {
    setBusy(true)
    setVerified(null)
    try {
      const result = await verifyPdf(new Uint8Array(await file.arrayBuffer()))
      setVerified({ name: file.name, result })
    } catch {
      setVerified({
        name: file.name,
        result: {
          valid: false,
          error: 'The file could not be verified.',
          visibleCount: 0,
          redactedCount: 0,
          issuerSealPresent: false,
          leafResults: [],
        },
      })
    } finally { setBusy(false) }
  }

  function acceptDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files[0]
    if (file) void checkFile(file)
  }

  return (
    <section className="workspace verify-workspace" aria-labelledby="verify-title">
      <div className="workspace-intro"><div><p className="section-index">02 / Verify</p>
        <h2 id="verify-title">Trust nothing.<br />Recompute all.</h2></div>
        <p className="lede">VeilProof reads the file’s actual text layer and JPEG streams, rebuilds every visible leaf, then checks the signed root. Stored claims are never trusted.</p></div>
      {!verified ? <label className={`drop-zone verify-drop ${busy ? 'is-busy' : ''}`}
        onDragOver={(event) => event.preventDefault()} onDrop={acceptDrop}>
        <input type="file" accept="application/pdf,.pdf" disabled={busy}
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void checkFile(file) }} />
        <span className="drop-sigil verify-sigil" aria-hidden="true">◇</span>
        <strong>{busy ? 'Recomputing every leaf…' : 'Drop a sealed PDF'}</strong>
        <span>missing or malformed seals fail red</span>
      </label> : <>
        <ResultPanel verified={verified} />
        <button className="verify-another" type="button" onClick={() => setVerified(null)}>Verify another PDF</button>
      </>}
    </section>
  )
}
