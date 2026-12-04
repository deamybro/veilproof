# VeilProof

VeilProof is a 100% client-side PDF redaction and integrity tool for Kiroween 2026. Drop a PDF, select sensitive lines, and use **Burn & Seal** to produce a new PDF whose redacted pixels and text are permanently removed. The output includes a cryptographic seal that lets the Verify tab detect changes to visible text or page images and identify the affected leaf.

**[Try VeilProof](https://deamybro.github.io/veilproof/)** · **[View the public source](https://github.com/deamybro/veilproof)**

## What VeilProof proves

- Redacted text is absent from the rebuilt output file.
- Visible content has not changed since that output was sealed.
- Per-leaf random salts prevent practical brute-force recovery of redacted values from their hashes.

## Honest limits

VeilProof does **not** prove that the original document was genuine. Anyone can seal a forged source. Authenticity requires a trusted issuer signature over the original document and an independently trusted issuer key fingerprint; that issuer flow is a stretch goal, not part of the core claim.

The current scope has additional limits:

- Scanned PDFs without a text layer can only be bound as page images; VeilProof does not perform OCR.
- Redaction snaps to whole extracted text lines, not arbitrary characters or shapes.
- Verification binds both the rebuilt page-image bytes and the invisible visible-only text layer. A mismatch in either makes the result invalid.
- Missing, malformed, or unverifiable seals always produce a red result. There is no green default.

## Privacy and architecture

VeilProof runs entirely in the browser. It has no server, analytics, remote scripts, CDN assets, `fetch`, XHR, or WebSocket calls. PDF parsing and rendering use bundled dependencies. The pure TypeScript engine lives in `src/engine`; DOM, canvas, drag/drop, and download behavior live in `src/ui`.

## The copy-paste leak demo

[`demo/leaky-redaction.pdf`](demo/leaky-redaction.pdf) is intentionally unsafe. It draws a black rectangle over the live bank-account text without removing that text from the PDF.

1. Open the demo PDF in a viewer.
2. Select all text and copy it.
3. Paste into a text editor.
4. The visually covered account number, `0042198831`, appears in the pasted text.

That is the failure VeilProof prevents: the real output is rebuilt from burned page pixels and a visible-only invisible text layer, so redacted plaintext does not survive in content streams, metadata, or the seal.

## Development

The project is spec-driven. The source of truth is committed under `.kiro/`:

- `.kiro/steering/veilproof-rules.md`
- `.kiro/specs/veilproof/requirements.md`
- `.kiro/specs/veilproof/design.md`
- `.kiro/specs/veilproof/tasks.md`

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

## License

MIT
