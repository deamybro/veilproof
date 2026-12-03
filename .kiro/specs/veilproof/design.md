# VeilProof Design

## Stack

Vite + React + TypeScript, pdf.js (render + text), pdf-lib (build PDF, attachments), WebCrypto, Vitest + fast-check. Deploy static to Cloudflare Pages or Vercel.

## Modules (`src/engine`, pure TS, no DOM)

- `lines.ts`: group pdf.js text items into Lines (tolerance on y baseline), return text + bbox.
- `canonical.ts`: NFC normalize, canonical JSON.
- `merkle.ts`: leaf hash, root hash.
- `sign.ts`: Ed25519 keygen/sign/verify, fingerprint = first 16 hex of SHA-256(pubkey).
- `redact.ts`: map user boxes to Lines, decide visible vs redacted sets.
- `seal.ts`: build and parse the seal bundle.
- `verify.ts`: recompute and compare, return per-leaf results.

`src/ui` holds the DOM-dependent pieces: canvas rendering to JPEG, page painting, drag-to-redact, drop zones.

## Build pipeline (Burn & Seal)

- pdf.js renders each page to canvas at 1.5x.
- Selected Line bboxes are filled black on the canvas.
- Canvas to JPEG bytes (quality 0.92). `embedJpg` stores the raw bytes, so the stream equals what we hash.
- pdf-lib creates a new document, draws each JPEG, then draws visible Lines as invisible text (opacity 0) at their bboxes.
- Leaves: one per visible Line and one per page image. Redacted Lines contribute hash only.
- Sign root, attach `veilproof.seal.json`.

## Verify pipeline

Load PDF with pdf-lib to read image stream bytes; load with pdf.js to read text and attachment. Recompute leaves with the stored salts, compare to stored hashes, rebuild root, verify signature.

## Known limits

- A sealer can seal a forged original. Issuer seal plus key fingerprint is the mitigation.
- Image leaves bind page pixels but visible text is bound by the text layer; both must match.
- OCR is out of scope: scanned PDFs without text layers can only be sealed as images.

## Correctness properties

- I1 Zero leakage, I2 Tamper sensitivity, I3 Idempotence (see requirements).
- P4 Root is order sensitive: swapping two leaves changes the root.
- P5 Salts unique per leaf per seal.
