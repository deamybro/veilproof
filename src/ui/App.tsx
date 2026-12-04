import { useState } from 'react'
import { RedactWorkspace } from './RedactWorkspace'
import { VerifyWorkspace } from './VerifyWorkspace'

export function App() {
  const [mode, setMode] = useState<'redact' | 'verify'>('redact')
  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="VeilProof home"><span className="brand-mark" aria-hidden="true">V</span><span>VeilProof</span></a>
        <nav className="mode-tabs" aria-label="VeilProof mode">
          <button className={mode === 'redact' ? 'is-active' : ''} type="button" onClick={() => setMode('redact')}>Redact</button>
          <button className={mode === 'verify' ? 'is-active' : ''} type="button" onClick={() => setMode('verify')}>Verify</button>
        </nav>
        <span className="local-badge"><i /> Local only</span>
      </header>
      <main id="top">{mode === 'redact' ? <RedactWorkspace /> : <VerifyWorkspace />}</main>
      <footer className="site-footer"><p><strong>Proof, not provenance.</strong> VeilProof proves redacted text is absent and visible content has not changed after sealing. It does not prove the original was genuine.</p><span>MIT · Kiroween 2026</span></footer>
    </div>
  )
}
