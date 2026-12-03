import { RedactWorkspace } from './RedactWorkspace'

export function App() {
  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="VeilProof home"><span className="brand-mark" aria-hidden="true">V</span><span>VeilProof</span></a>
        <nav className="mode-tabs" aria-label="VeilProof mode"><button className="is-active" type="button">Redact</button><button type="button" disabled>Verify</button></nav>
        <span className="local-badge"><i /> Local only</span>
      </header>
      <main id="top"><RedactWorkspace /></main>
      <footer className="site-footer"><p><strong>Proof, not provenance.</strong> VeilProof proves redacted text is absent and visible content has not changed after sealing. It does not prove the original was genuine.</p><span>MIT · Kiroween 2026</span></footer>
    </div>
  )
}
