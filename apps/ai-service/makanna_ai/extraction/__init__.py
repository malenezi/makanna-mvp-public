"""Skill extraction A03 (T-05-05): suggested skills, evidence spans, confidence, limitations."""

from makanna_ai.extraction.lexicon import Lexicon, LexiconError, load_lexicon, parse_lexicon
from makanna_ai.extraction.linker import EXTRACTOR_VERSION, LexicalSkillExtractor, segments_of
from makanna_ai.extraction.model import (
    FLAGS,
    LIMITATIONS,
    Evidence,
    ExtractionConfig,
    ExtractionResult,
    SkillExtractor,
    SkillSuggestion,
)

__all__ = [
    "EXTRACTOR_VERSION",
    "FLAGS",
    "LIMITATIONS",
    "Evidence",
    "ExtractionConfig",
    "ExtractionResult",
    "LexicalSkillExtractor",
    "Lexicon",
    "LexiconError",
    "SkillExtractor",
    "SkillSuggestion",
    "load_lexicon",
    "parse_lexicon",
    "segments_of",
]
