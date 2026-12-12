"""Deterministic PII detectors and masking (A02, ADR-020).

Every text bound for a model is masked first: identifiers become typed placeholders such as
``[PERSON_1]`` or ``[PHONE_1]``; the same value keeps the same placeholder within one text. The
mapping from placeholder to value stays in this process (``MaskResult``) and is never logged,
serialised or sent. The model gateway (A07) runs ``verify`` again on every payload and refuses the
call on any hit.

Scope (``rules-v1``, kept in ``rules-v2``): emails, URLs and profile links, phone numbers (Saudi and
international formats, Arabic-Indic digits), national and iqama ID patterns, IBANs, day-precision
dates and birth years, ages, addresses (street, district, PO box, postal code, national short
address), photo file references, and person names found by cue words, titles or a given-name list
with Arabic and English particles.

Disguised identifiers (rules-v3): phone numbers spelled out in Arabic or English digit words (or
mixed with digits), emails written as "name at domain dot com" (also [at], (at), آت, دوت, نقطة) and
phone numbers broken across lines are masked too. Identifiers inside images stay out of scope.

Fail closed (rules-v2): what a specific rule cannot explain is masked anyway or refused. Any
remaining run of seven or more digits becomes ``[NUMBER_n]`` (year ranges excepted); anything
after a name or contact cue («الاسم:»، «الجوال:»، "Name:", "Phone:") is masked up to the end of
the field even when it does not look like a name or a number; a remaining ``@`` between word
characters is masked as an email; values the caller knows (the person's own identifiers) are
masked wherever they appear; and a detector error or an oversized input raises
``MaskingError`` instead of returning partly masked text.

This is a protective control, not a guarantee of anonymization: it must still be validated on an
independent test set.

Known limit: names that appear with no cue, title or listed given name are not detected. ADR-020
adds a self-hosted Arabic and English NER model for those; its weights cannot be fetched in this
build environment, so it is pending. Cities, skills, job titles, employers and month-precision
employment dates are kept on purpose: matching needs them and they do not identify a person alone.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Protocol

from makanna_ai.masking.fingerprints import KnownFingerprints
from makanna_ai.masking.fingerprints import find as find_fingerprints

MASKING_VERSION = "rules-v3"
MAX_INPUT_CHARS = 200_000


class EntityType(StrEnum):
    PERSON = "PERSON"
    PHONE = "PHONE"
    EMAIL = "EMAIL"
    URL = "URL"
    NATIONAL_ID = "NATIONAL_ID"
    IBAN = "IBAN"
    DATE = "DATE"
    AGE = "AGE"
    ADDRESS = "ADDRESS"
    PHOTO = "PHOTO"
    NUMBER = "NUMBER"  # an identifier-like number that no specific rule explains (fail closed)


PLACEHOLDER = re.compile(r"\[(?:" + "|".join(t.value for t in EntityType) + r")_\d+\]")

# Arabic-Indic and Extended Arabic-Indic digits map one-to-one to ASCII, so offsets do not move.
_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")

_AR = "ء-يٱ-ۓً-ٟ"  # Arabic letters and diacritics
_AR_WORD = f"[{_AR}]+"
_SEP = r"[ \t]+"

# Common given names (Arabic script and Latin transliterations). Names that are also everyday words
# only count when followed by another name token.
_GIVEN_AR = set(
    """
    محمد أحمد احمد محمود مصطفى عبدالله عبدالرحمن عبدالعزيز عبدالكريم عبدالمجيد عبدالإله عبدالاله
    عبدالملك عبداللطيف عبدالرحيم خالد فهد فيصل سعود سلمان سلطان تركي نايف نواف بندر ماجد مشعل
    متعب عمر عمار علي حسن حسين إبراهيم ابراهيم يوسف يعقوب إسماعيل اسماعيل عثمان طلال وليد ياسر
    ياسين زياد رائد ثامر سامي سالم صالح ناصر منصور مازن هشام هاني باسل حمد حمود راشد مشاري
    عادل أنس انس أيمن ايمن بدر جابر جاسم حاتم حامد حمزة رياض زكريا شادي طارق عصام فارس قاسم
    مالك معاذ موسى نبيل نزار هيثم وائل يزيد ريان
    سارة ساره نورة نوره فاطمة عائشة مريم ريم لمى هند هيفاء هيا حصة الجوهرة العنود لطيفة منيرة
    مها نوف رهف رزان شهد غادة دانة جنى لين ليان أسماء اسماء خديجة زينب سلمى سمية شيماء عبير
    عهود غدير لولوة مشاعل منال نجلاء نسرين هالة وعد وجدان ياسمين بشرى تهاني جواهر حنان دلال
    رنا روان سحر سهى ضحى عفاف
    """.split()
)
_AMBIGUOUS_AR = {
    "أمل",
    "نور",
    "سعيد",
    "كريم",
    "جميل",
    "منى",
    "هدى",
    "وفاء",
    "رجاء",
    "صفاء",
    "سعاد",
    "حياة",
    "أمين",
    "عزيز",
    "فرح",
    "ندى",
    "سلام",
    "بدر",
    "فارس",
    "مالك",
    "رياض",
    "حمد",
    "عادل",
    "سامي",
    "هالة",
    "رنا",
    "لين",
    "وعد",
}
_GIVEN_EN = set(
    """
    Mohammed Mohammad Muhammad Mohamed Ahmed Ahmad Abdullah Abdulrahman Abdulaziz Khalid Khaled
    Fahad Fahd Faisal Saud Salman Sultan Turki Nayef Nawaf Bandar Majed Majid Meshal Omar Ammar
    Ali Hassan Hussein Hussain Ibrahim Yousef Yusuf Youssef Ismail Othman Talal Waleed Walid Yasser
    Yasir Ziyad Ziad Raed Thamer Sami Salem Saleh Nasser Mansour Mazen Hisham Hani Basel Hamad
    Rashid Rashed Adel Anas Ayman Badr Jaber Hatem Hamza Tariq Tarek Essam Fares Faris Qasim Malik
    Moath Musa Nabil Haitham Wael Yazeed Yazid Rayan Sara Sarah Noura Nora Fatima Fatimah Aisha
    Maryam Mariam Reem Lama Hind Haifa Haya Hessa Latifa Munira Maha Nouf Rahaf Razan Shahad
    Ghada Dana Jana Leen Layan Asma Khadija Zainab Salma Somaya Shaima Abeer Ohood Ghadeer Manal
    Najla Nisreen Hala Wejdan Yasmin Yasmeen Bushra Tahani Hanan Dalal Rana Rawan Sahar Duha
    John James David Michael Daniel Robert Thomas Mary Emma Olivia Sophia Anna Laura Maria Elena
    Peter Paul Mark George Alex Alexander William Elizabeth Sophie Lucas Liam Noah Grace Hannah
    """.split()
)
_STOP_AR = {
    "في",
    "من",
    "إلى",
    "الى",
    "على",
    "عن",
    "مع",
    "و",
    "أو",
    "او",
    "ثم",
    "الذي",
    "التي",
    "هو",
    "هي",
    "لدى",
    "لدي",
    "عند",
    "بعد",
    "قبل",
}
# Words starting with ال that follow a name in CVs but are not family names (cities, fields).
_NOT_FAMILY_AR = {
    "الرياض",
    "جدة",
    "الدمام",
    "الخبر",
    "المدينة",
    "المنورة",
    "مكة",
    "الطائف",
    "القصيم",
    "الأحساء",
    "الاحساء",
    "الجبيل",
    "تبوك",
    "أبها",
    "المحاسبة",
    "المبيعات",
    "الموارد",
    "البشرية",
    "الإدارة",
    "الادارة",
    "التسويق",
    "البرمجة",
    "الهندسة",
    "التدريب",
    "التعليم",
    "الصحة",
    "المالية",
    "التقنية",
    "المشاريع",
    "العملاء",
    "البيانات",
    "الشركة",
    "الوظيفة",
    "المهارات",
    "الخبرة",
    "الخبرات",
    "المؤهل",
    "اللغة",
    "العربية",
    "الإنجليزية",
    "الانجليزية",
    "الحالي",
    "الحالية",
    "السابق",
    "السابقة",
    "الأول",
    "الثاني",
    "المسؤول",
    "المسؤولة",
    "المملكة",
    "السعودية",
}
# A given name after these words is part of an institution or place name (جامعة الملك سعود).
_HONORIFIC_PLACE_AR = {
    "الملك",
    "الأمير",
    "الامير",
    "الأميرة",
    "الاميرة",
    "الإمام",
    "الامام",
    "الشيخ",
}
_PARTICLES_AR = {"بن", "بنت", "ابن", "آل", "ال", "أبو", "ابو", "أم", "ام"}
_PARTICLES_EN = {"bin", "bint", "ibn", "al", "el", "abu", "van", "von", "de", "da"}

_MONTHS = (
    "يناير|فبراير|مارس|أبريل|ابريل|إبريل|مايو|يونيو|يونيه|يوليو|يوليه|أغسطس|اغسطس|سبتمبر|أكتوبر|"
    "اكتوبر|نوفمبر|ديسمبر|محرم|صفر|ربيع الأول|ربيع الآخر|ربيع الثاني|جمادى الأولى|جمادى الآخرة|"
    "رجب|شعبان|رمضان|شوال|ذو القعدة|ذو الحجة|"
    "January|February|March|April|May|June|July|August|September|October|November|December|"
    "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec"
)


class MaskingError(Exception):
    """Masking could not be completed; no text is returned (fail closed). ``code`` is stable."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Span:
    start: int
    end: int
    type: EntityType


