"""Feature allow-list (AI-07, A-9).

The matcher reads only the keys named here. Any other key in a candidate or vacancy record fails
the whole run: a protected attribute (gender, age, nationality, marital status...) or an
identifier can never become a feature by being added to the input, even unused.
"""

from __future__ import annotations

from typing import Any

CANDIDATE_FEATURES = frozenset(
    {
        "ref",  # pseudonymous per vacancy; never a person id
        "skills",  # confirmed skill codes
        "similarity",  # cosine between profile and vacancy vectors (recall)
        "experienceYears",
        "qualificationRank",  # ordinal of the highest qualification level in configuration
        "languages",  # [{code, rank}]
        "filters",  # eligibility results, shown to the reviewer, never scored
    }
)
VACANCY_FEATURES = frozenset(
    {
        "required",
        "preferred",
        "experienceMin",
        "experienceMax",
        "qualificationRank",
        "languages",
    }
)
# Named so the refusal is explicit in tests and logs; any unknown key is refused anyway.
PROTECTED_ATTRIBUTES = frozenset(
    {
        "gender",
        "sex",
        "age",
        "birthDate",
        "dateOfBirth",
        "nationality",
        "maritalStatus",
        "religion",
        "disability",
        "health",
        "photo",
        "name",
        "fullName",
        "email",
        "phone",
        "nationalId",
        "userId",
    }
)


class FeatureNotAllowedError(ValueError):
    """Raised with a code only; the offending value is never echoed."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


def check_keys(record: dict[str, Any], allowed: frozenset[str]) -> None:
    extra = set(record) - allowed
    if extra & PROTECTED_ATTRIBUTES:
        raise FeatureNotAllowedError("PROTECTED_ATTRIBUTE")
    if extra:
        raise FeatureNotAllowedError("FEATURE_NOT_ALLOWED")
