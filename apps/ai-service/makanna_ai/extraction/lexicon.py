"""Versioned extraction lexicons (A03): the terms that link CV text to taxonomy skills.

A lexicon belongs to one taxonomy version. For each skill it lists the taxonomy labels, other names
(aliases), case-sensitive Latin abbreviations (acronyms) and indicator terms: activities or tools
that suggest a skill without naming it. Labels, aliases and acronyms give explicit evidence;
indicators give inferred evidence only. A term listed under more than one skill is ambiguous and is
reported as such, never resolved silently.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from importlib import resources
from typing import Literal

from makanna_ai.ingestion.normalize import fold, normalize

Kind = Literal["label", "alias", "acronym", "indicator"]
KINDS: tuple[Kind, ...] = ("label", "alias", "acronym", "indicator")
MAX_TERM_WORDS = 8


class LexiconError(ValueError):
    """The lexicon file is malformed; extraction refuses to start rather than guess."""


def lower_same_length(text: str) -> str:
    """Lower case, one character for one, so offsets stay valid."""
    return "".join(low if len(low := c.lower()) == 1 else c for c in text)


def match_form(text: str) -> str:
    """Matching form of normalized text: Arabic letter variants folded, lower case, same length."""
    return lower_same_length(fold(text))


def term_form(term: str) -> str:
    """Matching form of a lexicon term (the term is normalized first, like CV text)."""
    return match_form(" ".join(normalize(term)[0].split()))


@dataclass(frozen=True)
class Term:
    skill: str
    kind: Kind
    text: str  # as written in the lexicon (no personal data: lexicon text only)
    form: str  # matching form (or the exact text for acronyms, which match case-sensitively)
    lang: str


@dataclass(frozen=True)
class Occupation:
    """An occupation the vacancy extractor can suggest (T-05-06): its names and its core skills."""

    code: str
    family: str
    skills: tuple[str, ...]  # core skills of the occupation, as the lexicon lists them
    terms: tuple[Term, ...]  # label and alias terms; ``Term.skill`` holds the occupation code


@dataclass(frozen=True)
class Lexicon:
    version: str
    taxonomy_version: str
    sample: bool
    skills: tuple[str, ...]
    terms: tuple[Term, ...]
    occupations: tuple[Occupation, ...] = ()

    def ambiguous(self) -> dict[str, tuple[str, ...]]:
        """Matching forms listed under more than one skill, with those skills."""
        owners: dict[str, set[str]] = {}
        for t in self.terms:
            owners.setdefault(t.form, set()).add(t.skill)
        return {f: tuple(sorted(s)) for f, s in owners.items() if len(s) > 1}


def parse_lexicon(data: object) -> Lexicon:
    if not isinstance(data, dict):
        raise LexiconError("lexicon must be an object")
    version, taxonomy = data.get("version"), data.get("taxonomyVersion")
    skills = data.get("skills")
    if not isinstance(version, str) or not version or len(version) > 60:
        raise LexiconError("version")
    if not isinstance(taxonomy, str) or not taxonomy or len(taxonomy) > 60:
        raise LexiconError("taxonomyVersion")
    if not isinstance(skills, dict) or not skills:
        raise LexiconError("skills")
    terms: list[Term] = []
    for code, entry in skills.items():
        if not isinstance(code, str) or not code or len(code) > 60 or not isinstance(entry, dict):
            raise LexiconError(f"skill {code!r}")
        unknown = set(entry) - {"labels", "aliases", "acronyms", "indicators"}
        if unknown:
            raise LexiconError(f"skill {code}: unknown keys {sorted(unknown)}")
        for kind_key, kind in (
            ("labels", "label"),
            ("aliases", "alias"),
            ("indicators", "indicator"),
        ):
            by_lang = entry.get(kind_key, {})
            if not isinstance(by_lang, dict):
                raise LexiconError(f"skill {code}: {kind_key}")
            for lang, items in by_lang.items():
                if lang not in ("ar", "en") or not isinstance(items, list):
                    raise LexiconError(f"skill {code}: {kind_key}.{lang}")
                for item in items:
                    terms.append(_term(code, kind, item, lang))  # type: ignore[arg-type]
        acronyms = entry.get("acronyms", [])
        if not isinstance(acronyms, list):
            raise LexiconError(f"skill {code}: acronyms")
        for a in acronyms:
            if not isinstance(a, str) or not a.isascii() or not 2 <= len(a) <= 10 or " " in a:
                raise LexiconError(f"skill {code}: acronym {a!r}")
            terms.append(Term(code, "acronym", a, a, "en"))
        if not any(t.skill == code and t.kind == "label" for t in terms):
            raise LexiconError(f"skill {code}: no label")
    occupations = _occupations(data.get("occupations", {}), set(skills))
    return Lexicon(
        version, taxonomy, bool(data.get("sample")), tuple(skills), tuple(terms), occupations
    )


def _occupations(data: object, skills: set[str]) -> tuple[Occupation, ...]:
    if not isinstance(data, dict):
        raise LexiconError("occupations")
    out: list[Occupation] = []
    for code, entry in data.items():
        if not isinstance(code, str) or not code or len(code) > 60 or not isinstance(entry, dict):
            raise LexiconError(f"occupation {code!r}")
        unknown = set(entry) - {"family", "labels", "aliases", "skills"}
        if unknown:
            raise LexiconError(f"occupation {code}: unknown keys {sorted(unknown)}")
        family, core = entry.get("family"), entry.get("skills", [])
        if not isinstance(family, str) or not family or len(family) > 60:
            raise LexiconError(f"occupation {code}: family")
        if not isinstance(core, list) or any(c not in skills for c in core):
            raise LexiconError(f"occupation {code}: skills must be lexicon skills")
        terms: list[Term] = []
        for kind_key, kind in (("labels", "label"), ("aliases", "alias")):
            by_lang = entry.get(kind_key, {})
            if not isinstance(by_lang, dict):
                raise LexiconError(f"occupation {code}: {kind_key}")
            for lang, items in by_lang.items():
                if lang not in ("ar", "en") or not isinstance(items, list):
                    raise LexiconError(f"occupation {code}: {kind_key}.{lang}")
                terms += [_term(code, kind, item, lang) for item in items]  # type: ignore[arg-type]
        if not any(t.kind == "label" for t in terms):
            raise LexiconError(f"occupation {code}: no label")
        out.append(Occupation(code, family, tuple(dict.fromkeys(core)), tuple(terms)))
    return tuple(out)


def _term(code: str, kind: Kind, item: object, lang: str) -> Term:
    if not isinstance(item, str) or not item.strip() or len(item) > 120:
        raise LexiconError(f"skill {code}: term {item!r}")
    form = term_form(item)
    if len(form.split()) > MAX_TERM_WORDS or len(form) < 2:
        raise LexiconError(f"skill {code}: term {item!r}")
    return Term(code, kind, item, form, lang)


def load_lexicon(name: str = "dev-sample-v0") -> Lexicon:
    """Loads a lexicon shipped with the service (``makanna_ai/extraction/lexicons/<name>.json``)."""
    if not name.replace("-", "").replace("_", "").replace(".", "").isalnum():
        raise LexiconError("lexicon name")
    path = resources.files("makanna_ai.extraction") / "lexicons" / f"{name}.json"
    try:
        raw = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise LexiconError(f"no lexicon {name}") from None
    return parse_lexicon(json.loads(raw))
