# VeilProof Tasks

- [ ] 1. Repo, MIT LICENSE, README with honest limits, `.kiro` committed (never gitignored)
- [ ] 2. Vite + React + TS scaffold, Vitest, fast-check
- [ ] 3. `canonical.ts` + tests
- [ ] 4. `merkle.ts` (leaf/root) + property tests P4, P5
- [ ] 5. `sign.ts` Ed25519 + fingerprint + tests
- [ ] 6. `lines.ts` grouping against 3 fixture PDFs (payslip, invoice, bank statement; generate with pdf-lib)
- [ ] 7. `redact.ts` + `seal.ts`
- [ ] 8. `verify.ts` with per-leaf results
- [ ] 9. Property tests I1, I2, I3 (generate random secret strings, redact, assert absent from bytes and extracted text; mutate one char, assert failure names the leaf)
- [ ] 10. UI: Redact tab (render, drag boxes snapped to lines, Burn & Seal, download)
- [ ] 11. UI: Verify tab (drop, green/red states, tampered line highlight, signer fingerprint)
- [ ] 12. Demo fixture: a "leaky" PDF with black rectangle over live text
- [ ] 13. Deploy public HTTPS URL; confirm no network calls in devtools
- [ ] 14. Stretch: X-Ray tab (R7)
- [ ] 15. Stretch: issuer seal flow (R3.4)
- [ ] 16. Demo video (<3 min), Kiro write-up (specs vs vibe split, 2 hooks, steering, PBT), blog post with Kiroween 2026 mention, submit early
