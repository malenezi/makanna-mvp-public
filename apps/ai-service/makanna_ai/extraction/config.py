"""Builds the CV skill extractor (T-05-05) and the vacancy extractor (T-05-06) from settings."""

from __future__ import annotations

from makanna_ai.extraction.lexicon import LexiconError, load_lexicon
from makanna_ai.extraction.linker import LexicalSkillExtractor
from makanna_ai.extraction.model import ExtractionConfig
from makanna_ai.extraction.vacancy import VacancyConfig, VacancyExtractor
from makanna_ai.settings import Settings


def build_extractor(settings: Settings) -> LexicalSkillExtractor:
    """Refuses to start with a malformed lexicon or, in production, a development sample lexicon."""
    lexicon = load_lexicon(settings.extraction_lexicon)
    if lexicon.sample and settings.environment == "production":
        raise LexiconError("a development sample lexicon cannot be used in production")
    config = ExtractionConfig(
        review_below=settings.extraction_review_below,
        suggest_min=settings.extraction_suggest_min,
    )
    return LexicalSkillExtractor(lexicon, config)


def build_vacancy_extractor(settings: Settings) -> VacancyExtractor:
    """Same lexicon and thresholds as CV extraction; the same production refusal applies."""
    lexicon = load_lexicon(settings.extraction_lexicon)
    if lexicon.sample and settings.environment == "production":
        raise LexiconError("a development sample lexicon cannot be used in production")
    if not lexicon.occupations:
        raise LexiconError("the lexicon has no occupations: vacancy classification cannot run")
    config = VacancyConfig(
        extraction=ExtractionConfig(
            review_below=settings.extraction_review_below,
            suggest_min=settings.extraction_suggest_min,
        ),
        max_occupations=settings.vacancy_max_occupations,
        occupation_min_score=settings.vacancy_occupation_min_score,
        category_high=settings.vacancy_category_high,
        category_medium=settings.vacancy_category_medium,
    )
    return VacancyExtractor(lexicon, config)
