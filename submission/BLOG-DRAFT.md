# Burn the Secret, Keep the Proof: Building VeilProof with Kiro

*This post was written as part of the Kiroween 2026 hackathon.*

The most dangerous PDF redaction can look completely convincing. A black rectangle hides a bank account number on screen, but the live text remains underneath. Select all, copy, paste—and the secret returns.

I built VeilProof to address that failure and the trust problem that follows it. VeilProof is a fully client-side web app that permanently removes selected PDF lines, then cryptographically seals the visible content so a recipient can detect later changes.

## Redaction is deletion, not decoration

VeilProof never edits the original PDF. The user drops a file, drags across sensitive text, and the selection snaps to complete extracted lines. On **Burn & Seal**, every page is rendered locally. Selected lines are painted into the pixel data, and a new PDF is constructed from scratch.

The new document contains one JPEG per page and an invisible text layer containing only visible lines. That preserves search and copy for allowed content without carrying redacted text, previous revisions, annotations, metadata, or hidden objects into the output.

The repository includes an intentionally unsafe demo PDF. It places a black rectangle over a live account number. Copying its text exposes the number immediately—the exact anti-pattern VeilProof is designed to eliminate.

## A seal that verifies the file, not itself

Safe redaction answers “is the secret gone?” It does not answer “was the remaining document changed later?”

VeilProof gives every text line and page image a fresh random salt and a SHA-256 leaf. Redacted lines retain only their hash; their salt and plaintext are not included. The ordered leaf hashes form a root, and VeilProof signs the root plus format version using Ed25519.

The critical rule is that verification must not trust stored claims. The Verify tab reads the PDF's actual visible text layer and raw JPEG streams, recomputes the available leaves and root, and verifies the signature. A changed visible character or page image produces a red result and identifies the affected leaf. Missing, malformed, or unverifiable seals also fail red.

## Where Kiro changed the build

My favorite part of Kiro was the ability to turn security intent into repository-local guardrails instead of leaving it in a chat transcript.

I split the work deliberately:

- The engine was spec-driven. Steering fixed the claims, privacy boundary, pure-TypeScript architecture, and forbidden anti-patterns. Requirements expressed redaction and verification as observable behavior. The design mapped those requirements into small modules.
- The UI was allowed to be exploratory. I could iterate on a dark forensic visual language without letting visual experimentation weaken the engine contract.

That split changed how I approached AI-assisted development. Instead of asking for a large feature and reviewing the result afterward, I made Kiro work inside a series of explicit proof obligations.

Three invariants drove the build:

1. **Zero leakage:** generated secret strings must not appear in output bytes, extracted text, metadata, or the seal.
2. **Tamper sensitivity:** changing one visible character or one image byte must fail verification and identify the affected leaf.
3. **Idempotence:** verification must not mutate a file, and resealing verified visible content must remain valid.

Vitest and fast-check exercise those properties, alongside unit tests and three generated PDF fixtures. Two Kiro hooks keep the feedback loop short: one runs the invariant suite whenever engine or test files change, while the other scans edited source for forbidden network APIs and remote asset URLs.

The result is 42 passing tests and a production build whose PDF worker and dependencies are bundled locally. There is no backend, upload, analytics, CDN, `fetch`, XHR, or WebSocket at runtime.

## Proof, not provenance

VeilProof's most important sentence is also its limit: it proves absence and post-seal integrity, not authenticity.

Anyone can seal a forged source document. Proving that an original came from a bank, employer, or government requires that issuer to sign the original and that the verifier independently trust the issuer's key. An issuer-seal flow is the logical next step, but it would be dishonest to imply that the submitted version already provides it.

That distinction made the project better. Kiro's steering file did not just describe what to build; it also recorded what the product must never claim.

VeilProof is open source under MIT. Try the local-only app, inspect the committed `.kiro/` specifications and hooks, and use the leaky demo PDF to see why decorative redaction is not enough.

- Live app: https://deamybro.github.io/veilproof/
- Source: https://github.com/deamybro/veilproof
- Demo: `ADD_AFTER_VIDEO_UPLOAD`