class Recognizer(Protocol):
    """A named-entity layer (``makanna_ai.masking.ner``) that adds spans to mask."""

    name: str

    def recognize(self, text: str) -> list[Span]: ...


def _rx(pattern: str, flags: int = 0) -> re.Pattern[str]:
    return re.compile(pattern, flags)


_EMAIL = _rx(r"[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+")
_URL = _rx(
    r"(?:https?://|www\.)[^\s<>\"'،]+"
    r"|\b(?:[\w\-]+\.)+(?:com|net|org|sa|io|me|dev|info|co|test|invalid)(?:/[^\s<>\"'،]*)?",
    re.I,
)
_IBAN = _rx(r"\bSA\d{2}(?:[ ]?[0-9A-Z]{4}){5}\b", re.I)
_NUMBERISH = _rx(r"(?<![\w+])(?:\+|00)?[ ]?\d[\d \-().]{5,22}\d(?![\w])")
_DATE_NUMERIC = _rx(
    r"(?<![\d/.\-])(?:\d{1,2}[/.\-]\d{1,2}[/.\-](?:\d{4}|\d{2})|\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2})"
    r"(?![\d/.\-])(?:[ ]?(?:هـ|م))?"
)
_DATE_TEXT = _rx(rf"\b\d{{1,2}}[ ]+(?:{_MONTHS})[ ,]+\d{{4}}(?:[ ]?(?:هـ|م))?", re.I)
_DATE_TEXT_EN = _rx(rf"\b(?:{_MONTHS})[ ]+\d{{1,2}},?[ ]+\d{{4}}\b", re.I)
_BIRTH = _rx(
    r"(?:تاريخ الميلاد|تاريخ ميلادي|مواليد|من مواليد|ولدت عام|ولد عام"
    r"|Date of birth|DOB|Born(?: in)?)"
    r"[ \t]*[:：\-]?[ \t]*(?:عام[ ]+)?(\d{4})(?:[ ]?(?:هـ|م))?",
    re.I,
)
_AGE = _rx(
    r"(?:العمر|عمري|السن|Age)[ \t]*[:：\-]?[ \t]*(\d{2})(?:[ ]+(?:سنة|عامًا|عاما|سنه|years?))?"
    r"|(\d{2})[ ]+(?:years old|عامًا من العمر|سنة من العمر)",
    re.I,
)
_PHOTO = _rx(r"[\w\-]+\.(?:jpe?g|png|heic|gif|webp|bmp|tiff?)\b", re.I)
_ADDRESS = [
    _rx(
        rf"(?<!عن )(?:حي|شارع|طريق|الحي|ميدان)[ ]+{_AR_WORD}(?:[ ]+(?:بن|بنت|ابن)[ ]+{_AR_WORD}"
        rf"|[ ]+{_AR_WORD}(?=[ ]*(?:[،,.؛\n]|$)))?"
    ),
    _rx(
        r"(?:ص\.?[ ]?ب\.?|صندوق بريد|الرمز البريدي|رقم المبنى|الرقم الإضافي)"
        r"[ \t]*[:：]?[ \t]*\d{3,6}"
    ),
    _rx(r"\bP\.?[ ]?O\.?[ ]?Box[ ]*\d{2,6}\b", re.I),
    _rx(r"\b(?:Postal code|Zip(?: code)?|Building(?: no\.?| number)?)[ ]*[:#]?[ ]*\d{3,6}\b", re.I),
    _rx(r"\b\d{1,5}[ ]+(?:[A-Z][a-z]+[ ]+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|District)\b\.?"),
    _rx(r"\b[A-Z][a-z]+[ ]+(?:District|Street)\b"),
    _rx(r"\b[A-Z]{4}\d{4}\b"),  # national short address
]
_CUE_AR = _rx(
    rf"(?:الاسم الكامل|الاسم|اسم المرجع|المرجع|اسم المتقدم|اسم المتقدمة|مقدم الطلب|مقدمة الطلب)"
    rf"[ \t]*[:：\-][ \t]*({_AR_WORD}(?:[ ]+{_AR_WORD}){{0,4}})"
)
_CUE_EN = _rx(
    r"(?:Full name|Name|Reference|Referee|Contact person|Candidate|Applicant)[ \t]*[:：\-][ \t]*"
    r"([A-Z][\w'\-]+(?:[ ]+(?:[A-Z][\w'\-]+|bin|bint|ibn|al|Al|el|abu)){0,4})"
)
_TITLE_AR = _rx(
    rf"(?<![{_AR}])(?:الأستاذة|الأستاذ|الاستاذة|الاستاذ|الدكتورة|الدكتور|المهندسة|المهندس|السيدة|السيد|د\.|م\.|أ\.)(?![{_AR}])"
    rf"[ ]*({_AR_WORD}(?:[ ]+{_AR_WORD}){{0,3}})"
)
_TITLE_EN = _rx(r"\b(?:Mr|Mrs|Ms|Miss|Dr|Eng|Prof)\.?[ ]+([A-Z][\w'\-]+(?:[ ]+[A-Z][\w'\-]+){0,3})")
_TOKEN = _rx(rf"{_AR_WORD}|[A-Za-z][\w'\-]*")
# Fail-closed rules: whatever follows a name or contact cue is masked to the end of the field.
_FIELD_END = r"[^\n،,;؛|]"
_NAME_FIELD = _rx(
    r"(?:الاسم الكامل|الاسم|اسم المرجع|المرجع|اسم المتقدم|اسم المتقدمة|مقدم الطلب|مقدمة الطلب"
    r"|Full name|Name|Reference|Referee|Contact person|Candidate|Applicant)"
    rf"[ \t]*[:：][ \t]*({_FIELD_END}{{1,80}})",
    re.I,
)
_CONTACT_FIELD = _rx(
    r"(?:رقم الجوال|الجوال|جوال|رقم الهاتف|الهاتف|هاتف|رقم التواصل|واتساب|واتس"
    r"|Mobile|Phone|Tel|Telephone|Cell|WhatsApp|Contact number)"
    r"[ \t]*[:：]?[ \t]*(\+?\d[\d \-().]{4,24}\d)",
    re.I,
)
_LOOSE_EMAIL = _rx(r"\S+@\S+")
# A number glued to a reference prefix (V-2026-0042) is a record reference, not a person's number.
_LONG_NUMBER = _rx(r"(?<![\w])(?<![A-Za-z][\-/])\+?\d[\d \-().]{5,30}\d(?![\w])")
_YEAR_RANGE = _rx(r"^(?:19|20)\d{2}[ ]*[-–][ ]*(?:19|20)\d{2}$")
# rules-v3: disguised identifiers (privacy gap 4).
_DIGIT_WORDS = (
    "zero|oh|one|two|three|four|five|six|seven|eight|nine"
    "|صفر|واحد|اثنان|اثنين|إثنين|ثلاثة|ثلاثه|ثلاث|أربعة|اربعة|أربعه|اربعه|أربع|اربع|خمسة|خمسه|خمس"
    "|ستة|سته|ست|سبعة|سبعه|سبع|ثمانية|ثمانيه|ثمان|تسعة|تسعه|تسع"
)
_DIGIT_TOKEN = rf"(?:و?(?:{_DIGIT_WORDS})(?![\w\u0600-\u06ff])|\d)"
_SPELLED_NUMBER = _rx(
    rf"(?<![\w\u0600-\u06ff]){_DIGIT_TOKEN}(?:[ \t\-,،.]+{_DIGIT_TOKEN}){{6,}}",
    re.I,
)
_AT = r"(?:\s*[\[({]\s*(?:at|آت)\s*[\])}]\s*|\s+(?:at|آت)\s+)"
_DOT = r"(?:\s*[\[({]\s*(?:dot|دوت|نقطة)\s*[\])}]\s*|\s+(?:dot|دوت|نقطة)\s+|\.)"
_DISGUISED_EMAIL = _rx(
    rf"(?<![\w.])[A-Za-z0-9][\w.+\-]*{_AT}[A-Za-z0-9][\w\-]*(?:{_DOT}[A-Za-z0-9][\w\-]*)*"
    rf"{_DOT}(?:com|net|org|edu|gov|sa|io|me|co|info|test|invalid)\b",
    re.I,
)
_SPLIT_NUMBER = _rx(r"(?<![\w])(?:\+|00)?\d[\d \-().]*(?:\n[ \t]*[\d \-().]*\d){1,2}(?![\w])")


