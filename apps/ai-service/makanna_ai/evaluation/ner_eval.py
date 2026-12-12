"""Masking evaluation for names with no cue (privacy gap 1). Synthetic text only.

Each case puts a synthetic person name into a sentence with no cue word, title or listed given
name: the rules alone are expected to miss most of them. The same sentences carry skill terms from
the lexicon, which must survive masking (a masked skill can no longer be extracted). Negative
cases hold skills, employers and job titles but no person, to count masks that should not happen.

Measures, for rules only and for rules plus a recognizer:
- name recall: names whose every letter is inside a placeholder; partial: some letters masked;
- skill preservation: skill terms left untouched;
- false person masks: PERSON placeholders in sentences that name nobody.
Location masks are counted separately: by design a place becomes an address placeholder.

This is a synthetic, self-built set (not an independent evaluation, CF-13): it shows how the layer
behaves, not how it performs on real CVs.
"""

from __future__ import annotations

import json
import random
import sys
from dataclasses import dataclass
from typing import Any

from makanna_ai.extraction.lexicon import load_lexicon
from makanna_ai.masking import EntityType, mask
from makanna_ai.masking import detectors as rules
from makanna_ai.masking.ner import EntityRecognizer

SEED = 20261212

# Given names outside the rules' lists, so only a model can find them, plus family names.
GIVEN_AR = (
    "غدير جود رهف أريج تميم مهند عزام صهيب رغد لجين قصي دانة شهد أسيل سديم مشاعل وجدان "
    "رتاج بشاير جنى ملاذ نوف أفنان غيث ليان تالا".split()
)
FAMILY_AR = (
    "القحطاني الدوسري المطيري الشمري الحربي الغامدي الزهراني العمري السبيعي البقمي "
    "العنزي الرشيدي الجهني المالكي".split()
)
GIVEN_EN = (
    "Ghadeer Jood Rahaf Areej Tamim Muhannad Azzam Suhaib Raghad Lujain Qusai Dana Shahad "
    "Aseel Priya Daniel Maria Joseph Anjali Rizwan Grace Kevin Leila Noor".split()
)
FAMILY_EN = (
    "Al-Qahtani Al-Dossary Alharbi Alghamdi Alzahrani Nair Brooks Santos Fernandes Khan "
    "Thomas Mathew Haddad Rahman".split()
)

TEMPLATES = {
    "ar": [
        "عملت تحت إشراف {n} في قسم المالية، واستخدمت {s} يوميًا.",
        "قدّم {n} تدريبًا على {s} لفريق المبيعات.",
        "شاركت مع {n} في تنفيذ مشروع يعتمد على {s}.",
        "أوصى بي {n} بعد انتهاء فترة التدريب في {s}.",
        "{n}\nمطور برمجيات، خبرة في {s}.",
        "نسّقت مع {n} جداول العمل وأعددت تقارير {s}.",
    ],
    "en": [
        "Worked under the supervision of {n} in the finance department, using {s} daily.",
        "{n} delivered {s} training to the sales team.",
        "Collaborated with {n} on a project built on {s}.",
        "Recommended by {n} after the internship in {s}.",
        "{n}\nSoftware developer with experience in {s}.",
        "Coordinated schedules with {n} and prepared {s} reports.",
    ],
}
NEGATIVE = {
    "ar": [
        "المهارات: {s}، {t}.",
        "عملت في شركة الأفق للتقنية على مشاريع {s}.",
        "محاسب أول في مؤسسة النخبة التجارية، أستخدم {s} و{t}.",
        "حصلت على شهادة في {s} من معهد الإدارة العامة.",
        "أعمل في الرياض منذ 2019 في مجال {s}.",
    ],
    "en": [
        "Skills: {s}, {t}.",
        "Worked at Horizon Tech Co. on {s} projects.",
        "Senior accountant at Elite Trading Est., using {s} and {t}.",
        "Earned a certificate in {s} from the Institute of Public Administration.",
        "Based in Riyadh since 2019, working in {s}.",
    ],
}


@dataclass(frozen=True)
class NerCase:
    id: str
    lang: str
    text: str
    name: tuple[int, int] | None  # position of the person's name, if any
    skills: tuple[tuple[int, int], ...]  # positions of skill terms


