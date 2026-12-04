# VeilProof Demo Script — 2:35 Target

## Recording setup

- Use a 1920×1080 browser window at 100% zoom.
- Keep DevTools closed until the final local-only proof.
- Have `demo/leaky-redaction.pdf` and a normal text PDF ready.
- Pre-record a sealed output so Verify can be shown without waiting.
- Do not show personal files, accounts, notifications, or secrets.

## 0:00–0:18 — The problem

**On screen:** Open `demo/leaky-redaction.pdf`. The account number is visually covered. Select all, copy, and paste into a plain text editor so `0042198831` appears.

**Voiceover:** “A black rectangle is not redaction. The secret can still be copied straight out of this PDF. VeilProof removes the hidden text and then seals everything the recipient is allowed to see.”

## 0:18–0:48 — Select sensitive lines

**On screen:** Open the deployed app. Drop the prepared text PDF. Drag across one sensitive line; show the selection snapping to the whole line.

**Voiceover:** “The file never leaves this browser. VeilProof extracts its lines locally. I drag across sensitive content, and the selection snaps to complete lines so there are no half-redacted fragments.”

## 0:48–1:15 — Burn & Seal

**On screen:** Click **Burn & Seal** and download the result. Open the output and show the blacked line. Copy all visible text into the editor; the selected secret is absent.

**Voiceover:** “Burn & Seal does not edit the source. It renders each page, burns the redaction into the pixels, and builds a clean PDF from scratch. Only visible lines return as a searchable text layer. The secret is absent from the pixels, extracted text, metadata, and embedded seal.”

## 1:15–1:45 — Verify

**On screen:** Switch to Verify and drop the sealed PDF. Hold on the green result, visible/redacted counts, and signer fingerprint.

**Voiceover:** “Each visible line and page image becomes a freshly salted SHA-256 leaf. Their ordered root is signed with Ed25519. Verify reads the actual PDF text and JPEG bytes, recomputes every leaf, and checks the signature. This copy is intact.”

## 1:45–2:08 — Tamper detection

**On screen:** Drop the prepared tampered sample. Show the red result and exact affected line.

**Voiceover:** “Change even one visible character or one image byte and verification fails red. VeilProof identifies the affected leaf instead of returning a vague checksum error. Missing or malformed seals also fail—green is never the default.”

## 2:08–2:28 — Kiro engineering story

**On screen:** Show `.kiro/steering/veilproof-rules.md`, the requirements, task checklist, and the two hooks; briefly show the passing test terminal.

**Voiceover:** “I built the engine spec-first in Kiro. Steering fixes the security claims and architecture. Requirements define three property-tested invariants. Two hooks run tests on engine changes and guard against network APIs. The forensic UI was the one deliberately vibe-coded layer.”

## 2:28–2:35 — Honest close

**On screen:** Return to the app footer: “Proof, not provenance.”

**Voiceover:** “VeilProof proves absence and post-seal integrity—not that the original was genuine. Burn the secret. Keep the proof.”

## Final capture checklist

- Video is under 3:00.
- The deployed HTTPS URL is visible once.
- The leaky copy/paste, successful redaction, green verify, and red tamper result are all shown.
- The `.kiro/` folder and passing tests appear briefly.
- Captions are enabled or burned in.
- Upload is public or unlisted and viewable without signing in.