def _classify_number(raw: str) -> EntityType | None:
    digits = re.sub(r"\D", "", raw)
    international = raw.lstrip().startswith(("+", "00"))
    if international:
        return EntityType.PHONE if 8 <= len(digits) <= 15 else None
    if digits.startswith("966") and len(digits) == 12:
        return EntityType.PHONE
    if digits.startswith("0") and len(digits) in (9, 10):
        return EntityType.PHONE
    if digits.startswith("5") and len(digits) == 9:
        return EntityType.PHONE
    if len(digits) == 10 and digits[0] in "129" and re.fullmatch(r"\d{10}", raw.strip()):
        return EntityType.NATIONAL_ID
    if len(digits) == 10 and digits[0] in "12" and re.fullmatch(r"\d[\d \-]+\d", raw.strip()):
        return EntityType.NATIONAL_ID
    return None


_AR_LETTER = re.compile(r"[\u0600-\u06ff]")


def _name_tail(text: str, pos: int, latin: bool) -> int:
    """Extends a name from ``pos`` over following name tokens; returns the new end."""
    end = pos
    count = 0
    expect_after_particle = False
    while count < 4:
        m = re.match(r"[ ]+", text[end:])
        if not m:
            break
        t = _TOKEN.match(text, end + m.end())
        if not t:
            break
        word = t.group(0)
        if latin:
            ok = word.lower() in _PARTICLES_EN or (word[0].isupper() and word.isalpha())
            if word.lower() in _PARTICLES_EN:
                expect_after_particle = True
            elif ok:
                expect_after_particle = False
        else:
            bare = word.lstrip("و") if word.startswith("وال") else word
            if bare != word:
                break  # «و» joins the next item of a list, not a name
            if word in _STOP_AR or word in _NOT_FAMILY_AR:
                break
            if word in _PARTICLES_AR:
                expect_after_particle = True
                ok = True
            else:
                ok = (
                    expect_after_particle
                    or word in _GIVEN_AR
                    or word in _AMBIGUOUS_AR
                    or (word.startswith("ال") and len(word) > 3)
                    or word.startswith("عبد")
                )
                expect_after_particle = False
        if not ok:
            break
        end = t.end()
        count += 1
    if expect_after_particle:  # do not end on a dangling particle
        last = text.rfind(" ", pos, end)
        end = last if last > pos else end
    return end


