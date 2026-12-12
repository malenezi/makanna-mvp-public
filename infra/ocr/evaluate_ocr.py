"""OCR evaluation on synthetic scanned CVs (T-05-04, D-16). Local only, synthetic data only.

Takes profiles from eval-synth-v1 (dev split), renders each CV as a clean and a noisy scanned PDF
(make-scanned-set.mjs), reads them through the production path (scan stand-in, limited worker,
OCR), and compares with the same CV as text:
- word recall of the OCR text against the source text (normalized and folded);
- skills found by the lexical extractor on OCR text vs on the source text, and vs the gold skills;
- identifiers (name, phone, email) left unmasked after OCR, with the seeker's fingerprints.

Usage (from apps/ai-service):
  uv run python ../../infra/ocr/evaluate_ocr.py OUT.json [N per language, default 15]
"""

from __future__ import annotations

import json
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from makanna_ai.evaluation.extraction_eval import WEAK, _Source
from makanna_ai.evaluation.harness.dataset import load
from makanna_ai.evaluation.harness.pipeline import _identifiers, _leaked, seeker_fingerprints
from makanna_ai.extraction import LexicalSkillExtractor, load_lexicon, segments_of
from makanna_ai.ingestion import EicarOnlyScanner, ingest
from makanna_ai.ingestion.normalize import fold, normalize
from makanna_ai.ingestion.ocr import OcrConfig
from makanna_ai.masking import mask

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "synthetic" / "evaluation" / "eval-synth-v1"
WORD = re.compile(r"[\w@.+\-]+", re.UNICODE)


def words(text: str) -> list[str]:
    return [w for w in WORD.findall(fold(normalize(text)[0]).lower()) if len(w) > 1]


def f1(found: set[str], gold: set[str]) -> float:
    if not found and not gold:
        return 1.0
    tp = len(found & gold)
    return 0.0 if tp == 0 else 2 * tp / (len(found) + len(gold))


def main(out_path: str, per_lang: int = 15) -> int:
    _, profiles, _ = load(DATA, "dev")
    chosen: list[Any] = []
    for lang in ("ar", "en", "mixed"):
        chosen += [p for p in profiles if p.lang == lang and p.twin_of is None][:per_lang]
    extractor = LexicalSkillExtractor(load_lexicon())
    tesseract = shutil.which("tesseract")
    if tesseract is None:
        print("tesseract not installed")
        return 2
    ocr = OcrConfig(enabled=True, binary=tesseract)
    rows: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory() as tmp:
        spec = Path(tmp) / "set.json"
        spec.write_text(json.dumps([{"id": p.id, "lang": p.lang, "cv": p.cv} for p in chosen]))
        subprocess.run(  # noqa: S603 - fixed script in this repository
            ["node", str(ROOT / "infra/ocr/make-scanned-set.mjs"), str(spec), tmp], check=True
        )
        for p in chosen:
            src = _Source(p.cv)
            fps = seeker_fingerprints(p)
            text_mask = mask(src.text, fingerprints=fps)
            text_skills = {
                s.skill
                for s in extractor.extract(text_mask, src, [(0, len(src.text), "body")]).skills
                if not WEAK & set(s.flags)
            }
            gold = set(p.skills)
            for variant in ("", "-noisy"):
                data = (Path(tmp) / f"{p.id}{variant}.pdf").read_bytes()
                t0 = time.perf_counter()
                r = ingest(data, "application/pdf", EicarOnlyScanner(), allow_dev_scanner=True, ocr=ocr)
                seconds = time.perf_counter() - t0
                row: dict[str, Any] = {
                    "id": p.id,
                    "lang": p.lang,
                    "variant": variant.strip("-") or "clean",
                    "status": r.status,
                    "ocr": r.quality.get("ocr"),
                    "confidence": r.quality.get("ocrConfidence"),
                    "seconds": round(seconds, 2),
                }
                if r.status == "extracted":
                    src_words = words(p.cv)
                    got = set(words(r.text))
                    row["wordRecall"] = round(sum(w in got for w in src_words) / len(src_words), 3)
                    masked = mask(r.text, fingerprints=fps)
                    leaked = 0
                    total = 0
                    for values in _identifiers(p).values():
                        for v in values:
                            if v in p.cv:
                                total += 1
                                leaked += int(v in r.text and _leaked(v, r.text, masked.text))
                    row["identifiers"], row["leaked"] = total, leaked
                    found = {
                        s.skill
                        for s in extractor.extract(masked, r, segments_of(r.segments)).skills
                        if not WEAK & set(s.flags)
                    }
                    row["skillsSameAsText"] = found == text_skills
                    row["f1VsText"] = round(f1(found, text_skills), 3)
                    row["f1VsGold"] = round(f1(found, gold), 3)
                    row["textF1VsGold"] = round(f1(text_skills, gold), 3)
                rows.append(row)

    def summary(sel: list[dict[str, Any]]) -> dict[str, Any]:
        ok = [r for r in sel if r["status"] == "extracted"]
        return {
            "files": len(sel),
            "read": len(ok),
            "meanWordRecall": round(statistics.mean(r["wordRecall"] for r in ok), 3) if ok else None,
            "minWordRecall": min((r["wordRecall"] for r in ok), default=None),
            "skillsSameAsText": sum(r["skillsSameAsText"] for r in ok),
            "meanF1VsText": round(statistics.mean(r["f1VsText"] for r in ok), 3) if ok else None,
            "meanF1VsGold": round(statistics.mean(r["f1VsGold"] for r in ok), 3) if ok else None,
            "textMeanF1VsGold": round(statistics.mean(r["textF1VsGold"] for r in ok), 3)
            if ok
            else None,
            "identifiers": sum(r.get("identifiers", 0) for r in ok),
            "leaked": sum(r.get("leaked", 0) for r in ok),
            "p95Seconds": sorted(r["seconds"] for r in sel)[max(0, int(0.95 * len(sel)) - 1)],
        }

    groups = {
        f"{lang}/{variant}": summary(
            [r for r in rows if r["lang"] == lang and r["variant"] == variant]
        )
        for lang in ("ar", "en", "mixed")
        for variant in ("clean", "noisy")
    }
    report = {
        "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "dataset": "eval-synth-v1 dev profiles (synthetic), rendered by infra/ocr/make-scanned-set.mjs",
        "engine": rows and next((r for r in rows if r["ocr"]), {}).get("ocr"),
        "ocrConfig": {"maxPages": ocr.max_pages, "minConfidence": ocr.min_confidence},
        "overall": summary(rows),
        "groups": groups,
        "rows": rows,
        "evidenceLevel": "local run, not CI, not staging",
    }
    Path(out_path).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"overall": report["overall"], "groups": groups}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 15))
