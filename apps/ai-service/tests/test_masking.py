"""T-05-03: PII masking on the synthetic test set (gate: 100 %) and unit behaviour."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from makanna_ai.masking import MASKING_VERSION, EntityType, mask, verify

SET = json.loads(
    (Path(__file__).resolve().parents[1] / "fixtures" / "masking" / "test-set-v2.json").read_text(
        encoding="utf-8"
    )
)
CASES = SET["cases"]


def test_the_test_set_is_synthetic_and_covers_every_type_and_language() -> None:
    assert SET["synthetic"] is True
    types = {p["type"] for c in CASES for p in c["pii"]}
    assert types == {t.value for t in EntityType}
    assert {c["lang"] for c in CASES} == {"ar", "en", "mix"}
    assert len(CASES) >= 40


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_every_identifier_is_masked_and_useful_text_kept(case: dict[str, object]) -> None:
    result = mask(str(case["text"]))
    pii = case["pii"]
    assert isinstance(pii, list)
    for p in pii:
        assert p["value"] not in result.text, f"{p['type']} leaked"
        assert f"[{p['type']}_" in result.text
    keep = case["keep"]
    assert isinstance(keep, list)
    for k in keep:
        assert k in result.text, f"over-masked: {k}"
    assert verify(result.text) == []


def test_set_pass_rate_is_100_percent() -> None:
    failed = []
    for c in CASES:
        r = mask(c["text"])
        if verify(r.text) or any(p["value"] in r.text for p in c["pii"]):
            failed.append(c["id"])
    assert failed == []


def test_placeholders_are_typed_numbered_and_stable_per_value() -> None:
    r = mask("الاسم: سارة المثال، اتصل 0500001234 أو 0500001234 أو 0500004321")
    assert r.text == "الاسم: [PERSON_1]، اتصل [PHONE_1] أو [PHONE_1] أو [PHONE_2]"
    assert r.counts == {"PERSON": 1, "PHONE": 2}


def test_the_report_and_repr_never_carry_values() -> None:
    r = mask("Email sara@makanna.test, phone +966 50 000 1122")
    expected = {"version": MASKING_VERSION, "ner": "none", "counts": {"EMAIL": 1, "PHONE": 1}}
    assert r.report() == expected
    assert "makanna.test" not in repr(r)
    assert "1122" not in repr(r)


def test_masking_is_idempotent_and_placeholders_are_not_reported() -> None:
    once = mask("Name: Sarah Example, 0500001234").text
    assert mask(once).text == once
    assert verify(once) == []


def test_arabic_indic_digits_keep_offsets() -> None:
    r = mask("رقمي ٠٥٠٠٠٠٩٨٧٦ شكرًا")
    assert r.text == "رقمي [PHONE_1] شكرًا"


@pytest.mark.parametrize(
    "text",
    [
        "أعمل محاسبًا في شركة المثال للتجارة منذ 2019، وأتولى إعداد القوائم المالية.",
        "حصلت على بكالوريوس نظم المعلومات من جامعة الملك سعود عام 2016.",
        "مسؤول عن فريق من 12 موظفًا في قسم خدمة العملاء، وحققنا رضا 95% خلال الربع الأول.",
        "Managed a budget of 2,500,000 SAR and a team of 15 across 3 regions in 2021-2022.",
        "Proficient in Microsoft Excel, Power BI and Tableau since Jan 2017.",
    ],
)
def test_ordinary_cv_text_is_left_alone(text: str) -> None:
    assert mask(text).text == text


def test_verify_reports_types_only() -> None:
    assert verify("call 0500001234 or mail a@makanna.test") == [EntityType.EMAIL, EntityType.PHONE]


# rules-v3: disguised identifiers (privacy gap 4). Synthetic values only.
@pytest.mark.parametrize(
    ("text", "kind"),
    [
        ("Call me: zero five zero zero zero zero one two three four", EntityType.PHONE),
        ("الجوال: صفر خمسة صفر صفر صفر صفر واحد اثنان ثلاثة أربعة", EntityType.PHONE),
        ("رقمي: خمسة وصفر وصفر وصفر وصفر وواحد واثنان وثلاثة", EntityType.PHONE),
        ("phone 05 zero zero 0 0 one 2 3 4", EntityType.PHONE),
        ("Phone: 05000\n01234 call anytime", EntityType.PHONE),
        ("Email: sara.example [at] makanna [dot] test", EntityType.EMAIL),
        ("write to sara at makanna dot test please", EntityType.EMAIL),
        ("البريد: sara آت makanna دوت test", EntityType.EMAIL),
        ("contact sara(at)makanna(dot)test", EntityType.EMAIL),
    ],
)
def test_disguised_identifiers_are_masked(text: str, kind: EntityType) -> None:
    out = mask(text)
    assert MASKING_VERSION == "rules-v3"
    assert f"[{kind.value}_1]" in out.text
    assert not any(w in out.text for w in ("zero", "صفر", "خمسة", "sara", "01234"))


@pytest.mark.parametrize(
    "text",
    [
        "I worked at Aramco for three years and one month",
        "Python at work, two or three projects",
        "خبرة خمس سنوات في المحاسبة وثلاث دورات",
        "2015 - 2020 at Example Co",
        "one two three four five six",
        "Skills: Excel, SAP\nYears: 5\n2019",
        "Team of seven, eight releases, one product at scale",
    ],
)
def test_ordinary_words_and_numbers_are_not_taken_for_disguised_identifiers(text: str) -> None:
    assert mask(text).text == text