def _names(text: str) -> Iterable[Span]:
    for rx in (_CUE_AR, _CUE_EN, _TITLE_AR, _TITLE_EN):
        for m in rx.finditer(text):
            start, end = m.span(1)
            latin = rx in (_CUE_EN, _TITLE_EN)
            first = _TOKEN.match(text, start)
            if first is None:
                continue
            tail = _name_tail(text, first.end(), latin) if latin else first.end()
            if not latin:
                # Arabic cue: take tokens until a stop word, a field word or punctuation.
                tail = _name_tail(text, first.end(), False)
                if tail == first.end():
                    nxt = re.match(rf"[ ]+({_AR_WORD})", text[first.end() : end])
                    if nxt and nxt.group(1) not in _STOP_AR | _NOT_FAMILY_AR:
                        tail = first.end() + nxt.end()
            yield Span(start, max(tail, first.end()), EntityType.PERSON)
    for t in _TOKEN.finditer(text):
        word = t.group(0)
        before = re.search(r"(\S+)\s+$", text[max(0, t.start() - 24) : t.start()])
        if before and before.group(1) in _HONORIFIC_PLACE_AR:
            continue
        compound = re.match(rf"عبد[ ]?ال{_AR_WORD}", text[t.start() :])
        if word in _GIVEN_AR or compound:
            first_end = t.start() + compound.end() if compound else t.end()
            end = _name_tail(text, first_end, False)
            yield Span(t.start(), end, EntityType.PERSON)
        elif len(word) > 3 and word[0] in "وبل" and word[1:] in _GIVEN_AR:
            # «وهيفاء»، «لسارة»: a conjunction or preposition joined to a given name
            end = _name_tail(text, t.end(), False)
            yield Span(t.start() + 1, end, EntityType.PERSON)
        elif word in _AMBIGUOUS_AR:
            end = _name_tail(text, t.end(), False)
            if end > t.end():
                yield Span(t.start(), end, EntityType.PERSON)
        elif word in _GIVEN_EN:
            end = _name_tail(text, t.end(), True)
            yield Span(t.start(), end, EntityType.PERSON)


