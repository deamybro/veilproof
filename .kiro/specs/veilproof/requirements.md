# VeilProof Requirements

## Glossary

- **Line:** a run of text items from pdf.js sharing a baseline, in reading order.
- **Leaf:** `SHA-256(salt || canonical({page, index, text}))` for a text line, or `SHA-256(salt || page || jpegBytes)` for a page image.
- **Seal:** JSON bundle `{version, leaves[], root, signature, publicKey, fingerprint, redactedCount}`.
- **Issuer seal:** seal produced over the ORIGINAL file by its issuer, before any redaction.

## R1 Redaction

- WHEN the user marks regions on a page, THE system SHALL snap each region to whole Lines it intersects.
- WHEN "Burn & Seal" is run, THE system SHALL produce a new PDF built from scratch (not an edit of the input), so no prior revisions, annotations, metadata or hidden objects survive.
- THE output SHALL contain page images (JPEG) with redacted areas painted black in pixel data before encoding.
- THE output SHALL contain an invisible text layer holding ONLY the visible Lines.

## R2 Zero leakage (invariant I1)

- FOR ALL inputs and redaction selections, no redacted Line's text (any substring of 4+ chars) SHALL appear in the output's raw bytes, extracted text, document info, XMP, or embedded seal.
- THE seal SHALL contain only the hash for redacted leaves, never their salt or text.

## R3 Sealing

- THE system SHALL give every leaf a fresh 16-byte random salt.
- THE system SHALL compute `root = SHA-256` over the ordered concatenation of all leaf hashes.
- THE system SHALL sign the root plus version with Ed25519 (WebCrypto) and embed the seal as a PDF attachment `veilproof.seal.json`.
- WHERE an issuer key is supplied, THE system SHALL verify the issuer seal over the original and carry its root and signature in the output.

## R4 Verification

- WHEN a PDF is dropped into Verify, THE system SHALL extract the seal, recompute every visible leaf from the file's actual text layer and image bytes, recompute the root, and verify the signature.
- THE system SHALL report: valid/invalid, number of visible vs redacted leaves, signer fingerprint, and whether an issuer seal is present.
- IF any visible leaf mismatches, THEN THE system SHALL mark verification failed and highlight the exact line (page and index).
- IF the seal is missing, malformed or the signature fails, THEN THE system SHALL show failure and never show a green state.

## R5 Tamper sensitivity (invariant I2)

FOR ALL sealed outputs and ANY single-character change to a visible Line, or any byte change to a page image, verification SHALL fail and identify that leaf.

## R6 Idempotence (invariant I3)

Verifying a valid output SHALL NOT change it, and re-sealing a verified output SHALL still pass verification with the same visible content.

## R7 Leak Check (X-Ray, stretch)

WHEN a PDF is dropped into X-Ray, THE system SHALL report revision count (`%%EOF` occurrences), metadata fields, and text that exists beneath filled rectangles.

## R8 Constraints

- No network access at runtime.
- Works on PDFs up to 50 pages, in under 10 seconds for 10 pages on a mid-range laptop.
- Honest limits shown in the UI (see steering).
