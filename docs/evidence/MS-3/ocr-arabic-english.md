# Arabic and English OCR for scanned CVs (T-05-04, D-16) — 12 Dec 2026

Evidence level: **local runs in the build environment**. Not CI (GitHub Actions refused for billing), not staging. Synthetic CVs only.

## What is built (PR 57)

- **Engine.** Tesseract 5.3.4 (Apache-2.0) with the Arabic and English language data from Ubuntu `tesseract-ocr-ara` / `tesseract-ocr-eng` 1:4.1.0-2 (tessdata_fast, Apache-2.0). Pages are rendered by PDFium through `pypdfium2` 5.15.2 (BSD-3-Clause or Apache-2.0; bundled libraries under permissive licences, FreeType taken under its FTL option). New optional extra `ocr` (`pypdfium2`, `numpy`). No PyTorch, no network, no model provider: OCR is local and costs nothing.
- **Pinned data, fail closed.** `makanna_ai/ingestion/ocr.py` checks the SHA-256 of `ara.traineddata` and `eng.traineddata` and the binary's version before reading any page. Missing or altered data, a missing binary or an engine error leave the CV `unsupported_scanned` with `quality.ocr = "unavailable"`: nothing is guessed from images.
- **Same isolation as text extraction.** OCR runs inside the limited extraction worker: wall-clock timeout, address-space and CPU limits (inherited by the Tesseract child), no file writes (image on stdin, TSV on stdout), parallelism cap. One OCR thread per page (`OMP_THREAD_LIMIT=1`).
- **Confidence gate.** Mean word confidence per page; a page under `MAKANNA_AI_OCR_MIN_CONFIDENCE` (default 70, floor 50) gives no text, and a document whose overall confidence is under it stays `unsupported_scanned` with `quality.ocr = "low_confidence"`. At most `MAKANNA_AI_OCR_MAX_PAGES` (default 5, ceiling 10) scanned pages are read; skipped pages are counted (`ocrPagesSkipped`).
- **Traceability.** OCR text segments carry the source `ocr:page:N`; `quality` holds `ocr`, `ocrPages`, `ocrPagesSkipped`, `ocrConfidence`; provenance and job versions hold `tesseract-ocr-v1;tesseract-5.3.4;ara+eng;dpi=300`; the extractor string becomes `pypdf-…+tesseract-5.3.4`. Skill suggestions from OCR text carry the limitation `ocr_text` (and `ocr_partial` when pages were skipped), so the seeker and reviewer can see where the evidence came from.
- **Masking unchanged in order.** OCR text goes through the same masking (rules, keyed fingerprints, NER) before any model, and the gateway re-checks it.
- **Configuration.** `MAKANNA_AI_OCR_BACKEND=none|tesseract` (default `none`); with `tesseract`, the service refuses to start if the engine or the pinned data fail their checks. Deployment images must install `tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng` (CI does; portable staging will).

## Tests (local)

`tests/test_ocr.py`, 21 tests: the six new scanned fixtures (Arabic, English, mixed; clean and noisy) read with ≥ 90 % word recall and the right language; identifiers read by OCR are masked; without OCR a scanned CV stays unsupported; a text PDF is not sent to OCR; low confidence gives no text; altered language data and a missing binary fail closed; the page cap is applied and reported; OCR stays inside the time limit; limits cannot be removed; a full `process_cv` job on a scanned Arabic CV stores masked text and skill suggestions marked `ocr_text`. Full AI suite: 486 passed, 10 skipped.

## Measured run on synthetic CVs

`infra/ocr/evaluate_ocr.py` takes 45 profiles from `eval-synth-v1` (dev split; 15 Arabic, 15 English, 15 mixed), renders each CV as a clean and a noisy scanned PDF (`infra/ocr/make-scanned-set.mjs`), reads all 90 through the production path and compares with the same CV as text. Result: `ocr/ocr-eval-2026-12-12.json`.

| Group | Read | Mean word recall (min) | Skills same as from text | Skill F1 vs gold (text path) | Identifiers left unmasked | p95 seconds |
|---|---|---|---|---|---|---|
| Arabic, clean | 15/15 | 0.969 (0.938) | 15/15 | 0.861 (0.861) | 0/60 | 2.4 |
| Arabic, noisy | 15/15 | 0.946 (0.919) | 15/15 | 0.861 (0.861) | 0/60 | 2.6 |
| English, clean | 15/15 | 0.990 (0.961) | 15/15 | 0.859 (0.859) | 3/60 | 2.5 |
| English, noisy | 15/15 | 1.000 (1.000) | 15/15 | 0.859 (0.859) | 0/60 | 2.9 |
| Mixed, clean | 15/15 | 0.972 (0.950) | 14/15 | 0.842 (0.854) | 0/60 | 2.6 |
| Mixed, noisy | 15/15 | 0.969 (0.949) | 15/15 | 0.854 (0.854) | 0/60 | 2.9 |
| **All** | **90/90** | **0.974 (0.919)** | **89/90** | **0.856 (0.858)** | **3/360** | **2.8** |

**Finding (first run): 3 surnames left visible.** In three English CVs whose header is an Arabic name followed by an English title, OCR misread the Arabic first name ("فهد" → "rags"). The full-name fingerprint (D-17) then no longer matched, so the correctly read surname stayed unmasked; the ONNX NER layer did not catch it either. Phone numbers and emails were all masked.

**Fix and rerun (D-23, decided by Prof. Mamdouh 12 Dec 2026, 13:12 UTC).** Core now also sends a keyed fingerprint for each distinct name word of three or more letters that is not a particle, so each part is masked on its own. Rerun on the same 90 scans (`ocr/ocr-eval-2026-12-12-name-parts.json`, local run): **0/360 identifiers left unmasked**; read 90/90, mean word recall 0.974 (min 0.919), skills same as text 89/90, skill F1 vs gold 0.856 (text path 0.858), p95 2.7 s. Reading and extraction figures are unchanged, as expected: the change only affects masking. This is the result on this synthetic set, not a guarantee for real scans.

## Limits of this evidence

- Synthetic, machine-rendered scans with mild noise. Real phone photos, skew above about 1°, handwriting, stamps, tables and multi-column layouts are not covered; an independent scanned set belongs with CF-13.
- Mean confidence is a heuristic gate, not a guarantee of correct text.
- Masking is a protective control, not a guarantee of anonymization.