def _fail_closed(norm: str) -> Iterable[Span]:
    for m in _NAME_FIELD.finditer(norm):
        start, end = m.span(1)
        value = norm[start:end].rstrip(" .")
        if value and not PLACEHOLDER.fullmatch(value.strip()):
            yield Span(start, start + len(value), EntityType.PERSON)
    for m in _CONTACT_FIELD.finditer(norm):
        yield Span(*m.span(1), EntityType.PHONE)
    for m in _LOOSE_EMAIL.finditer(norm):
        at = m.group(0).index("@")
        if 0 < at < len(m.group(0)) - 1:
            yield Span(*m.span(), EntityType.EMAIL)
    for m in _LONG_NUMBER.finditer(norm):
        raw = m.group(0).strip()
        if sum(c.isdigit() for c in raw) >= 7 and not _YEAR_RANGE.match(raw):
            yield Span(m.start(), m.end(), EntityType.NUMBER)


def _known(norm: str, known: Iterable[tuple[EntityType, str]]) -> Iterable[Span]:
    """Exact occurrences of identifiers the caller knows, ignoring case and digit separators."""
    for kind, value in known:
        v = value.strip().translate(_DIGITS)
        if len(v) < 3:
            continue
        digits = re.sub(r"\D", "", v)
        if len(digits) >= 7 and len(digits) >= len(v) * 0.6:
            pattern = r"[ \-().]*".join(re.escape(d) for d in digits.lstrip("0"))
            rx = re.compile(r"(?<!\d)(?:\+?966|00966|0)?[ \-]*" + pattern + r"(?!\d)")
        else:
            rx = re.compile(r"\s+".join(re.escape(w) for w in v.split()), re.I)
        for m in rx.finditer(norm):
            yield Span(*m.span(), kind)


