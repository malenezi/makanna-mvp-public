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


def test_positional_arguments_keep_their_shape_for_access_formatters() -> None:
    import logging

    from uvicorn.logging import AccessFormatter

    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:1", "GET", "/v1/jobs?mail=sara@makanna.test", "1.1", 200),
        None,
    )
    PiiScrubFilter().filter(record)
    line = AccessFormatter("%(message)s", use_colors=False).format(record)
    assert "sara@makanna.test" not in line
    assert "GET" in line and "200" in line
