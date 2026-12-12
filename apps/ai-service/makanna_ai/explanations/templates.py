"""Bilingual reason templates (AI-08, ADR-012), version ``reasons-v1``.

Every reason is a code with parameters; the text in each language comes only from these templates.
Wording follows the Arabic UI rules (doc 10, arabic-ui): label-and-colon forms so no count is
written next to a noun, gaps phrased as gaps, never as failures (doc 17 §6), no gendered pronouns.
Missing items are "not shown in the profile", never "lacks".
"""

from __future__ import annotations

TEMPLATE_VERSION = "reasons-v1"

# Similarity bands are display wording only: they never change rank or eligibility.
SIMILARITY_BANDS = ((0.75, "high"), (0.6, "medium"), (0.0, "low"))
BAND_LABELS = {
    "high": {"ar": "عالٍ", "en": "high"},
    "medium": {"ar": "متوسط", "en": "medium"},
    "low": {"ar": "منخفض", "en": "low"},
}

# Variants: "one", "two" (Arabic dual), "many"; "plain" when the text has no list.
TEMPLATES: dict[str, dict[str, dict[str, str]]] = {
    "REQUIRED_MATCHED": {
        "list": {
            "ar": "المهارات المطلوبة المتوفرة: {matched} من {total} ({skills})",
            "en": "Required skills held: {matched} of {total} ({skills})",
        },
        "plain": {
            "ar": "المهارات المطلوبة المتوفرة: {matched} من {total}",
            "en": "Required skills held: {matched} of {total}",
        },
    },
    "REQUIRED_GAPS": {
        "one": {
            "ar": "مهارة مطلوبة لم تظهر في الملف: {skills}",
            "en": "Required skill not shown in the profile: {skills}",
        },
        "two": {
            "ar": "مهارتان مطلوبتان لم تظهرا في الملف: {skills}",
            "en": "Required skills not shown in the profile: {skills}",
        },
        "many": {
            "ar": "مهارات مطلوبة لم تظهر في الملف: {skills}",
            "en": "Required skills not shown in the profile: {skills}",
        },
    },
    "REQUIRED_NO_GAPS": {
        "plain": {
            "ar": "ظهرت في الملف كل المهارات المطلوبة",
            "en": "Every required skill appears in the profile",
        },
    },
    "REQUIRED_RELATED": {
        "plain": {
            "ar": "مهارة قريبة من مطلوبة: {via} بدلًا من {skill}، واحتُسبت جزئيًا",
            "en": "Related skill: {via} in place of {skill}, counted in part",
        },
    },
    "PREFERRED_MATCHED": {
        "list": {
            "ar": "المهارات المفضّلة المتوفرة: {matched} من {total} ({skills})",
            "en": "Preferred skills held: {matched} of {total} ({skills})",
        },
        "plain": {
            "ar": "المهارات المفضّلة المتوفرة: {matched} من {total}",
            "en": "Preferred skills held: {matched} of {total}",
        },
    },
    "EXPERIENCE_MET": {
        "plain": {
            "ar": "سنوات الخبرة: {years}، والحد الأدنى المطلوب: {min}",
            "en": "Years of experience: {years}; minimum asked: {min}",
        },
    },
    "EXPERIENCE_BELOW": {
        "plain": {
            "ar": "سنوات الخبرة: {years}، وهي دون الحد الأدنى المطلوب: {min}",
            "en": "Years of experience: {years}, below the minimum asked: {min}",
        },
    },
    "QUALIFICATION_MET": {
        "plain": {
            "ar": "المؤهل في المستوى المطلوب أو أعلى",
            "en": "Qualification at or above the level asked",
        },
    },
    "QUALIFICATION_BELOW": {
        "plain": {
            "ar": "المؤهل دون المستوى المطلوب",
            "en": "Qualification below the level asked",
        },
    },
    "LANGUAGES_MET": {
        "plain": {
            "ar": "اللغات المطلوبة متوفرة بالمستوى المطلوب",
            "en": "Required languages held at the level asked",
        },
    },
    "LANGUAGES_BELOW": {
        "one": {
            "ar": "لغة دون المستوى المطلوب: {languages}",
            "en": "Language below the level asked: {languages}",
        },
        "two": {
            "ar": "لغتان دون المستوى المطلوب: {languages}",
            "en": "Languages below the level asked: {languages}",
        },
        "many": {
            "ar": "لغات دون المستوى المطلوب: {languages}",
            "en": "Languages below the level asked: {languages}",
        },
    },
    "LOCATION_MET": {
        "plain": {
            "ar": "مدينة الوظيفة هي مدينة الإقامة أو من المدن المفضّلة",
            "en": "The vacancy city is the home city or a preferred city",
        },
    },
    "LOCATION_FLAG": {
        "plain": {
            "ar": "مدينة الوظيفة ليست مدينة الإقامة ولا من المدن المفضّلة، "
            "وهذه ملاحظة لا تستبعد أحدًا",
            "en": "The vacancy city is neither the home city nor a preferred city; "
            "this is a flag and excludes nobody",
        },
    },
    "SIMILARITY": {
        "plain": {
            "ar": "تقارب الملف ووصف الوظيفة: {band}",
            "en": "Closeness of the profile to the vacancy description: {band}",
        },
    },
}

LIST_SEPARATOR = {"ar": "، ", "en": ", "}