def detect(
    text: str,
    known: Iterable[tuple[EntityType, str]] = (),
    fingerprints: KnownFingerprints | None = None,
    recognizer: Recognizer | None = None,
) -> list[Span]:
    """All identifier spans in ``text``, without overlaps (earliest, then longest, wins).

    ``known`` holds identifiers in clear; ``fingerprints`` holds keyed fingerprints of them (CV
    processing, where the service never receives the values)."""
    norm = text.translate(_DIGITS)
    found: list[Span] = list(_known(norm, known))
    found += [Span(a, b, EntityType(k)) for a, b, k in find_fingerprints(norm, fingerprints)]
    found += [Span(*m.span(), EntityType.EMAIL) for m in _EMAIL.finditer(norm)]
    found += [Span(*m.span(), EntityType.URL) for m in _URL.finditer(norm)]
    found += [Span(*m.span(), EntityType.IBAN) for m in _IBAN.finditer(norm)]
    found += [Span(*m.span(), EntityType.PHOTO) for m in _PHOTO.finditer(norm)]
    for rx in (_DATE_NUMERIC, _DATE_TEXT, _DATE_TEXT_EN):
        found += [Span(*m.span(), EntityType.DATE) for m in rx.finditer(norm)]
    found += [Span(*m.span(1), EntityType.DATE) for m in _BIRTH.finditer(norm)]
    for m in _AGE.finditer(norm):
        group = 1 if m.group(1) else 2
        found.append(Span(*m.span(group), EntityType.AGE))
    for m in _NUMBERISH.finditer(norm):
        kind = _classify_number(m.group(0))
        if kind:
            lead = len(m.group(0)) - len(m.group(0).lstrip())
            found.append(Span(m.start() + lead, m.end(), kind))
    for rx in _ADDRESS:
        found += [Span(*m.span(), EntityType.ADDRESS) for m in rx.finditer(norm)]
    found += [Span(*m.span(), EntityType.PHONE) for m in _SPELLED_NUMBER.finditer(norm)]
    found += [Span(*m.span(), EntityType.EMAIL) for m in _DISGUISED_EMAIL.finditer(norm)]
    for m in _SPLIT_NUMBER.finditer(norm):
        joined = re.sub(r"\s", "", m.group(0))
        if "\n" in m.group(0) and _classify_number(joined) is EntityType.PHONE:
            found.append(Span(*m.span(), EntityType.PHONE))
    found += list(_names(norm))
    if recognizer is not None:
        # NER only adds spans; it cannot remove one found by the rules. A failure propagates and the
        # caller fails closed.
        held = [m.span() for m in PLACEHOLDER.finditer(norm)]
        for span in recognizer.recognize(norm):
            if any(a < span.end and span.start < b for a, b in held):
                continue  # a model reads «[PERSON_1]» as a name: placeholders are already masked
            if span.type == EntityType.PERSON and _AR_LETTER.search(norm[span.start : span.end]):
                # A model may tag the given name alone: family-name tokens that follow join it,
                # by the same rule as a listed given name («رتاج الحربي»).
                span = Span(span.start, max(span.end, _name_tail(norm, span.end, False)), span.type)
            found.append(span)
    kept = _resolve(norm, found)
    # Fail-closed spans only fill what the specific rules left: each is cut around kept spans and
    # the remaining pieces that carry letters or digits are masked too.
    extra: list[Span] = []
    taken = sorted(
        kept + [Span(*m.span(), EntityType.PERSON) for m in PLACEHOLDER.finditer(norm)],
        key=lambda s: s.start,
    )
    for f in _fail_closed(norm):
        cursor = f.start
        for k in taken:
            if k.end <= cursor or k.start >= f.end:
                continue
            extra += _piece(norm, cursor, k.start, f.type)
            cursor = max(cursor, k.end)
        extra += _piece(norm, cursor, f.end, f.type)
    return _resolve(norm, kept + extra)


