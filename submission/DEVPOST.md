# VeilProof — Devpost Submission Copy

## Tagline

Burn the secret. Keep the proof.

## Category

Frankenstein

VeilProof stitches together destructive pixel-level redaction, a visible-only PDF text layer, salted Merkle-style integrity leaves, and Ed25519 signatures in one fully local browser application.

## Inspiration

Many “redacted” PDFs are only wearing black rectangles. The text underneath can still be selected, copied, searched, or recovered from the file. Proper redaction fixes that leak, but it creates a second question: after a safe copy is shared, how can a recipient tell whether its remaining visible content was changed?

VeilProof treats those as one problem. It permanently removes selected lines and cryptographically seals everything that remains.

## What it does

Drop a PDF into the Redact tab and drag across sensitive text. VeilProof snaps each selection to complete extracted lines. **Burn & Seal** renders every page locally, burns selected lines into the page pixels, and builds a new PDF from scratch. Only visible lines return as an invisible text layer, preserving copy/search without preserving the secrets.

The rebuilt PDF contains a `veilproof.seal.json` attachment. Each visible line and page image has a freshly salted SHA-256 leaf; redacted leaves expose only a hash. The ordered leaf hashes form a signed root. The Verify tab reads the PDF's actual text and JPEG streams, recomputes every available leaf, verifies the Ed25519 signature, and reports a green or red result. If visible text or a page image was changed, it identifies the affected line or image leaf.

Everything runs in the browser. There is no backend, upload, analytics, CDN asset, or runtime network request.

## How we built it

- Vite, React, and TypeScript for the application shell
- `pdfjs-dist` for local PDF rendering and text extraction, with its worker bundled by Vite
- `pdf-lib` to construct a clean output PDF from page JPEGs and visible-only text
- WebCrypto SHA-256 and Ed25519, with bundled `@noble/ed25519` fallback
- Vitest and fast-check for unit and property-based tests

The core lives in pure TypeScript under `src/engine` with no DOM access. Canvas rendering, drag interactions, file drop, and downloads live under `src/ui`.

The seal does not trust its own claims during verification. VeilProof extracts the actual PDF text layer and raw JPEG stream bytes, recomputes the hashes and root, then checks the signature. Missing or malformed seals fail red; there is no optimistic green state.

## How Kiro was used

VeilProof was built spec-first in Kiro. The committed `.kiro/` directory is the project's source of truth:

- `steering/veilproof-rules.md` fixes the security claims, forbids runtime networking and hidden plaintext, and draws a hard boundary between the pure engine and DOM UI.
- `specs/veilproof/requirements.md` defines the redaction, sealing and verification behavior as testable requirements, including three correctness invariants.
- `specs/veilproof/design.md` turns those requirements into modules and explicit Burn & Seal / Verify pipelines.
- `specs/veilproof/tasks.md` kept implementation in dependency order and stopped progress whenever tests were red.

Engine work followed the specs; visual work in `src/ui` used a more exploratory “vibe” loop. Two Kiro hooks guarded the boundary: one asks Kiro to run the invariant suite whenever engine or test files change, and one scans edited source for forbidden network APIs and remote URLs.

Property-based testing was especially valuable. Instead of checking only a few hand-authored PDFs, fast-check generated values around the three invariants: redacted secrets do not survive, one-character or image-byte tampering fails verification at the affected leaf, and verification is non-mutating while resealing remains valid.

## Challenges

The hardest part was making verification depend on bytes that genuinely came from the file, not convenient values stored in the seal. That required aligning pdf.js line extraction with the invisible text layer, reading raw DCT/JPEG streams with pdf-lib, preserving leaf ordering, and treating every parsing or signature failure as invalid.

Zero-leakage testing also forced a stricter definition of redaction: a secret must be absent from raw output bytes, extracted text, metadata, and the seal—not merely hidden on screen.

## Accomplishments

- Rebuilds the output from scratch instead of editing the original PDF
- Preserves searchable visible text while dropping redacted plaintext
- Detects visible-line and page-image tampering with per-leaf results
- Runs entirely client-side with bundled workers and crypto fallback
- Includes 42 passing tests across unit, fixture, integration, and property suites
- Includes an intentionally leaky black-rectangle PDF that demonstrates the problem by copy/paste

## What we learned

PDF redaction and PDF integrity are different guarantees, and combining them requires precise language. VeilProof proves absence and post-seal integrity; it does not prove that the source document was authentic. That distinction shaped both the cryptographic format and the UI copy.

Kiro's steering and specs were most useful where requirements were easy to accidentally weaken. The UI could stay creative, while the engine stayed constrained by explicit invariants and repeatable hooks.

## What's next

The deliberate next step is issuer provenance: allow a trusted issuer to sign an original before redaction, then carry that verified issuer root into the final seal. OCR for scanned documents and an X-Ray view for suspicious PDFs are also possible extensions, but they are outside the submitted core.

## Honest limits

VeilProof proves that selected text is absent from its rebuilt output and that visible content has not changed since sealing. It does **not** prove the original document was genuine; anyone can seal a forged source. Scanned PDFs have no line-level redaction without OCR, and redaction currently snaps to whole extracted lines.

## Links

- Live app: https://deamybro.github.io/veilproof/
- Public source: https://github.com/deamybro/veilproof
- Demo video: `ADD_AFTER_VIDEO_UPLOAD`