def _fill(template: str, values: dict[str, str]) -> tuple[str, dict[str, tuple[int, int]]]:
    out = ""
    where: dict[str, tuple[int, int]] = {}
    i = 0
    while i < len(template):
        if template[i] == "{" and template[i + 2] == "}":
            key = template[i + 1]
            where[key] = (len(out), len(out) + len(values[key]))
            out += values[key]
            i += 3
        else:
            out += template[i]
            i += 1
    return out, where


def cases(per_lang: int = 60, negatives: int = 20) -> list[NerCase]:
    rng = random.Random(SEED)  # noqa: S311 - synthetic data, not security
    listed_ar, listed_en = rules._GIVEN_AR, rules._GIVEN_EN
    given = {
        "ar": [g for g in GIVEN_AR if g not in listed_ar],
        "en": [g for g in GIVEN_EN if g not in listed_en],
    }
    family = {"ar": FAMILY_AR, "en": FAMILY_EN}
    skills: dict[str, list[str]] = {"ar": [], "en": []}
    for t in load_lexicon().terms:
        if t.kind == "label" and t.lang in skills:
            skills[t.lang].append(t.text)
    out: list[NerCase] = []
    for lang in ("ar", "en"):
        for k in range(per_lang):
            name = f"{rng.choice(given[lang])} {rng.choice(family[lang])}"
            template = TEMPLATES[lang][k % len(TEMPLATES[lang])]
            text, where = _fill(template, {"n": name, "s": rng.choice(skills[lang])})
            out.append(NerCase(f"{lang}-name-{k:02d}", lang, text, where["n"], (where["s"],)))
        for k in range(negatives):
            template = NEGATIVE[lang][k % len(NEGATIVE[lang])]
            first, second = rng.sample(skills[lang], 2)
            text, where = _fill(template, {"s": first, "t": second})
            spans = tuple(where[x] for x in ("s", "t") if x in where)
            out.append(NerCase(f"{lang}-none-{k:02d}", lang, text, None, spans))
    return out


def _covered(text: str, span: tuple[int, int], masked: list[tuple[int, int]]) -> float:
    """Share of the span's non-space characters that fall inside a placeholder."""
    chars = [i for i in range(*span) if not text[i].isspace()]
    hit = sum(1 for i in chars if any(s <= i < e for s, e in masked))
    return hit / len(chars) if chars else 0.0


def evaluate(
    recognizer: EntityRecognizer | None, items: list[NerCase] | None = None
) -> dict[str, Any]:
    items = items if items is not None else cases()
    by_lang: dict[str, dict[str, float]] = {}
    for lang in ("ar", "en"):
        group = [c for c in items if c.lang == lang]
        named = [c for c in group if c.name is not None]
        nobody = [c for c in group if c.name is None]
        full = partial = skills_total = skills_kept = false_person = located = 0
        for c in group:
            result = mask(c.text, recognizer=recognizer)
            masked = [(s, e) for _m0, _m1, s, e in result.replaced]
            kinds = result.counts
            if c.name is not None:
                share = _covered(c.text, c.name, masked)
                full += share == 1.0
                partial += 0 < share < 1.0
            else:
                false_person += kinds.get(EntityType.PERSON.value, 0) > 0
                located += kinds.get(EntityType.ADDRESS.value, 0) > 0
            for sp in c.skills:
                skills_total += 1
                skills_kept += _covered(c.text, sp, masked) == 0.0
        by_lang[lang] = {
            "named_cases": len(named),
            "name_recall": round(full / len(named), 3) if named else 0.0,
            "name_partial": round(partial / len(named), 3) if named else 0.0,
            "skill_preservation": round(skills_kept / skills_total, 3) if skills_total else 0.0,
            "negative_cases": len(nobody),
            "false_person_rate": round(false_person / len(nobody), 3) if nobody else 0.0,
            "negatives_with_location_masked": located,
        }
    return {
        "set": "ner-masking-synthetic-v1",
        "seed": SEED,
        "recognizer": recognizer.name if recognizer is not None else "none (rules only)",
        "by_lang": by_lang,
    }


def main() -> None:  # pragma: no cover - CLI
    from makanna_ai.masking.ner import build_recognizer

    dirs = sys.argv[1:]
    out = {"rules_only": evaluate(None)}
    if dirs:
        out["rules_plus_ner"] = evaluate(build_recognizer("onnx", dirs))
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":  # pragma: no cover
    main()