_TITLES = {
    t.casefold()
    for t in "Mr Mrs Ms Miss Dr Eng Prof م د أ الأستاذ الأستاذة الدكتور الدكتورة المهندس المهندسة"
    " السيد السيدة".split()
}


def _piece(norm: str, start: int, end: int, kind: EntityType) -> list[Span]:
    while start < end and not norm[start].isalnum():
        start += 1
    while end > start and not norm[end - 1].isalnum():
        end -= 1
    if end <= start or PLACEHOLDER.fullmatch(norm[start:end]):
        return []
    if norm[start:end].casefold() in _TITLES:
        return []
    if kind is EntityType.NUMBER and sum(c.isdigit() for c in norm[start:end]) < 7:
        return []
    if kind is EntityType.PHONE and sum(c.isdigit() for c in norm[start:end]) < 5:
        return []
    return [Span(start, end, kind)]


def _resolve(norm: str, found: list[Span]) -> list[Span]:
    found = [
        s for s in found if s.end > s.start and not PLACEHOLDER.fullmatch(norm[s.start : s.end])
    ]
    found.sort(key=lambda s: (s.start, -(s.end - s.start)))
    kept: list[Span] = []
    for s in found:
        if kept and s.start < kept[-1].end:
            continue
        kept.append(s)
    return kept


