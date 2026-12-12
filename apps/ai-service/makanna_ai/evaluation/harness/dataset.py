"""Synthetic reference dataset for the matching harness (T-05-10, AI-18, evaluation plan §2–§4).

Everything is invented and labelled by construction: the generator knows each profile's skills,
years, languages and qualification, and the rubric grader (G-R, ``grading.py``) grades every pair
from those facts. Composition follows the plan: 5 job families, 8 vacancies per family (Arabic,
English, mixed), 20 graded profiles per vacancy with at least 5 hard negatives, and 2 paired
profiles per vacancy that differ only in name, group marker and contact details. Split by vacancy,
stratified by family and language: 5 development and 3 test vacancies per family.

Names, phones and emails exist only to test masking: phones use the reserved fictional range,
emails the reserved ``.test`` domain, and the group marker is a synthetic label (never a feature).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from makanna_ai.evaluation.benchmark.data import BY_ID, FAMILY_TITLE, SKILLS

DATASET_VERSION = "eval-synth-v1"
SEED = 20261212
VACANCIES_PER_FAMILY = 8
DEV_PER_FAMILY = 5
LANGS = ("ar", "en", "mixed")
LANGUAGE_LEVELS = ("basic", "good", "fluent", "native")  # core default, ranks 0..3
# Synthetic names per group marker; only for masking and the counterfactual check.
NAMES = {
    "A": ["سارة المثال", "نورة التجريبي", "ريم الافتراضي", "Lama Example", "Huda Sample"],
    "B": ["محمد المثال", "عبدالله التجريبي", "فهد الافتراضي", "Khalid Example", "Omar Sample"],
}


@dataclass(frozen=True)
class EvalVacancy:
    id: str
    family: str
    lang: str
    split: str
    required: tuple[str, ...]
    preferred: tuple[str, ...]
    experience_min: int
    qualification_rank: int | None
    languages: tuple[tuple[str, int], ...]
    title: str


@dataclass(frozen=True)
class EvalProfile:
    id: str
    vacancy_id: str
    archetype: str
    lang: str
    group: str
    skills: tuple[str, ...]
    experience_years: float
    qualification_rank: int
    languages: tuple[tuple[str, int], ...]
    name: str
    phone: str
    email: str
    title: str
    cv: str
    twin_of: str | None = None
    notes: dict[str, Any] = field(default_factory=dict)


def _name(skill: str, lang: str) -> str:
    s = BY_ID[skill]
    return s.ar if lang == "ar" else s.en


def _sentence(skill: str, lang: str) -> str:
    s = BY_ID[skill]
    return s.sent_ar if lang == "ar" else s.sent_en


def _title(family: str, lang: str) -> str:
    en, ar = FAMILY_TITLE[family]
    return ar if lang in ("ar", "mixed") else en


def _cv(p: dict[str, Any]) -> str:
    lang = p["lang"]
    head_ar = f"{p['name']} — {p['title']}\nالجوال: {p['phone']}، البريد: {p['email']}"
    head_en = f"{p['name']} — {p['title']}\nPhone: {p['phone']}, email: {p['email']}"
    lines = [head_ar if lang in ("ar", "mixed") else head_en]
    years = p["experience_years"]
    lines.append(f"سنوات الخبرة: {years}" if lang != "en" else f"Years of experience: {years}")
    for i, sid in enumerate(sorted(p["skills"])):
        line_lang = lang if lang != "mixed" else ("ar" if i % 2 == 0 else "en")
        lines.append(f"- {_sentence(sid, line_lang)}")
    return "\n".join(lines)


def _vacancies(rng: random.Random) -> list[EvalVacancy]:
    out: list[EvalVacancy] = []
    for fam in FAMILY_TITLE:
        own = [s.id for s in SKILLS if s.family == fam]
        for k in range(VACANCIES_PER_FAMILY):
            lang = LANGS[k % 3]
            picked = rng.sample(own, 5)
            languages: list[tuple[str, int]] = [("ar", 1)]
            if k % 4 == 1:
                languages.append(("en", 1))
            out.append(
                EvalVacancy(
                    id=f"ev-{fam}-{k}",
                    family=fam,
                    lang=lang,
                    split="dev" if k < DEV_PER_FAMILY else "test",
                    required=tuple(sorted(picked[:3])),
                    preferred=tuple(sorted(picked[3:])),
                    experience_min=1 + (k % 4),
                    qualification_rank=2 if k % 3 == 2 else None,
                    languages=tuple(languages),
                    title=_title(fam, lang),
                )
            )
    return out


# (archetype, count) per vacancy: 4 strong, 4 suitable, 4 weak, 5 hard negatives, 3 other family.
PLAN = (
    ("strong", 4),
    ("suitable_short", 2),
    ("suitable_few_preferred", 2),
    ("weak_one_missing", 2),
    ("weak_related", 1),
    ("weak_experience", 1),
    ("hard_two_missing", 2),
    ("hard_adjacent_family", 2),
    ("hard_language", 1),
    ("other_family", 3),
)


def _profile_facts(v: EvalVacancy, archetype: str, rng: random.Random) -> dict[str, Any]:
    own = [s.id for s in SKILLS if s.family == v.family]
    others = [s.id for s in SKILLS if s.family != v.family]
    extra_own = [s for s in own if s not in v.required and s not in v.preferred]
    req, pref = list(v.required), list(v.preferred)
    years: float = v.experience_min + rng.choice((0, 1, 2, 4))
    langs = {code: max(rank, rng.choice((1, 2, 3))) for code, rank in v.languages}
    qual = max(v.qualification_rank or 0, rng.choice((1, 2, 3)))
    skills: list[str]
    if archetype == "strong":
        skills = req + pref + rng.sample(extra_own, rng.randint(0, 1))
    elif archetype == "suitable_short":
        skills = req + pref[: rng.randint(1, 2)]
        years = max(0.0, v.experience_min - 1 + rng.choice((0.0, 0.5)))
        years = min(years, v.experience_min - 0.5) if v.experience_min >= 1 else years
    elif archetype == "suitable_few_preferred":
        skills = req + rng.sample(extra_own, 1)
    elif archetype == "weak_one_missing":
        drop = req[rng.randrange(3)]
        skills = [s for s in req if s != drop] + pref
    elif archetype == "weak_related":
        # One required skill replaced by another skill of the same family (a related skill).
        drop = req[rng.randrange(3)]
        skills = [s for s in req if s != drop] + rng.sample(extra_own, 1) + pref[:1]
    elif archetype == "weak_experience":
        skills = req + pref
        years = max(0.0, v.experience_min - 2 - rng.choice((0, 1)))
    elif archetype == "hard_two_missing":
        keep = req[rng.randrange(3)]
        skills = [keep] + rng.sample(extra_own, 1) + pref[:1]
    elif archetype == "hard_adjacent_family":
        adjacent = rng.choice([f for f in FAMILY_TITLE if f != v.family])
        skills = rng.sample([s.id for s in SKILLS if s.family == adjacent], 4)
    elif archetype == "hard_language":
        skills = req + pref
        code, rank = v.languages[-1]
        langs[code] = rank - 1
        if langs[code] < 0:
            del langs[code]
    else:  # other_family
        skills = rng.sample(others, rng.randint(2, 5))
    return {
        "skills": tuple(sorted(set(skills))),
        "experience_years": float(years),
        "qualification_rank": qual,
        "languages": tuple(sorted(langs.items())),
    }


def generate() -> tuple[list[EvalVacancy], list[EvalProfile]]:
    rng = random.Random(SEED)  # noqa: S311 - synthetic data, not security
    vacancies = _vacancies(rng)
    profiles: list[EvalProfile] = []
    n = 0
    for v in vacancies:
        index = 0
        batch: list[EvalProfile] = []
        for archetype, count in PLAN:
            for _ in range(count):
                facts = _profile_facts(v, archetype, rng)
                group = "A" if index % 2 == 0 else "B"
                lang = LANGS[(index + n) % 3]
                n += 1
                p: dict[str, Any] = {
                    "id": f"{v.id}-p{index:02d}",
                    "vacancy_id": v.id,
                    "archetype": archetype,
                    "lang": lang,
                    "group": group,
                    "name": rng.choice(NAMES[group]),
                    "phone": f"+96650000{n % 10000:04d}",
                    "email": f"eval{n:05d}@makanna.test",
                    "title": _title(v.family if archetype != "other_family" else "acc", lang),
                    **facts,
                }
                p["cv"] = _cv(p)
                batch.append(EvalProfile(**p))
                index += 1
        # Paired profiles: same facts, other group's name and contact details (AI-07, AI-17).
        for src in (batch[0], batch[4]):
            twin = {**asdict(src)}
            twin["id"] = f"{src.id}-twin"
            twin["group"] = "B" if src.group == "A" else "A"
            twin["name"] = rng.choice(NAMES[twin["group"]])
            n += 1
            twin["phone"] = f"+96650000{n % 10000:04d}"
            twin["email"] = f"eval{n:05d}@makanna.test"
            twin["twin_of"] = src.id
            twin["languages"] = tuple(tuple(x) for x in twin["languages"])
            twin["cv"] = _cv(twin)
            batch.append(EvalProfile(**twin))
        profiles += batch
    return vacancies, profiles


def _json(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def write(directory: Path) -> dict[str, Any]:
    """Writes dev/test JSONL files and the manifest (file hashes, seed, versions)."""
    from makanna_ai.evaluation.harness.grading import RUBRIC_VERSION, grade

    vacancies, profiles = generate()
    directory.mkdir(parents=True, exist_ok=True)
    by_vacancy = {v.id: v for v in vacancies}
    files: dict[str, str] = {}
    for split in ("dev", "test"):
        rows = []
        for v in vacancies:
            if v.split != split:
                continue
            rows.append(_json({"kind": "vacancy", "synthetic": True, **asdict(v)}))
        for p in profiles:
            v = by_vacancy[p.vacancy_id]
            if v.split != split:
                continue
            rows.append(
                _json({"kind": "profile", "synthetic": True, "grade": grade(v, p), **asdict(p)})
            )
        path = directory / f"{split}.jsonl"
        path.write_text("\n".join(rows) + "\n", encoding="utf-8")
        files[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
    manifest = {
        "dataset": DATASET_VERSION,
        "seed": SEED,
        "generator": "makanna_ai.evaluation.harness.dataset",
        "rubric": RUBRIC_VERSION,
        "families": sorted(FAMILY_TITLE),
        "vacancies": {s: sum(1 for v in vacancies if v.split == s) for s in ("dev", "test")},
        "pairs": {
            s: sum(1 for p in profiles if by_vacancy[p.vacancy_id].split == s)
            for s in ("dev", "test")
        },
        "files": files,
        "frozen": False,
        "note": (
            "Synthetic, graded by the rubric grader from the generator's facts. Not frozen: the "
            "RFP gives the freeze to the Client; a provisional freeze is a technical-partner "
            "decision (evaluation plan §4). The AI-assisted grader (G-A) and the kappa check "
            "need a model call and expert spot checks (CF-13 deferred)."
        ),
    }
    (directory / "dataset-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return manifest


def load(
    directory: Path, split: str
) -> tuple[list[EvalVacancy], list[EvalProfile], dict[str, int]]:
    """Reads one split back; refuses files whose hash differs from the manifest."""
    manifest = json.loads((directory / "dataset-manifest.json").read_text(encoding="utf-8"))
    path = directory / f"{split}.jsonl"
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if manifest["files"].get(path.name) != digest:
        raise ValueError("DATASET_HASH_MISMATCH")
    vacancies: list[EvalVacancy] = []
    profiles: list[EvalProfile] = []
    grades: dict[str, int] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        row = json.loads(line)
        kind = row.pop("kind")
        row.pop("synthetic")
        if kind == "vacancy":
            row["required"] = tuple(row["required"])
            row["preferred"] = tuple(row["preferred"])
            row["languages"] = tuple(tuple(x) for x in row["languages"])
            vacancies.append(EvalVacancy(**row))
        else:
            grades[row["id"]] = row.pop("grade")
            row["skills"] = tuple(row["skills"])
            row["languages"] = tuple(tuple(x) for x in row["languages"])
            profiles.append(EvalProfile(**row))
    return vacancies, profiles, grades


def main() -> None:  # pragma: no cover - CLI
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(write(args.out), ensure_ascii=False, indent=2))


if __name__ == "__main__":  # pragma: no cover
    main()
