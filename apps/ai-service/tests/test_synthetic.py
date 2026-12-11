import random

from makanna_ai.synthetic.generate import fake_national_id, fake_phone, luhn_valid, seeker


def test_ids_can_never_be_real() -> None:
    rng = random.Random(1)
    for _ in range(500):
        nid = fake_national_id(rng)
        assert nid.startswith("9") and len(nid) == 10 and not luhn_valid(nid)


def test_reserved_phone_range() -> None:
    assert fake_phone(7) == "+966500000007"
    assert fake_phone(7).startswith("+96650000")


def test_record_is_flagged() -> None:
    row = seeker(1, random.Random(2))
    assert row["synthetic"] is True
    assert str(row["email"]).endswith(".test")