@dataclass
class MaskResult:
    """Masked text and counts. The value mapping stays in this object and is never serialised."""

    text: str
    counts: dict[str, int]
    version: str = MASKING_VERSION
    _values: dict[str, str] = field(default_factory=dict, repr=False)
    # (masked start, masked end, source start, source end) of each placeholder, in order. Positions
    # only, so later stages can point back into the unmasked text without seeing any value.
    replaced: list[tuple[int, int, int, int]] = field(default_factory=list, repr=False)
    ner: str = "none"  # the NER layer that ran with the rules ("none" while weights are absent)

    def report(self) -> dict[str, object]:
        """What may be stored or logged: version and counts per type, never values."""
        return {"version": self.version, "ner": self.ner, "counts": dict(self.counts)}

    def to_source(self, start: int, end: int) -> tuple[int, int] | None:
        """Maps a span of the masked text to the text that was masked.

        Returns ``None`` when the span touches a placeholder: evidence never points at identifiers.
        """
        if not 0 <= start < end <= len(self.text):
            raise ValueError("span outside the masked text")
        shift = 0
        for m_start, m_end, _s_start, s_end in self.replaced:
            if m_start >= end:
                break
            if m_end > start:
                return None
            shift = s_end - m_end
        return start + shift, end + shift


def mask(
    text: str,
    known: Iterable[tuple[EntityType, str]] = (),
    fingerprints: KnownFingerprints | None = None,
    recognizer: Recognizer | None = None,
) -> MaskResult:
    """Masks ``text``; ``known`` lists identifiers the caller holds for this person (always masked).

    Raises ``MaskingError`` rather than return text that may be partly masked.
    """
    if len(text) > MAX_INPUT_CHARS:
        raise MaskingError("INPUT_TOO_LARGE")
    try:
        spans = detect(text, known, fingerprints, recognizer)
    except Exception:  # noqa: BLE001 - fail closed on any detector failure, never return text
        raise MaskingError("DETECTOR_FAILED") from None
    numbering: dict[EntityType, int] = {}
    by_value: dict[tuple[EntityType, str], str] = {}
    values: dict[str, str] = {}
    replaced: list[tuple[int, int, int, int]] = []
    out: list[str] = []
    written = 0
    cursor = 0
    for s in spans:
        value = text[s.start : s.end]
        key = (s.type, value.strip().casefold())
        placeholder = by_value.get(key)
        if placeholder is None:
            numbering[s.type] = numbering.get(s.type, 0) + 1
            placeholder = f"[{s.type.value}_{numbering[s.type]}]"
            by_value[key] = placeholder
            values[placeholder] = value
        out.append(text[cursor : s.start])
        written += s.start - cursor
        replaced.append((written, written + len(placeholder), s.start, s.end))
        out.append(placeholder)
        written += len(placeholder)
        cursor = s.end
    out.append(text[cursor:])
    counts = {t.value: n for t, n in numbering.items()}
    ner = recognizer.name if recognizer is not None else "none"
    return MaskResult(text="".join(out), counts=counts, _values=values, replaced=replaced, ner=ner)


def verify(
    text: str,
    known: Iterable[tuple[EntityType, str]] = (),
    fingerprints: KnownFingerprints | None = None,
    recognizer: Recognizer | None = None,
) -> list[EntityType]:
    """Types of identifiers still present (empty when the text is safe to send to a model).

    Raises ``MaskingError`` when it cannot decide, so a caller that only checks for an empty list
    still fails closed.
    """
    if len(text) > MAX_INPUT_CHARS:
        raise MaskingError("INPUT_TOO_LARGE")
    try:
        return sorted({s.type for s in detect(text, known, fingerprints, recognizer)})
    except Exception:  # noqa: BLE001 - fail closed
        raise MaskingError("DETECTOR_FAILED") from None
