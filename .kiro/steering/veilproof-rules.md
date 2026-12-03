# VeilProof Rules

## Product truth (never overclaim)

- VeilProof proves: (1) redacted text is absent from the output file, (2) visible content was not changed after sealing, (3) redacted values cannot be brute-forced because every leaf has a random salt.
- VeilProof does NOT prove the original document was genuine. Only an issuer signature over the original binds authenticity, and only if the verifier trusts the issuer key fingerprint.
- UI copy and README must state these limits plainly.

## Hard rules

- 100% client-side. No fetch/XHR to any server, no analytics, no CDN scripts at runtime. Bundle everything.
- Never invent, default or mock data in the engine. Fail loudly on malformed input.
- All crypto via WebCrypto (SubtleCrypto). No hand-rolled hashing or signing.
- Engine code (`src/engine/**`) must be pure TypeScript with zero DOM access so it is testable in Node.
- Canonical serialization: UTF-8, NFC-normalized text, JSON with sorted keys, no whitespace.

## Anti-patterns to reject

- Drawing a black rectangle over live text and calling it redaction.
- Storing redacted plaintext anywhere (output file, logs, console, error messages).
- Verifying by trusting values read from the file without recomputing hashes.
- Swallowing verification errors into a green state.

## Workflow

- Spec-driven for `src/engine/**` (`requirements.md` is the source of truth).
- Vibe-code allowed for `src/ui/**` only.
- Every engine change must keep `npm test` green (property tests included).
