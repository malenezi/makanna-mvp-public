# T-05-04 ingestion (A01): evidence, 11 Dec 2026

**State: In Progress.** PDF and DOCX text extraction, validation, scanned-document identification, mandatory malware scanning with a ClamAV adapter, and time and memory limits are built and tested on synthetic documents. Still open:
- OCR, which is a separate capability, not approved and out of scope;
- verification against a real ClamAV daemon;
- core-to-AI orchestration (T-06-02);
- required CI, which has not run (D-14).

## What it does

`apps/ai-service/makanna_ai/ingestion/` runs these steps in order, entirely in memory:

1. **Mandatory scan before parsing.**
   - Every file goes to the scanner first; no parser sees it before a clean verdict.
   - A detection refuses it (`INFECTED`). A scanner that is unreachable, times out, or returns an incomplete or malformed reply refuses it too (`SCAN_UNAVAILABLE`, fail closed). Only the exact replies `stream: OK` and `stream: <signature> FOUND` are trusted.
   - `ClamdScanner` speaks ClamAV's INSTREAM protocol. It is the default (`MAKANNA_AI_SCANNER=clamd`); without a configured ClamAV every file is refused, and production refuses to start without `MAKANNA_AI_CLAMD_HOST`.
   - The development stand-in `EicarOnlyScanner` only detects the EICAR test file. It is not malware protection. Ingestion refuses it (`SCANNER_NOT_APPROVED`) unless the caller explicitly allows it, which only local tests do, and settings refuse it outside the `development` and `test` environments. A result scanned by it is recorded as `scanTrust: development-only`, never as a production scan.
2. **Validate.**
   - Empty files, files over 5 MB and unsupported declared types are refused.
   - The real type comes from the first bytes, not the name, and must match the declared type.
   - PDFs: encryption is refused, and so is active content (JavaScript, launch actions, embedded files, open actions, forms). Active content is checked twice: on the raw bytes with `#xx` name escapes decoded, and again on the parsed document. More than 30 pages is refused.
   - DOCX:
     - macros are refused;
     - archives with more than 500 entries, over 40 MB unpacked or a compression ratio above 100 are refused (zip bombs);
     - path-traversal entries are refused;
     - XML with a DTD or entities is refused (entity expansion);
     - a ZIP that is not a Word document is refused.
3. **Extract.**
   - PDF: pypdf, page by page. Lines are put back into reading order for Arabic, because PDF text comes out in visual order.
   - DOCX: the body, headers, footers, footnotes and endnotes are read from the package XML using the standard library only.
4. **Normalize** (`ar-norm-v1`).
   - Arabic presentation forms and ligatures become base letters.
   - Diacritics, tatweel and direction marks are removed; Eastern digits become Latin digits; whitespace is collapsed.
   - Spelling is kept, so masking and evidence quotes read the real words. A one-for-one folded form (alef, yaa, taa marbuta, hamza carriers) is available for matching.
   - An offset map takes any span of the normalized text back to the extracted text.
5. **Identify scanned documents as unsupported.** Pages with images and almost no text are counted. A mostly scanned PDF returns status `unsupported_scanned` with `ocr: not_available`, no text is guessed from images, and it cannot be masked for a model. **OCR is a separate capability pending its own approval; it is out of the current scope.**
6. **Time and resource limits.** Validation and extraction run in a fresh worker process (`python -I`), separate from the service, with a wall-clock timeout (30 s), an address-space limit (1024 MB), a CPU-time limit (20 s), no core dumps and no file writes (file size limit 0; temporary-file functions disabled). Exceeding a limit refuses the file (`TIMEOUT`, `RESOURCE_LIMIT`). Configuration can tighten these limits but not remove them (upper bounds 120 s, 2048 MB, 120 s). The worker's error output, which can quote document text, is discarded.
7. **Quality and provenance.** Each result records:
   - counts of pages, scanned pages, characters and letters;
   - the Arabic share, replacement characters, and the language per segment;
   - the input SHA-256 and size, the scanner, its verdict and trust level, the isolation limits, the extractor version, the normalization and ingestion versions (`a01-v1`), and the time.
8. **Masking boundary.** Extracted text is never sent to a model as it is: `masked_for_model` runs the masking controls, and the gateway checks the text again. A document that needs OCR cannot be masked for a model (`NOT_EXTRACTED`).
9. **Temporary files and retention.** Ingestion writes none: the worker cannot write files, and a test proves it. Extracted text is returned to the caller and not stored or logged by ingestion. For later stages that need a path (OCR), `private_workdir` creates a 0700 directory with 0600 files and deletes it on exit, including when the stage fails.

## Extraction quality on the synthetic fixtures

The fixtures are generated by `apps/ai-service/scripts/make-ingestion-fixtures.mjs` with Chromium. They contain synthetic data only.

| Fixture | Status | Pages | Characters | Languages | Source-word recall | Masked |
|---|---|---|---|---|---|---|
| `cv-ar.pdf` | extracted | 1 | 224 | ar | 100 % | person 1, phone 1, email 1 |
| `cv-en.pdf` | extracted | 1 | 257 | en | 100 % | person 1, phone 1, email 1 |
| `cv-mixed.pdf` | extracted | 1 | 127 | mixed | 100 % | person 2 |
| `cv-scanned.pdf` | unsupported_scanned | 1 (1 scanned) | 0 | none | n/a (OCR) | n/a |

Known limits:
- In right-to-left PDF lines, the order of Latin items in a list and the spacing around numbers can differ from the source. For example, "Excel، SAP" comes back as "SAP، Excel". Words are recovered, but exact punctuation placement is not guaranteed.
- The fixtures are four short documents produced by one PDF engine. Quality on real-world CVs from other tools, multi-column layouts and tables is **not** measured. That needs a larger synthetic corpus or the independent set (CF-13).

## Tests

`apps/ai-service/tests/test_ingestion.py` has 57 tests (local runs; not CI), covering:
- recall per fixture, languages, reading order, provenance, offsets, normalization, scanned detection, DOCX body and header;
- the masking boundary through the gateway, and injected instructions kept as plain data;
- empty, oversized, unsupported, executable, wrong-type, garbage, truncated and broken-ZIP files;
- EICAR refused before any type check, and a scanner outage;
- encrypted PDFs, JavaScript, active content found only after parsing, an obfuscated JavaScript name, and too many pages;
- an image-less empty PDF;
- DOCX macros, entity expansion, a zip bomb, path traversal, a non-Word ZIP and an empty DOCX;
- refusals that carry no file content;
- the ClamAV adapter (clean, found, unreachable);
- no temporary files, a worker that cannot write files, and private work directories;
- the stand-in refused unless allowed and never recorded as a production scan; settings refusing it outside development; default settings failing closed without ClamAV; untrusted and incomplete ClamAV replies refused; a clean ClamAV verdict recorded as production;
- time and memory limits refusing the file, limits that configuration cannot remove, and worker and in-process extraction giving the same result.

## Open

- **OCR** (Arabic and English) for scanned pages: a separate capability, not started.
- **Real ClamAV verification**: the adapter is tested against a protocol stand-in only. ClamAV runs with portable staging (T-11-06).
- **Orchestration**: core fetching the quarantined object, calling ingestion, and storing the outcome is T-06-02. No job handler is registered yet, so a `process_cv` job still fails with `NO_HANDLER`.
- **Limits under load**: the per-document limits are tested locally; behaviour with many concurrent documents (worker pool size, queueing) is set with orchestration (T-06-02).
