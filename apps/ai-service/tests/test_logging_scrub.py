import logging

import pytest

from makanna_ai.logging_scrub import PiiScrubFilter, scrub


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("call 0500000123 now", "call [phone] now"),
        ("+966500000123", "[phone]"),
        ("id 1000000001", "id [national-id]"),
        ("mail sara@example.test", "mail [email]"),
        ("iban SA0380000000608010167519", "iban [iban]"),
        ("Vacancy V-2026-0042 approved", "Vacancy V-2026-0042 approved"),
    ],
)
def test_scrub(raw: str, expected: str) -> None:
    assert scrub(raw) == expected


def test_filter_rewrites_record() -> None:
    record = logging.LogRecord("t", logging.INFO, __file__, 1, "phone %s", ("0500000123",), None)
    PiiScrubFilter().filter(record)
    assert record.getMessage() == "phone [phone]"
