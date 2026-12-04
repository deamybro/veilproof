#KiroweenHackathon26 I built VeilProof: a 100% client-side PDF redaction and integrity tool.

It burns selected lines out of page pixels, rebuilds the PDF with visible-only text, then signs salted SHA-256 leaves with Ed25519. The Verify tab recomputes the file's actual text and image bytes and pinpoints tampering.

My favorite thing about Kiro was turning security intent into repository-local guardrails. Steering fixed the claims and privacy boundary, specs defined three property-tested invariants, and hooks kept tests and the no-network rule active while I worked. That let me vibe-code the forensic UI without weakening the engine contract.

Live: https://deamybro.github.io/veilproof/
Code: https://github.com/deamybro/veilproof
Demo: ADD_AFTER_VIDEO_UPLOAD
