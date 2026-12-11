"""Synthetic data generator (T-01-09). Produces obviously fake records only.

Safeguards, checked again by scripts/check-synthetic-fixtures.mjs:
- phone numbers use the reserved fictional range +966 50000 xxxx;
- national IDs start with 9 and fail the Luhn-style checksum, so they can never be real;
- emails use the reserved .test TLD (RFC 2606);
- every record carries "synthetic": true.
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

FIRST = ["سارة", "محمد", "نورة", "عبدالله", "ريم", "فهد", "لمى", "خالد"]
LAST = ["المثال", "التجريبي", "الافتراضي", "النموذجي"]
CITIES = ["الرياض", "جدة", "الدمام", "المدينة المنورة", "أبها"]
SKILLS = [
    "خدمة العملاء",
    "المحاسبة",
    "إدارة المشاريع",
    "تحليل البيانات",
    "المبيعات",
    "الموارد البشرية",
]


def luhn_valid(digits: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(digits)):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def fake_national_id(rng: random.Random) -> str:
    while True:
        candidate = "9" + "".join(str(rng.randint(0, 9)) for _ in range(9))
        if not luhn_valid(candidate):
            return candidate


def fake_phone(i: int) -> str:
    return f"+96650000{i % 10000:04d}"


def seeker(i: int, rng: random.Random) -> dict[str, object]:
    return {
        "synthetic": True,
        "id": f"SYN-S-{i:05d}",
        "name": f"{rng.choice(FIRST)} {rng.choice(LAST)}",
        "nationalId": fake_national_id(rng),
        "phone": fake_phone(i),
        "email": f"seeker{i:05d}@makanna.test",
        "city": rng.choice(CITIES),
        "skills": rng.sample(SKILLS, k=3),
        "yearsExperience": rng.randint(0, 15),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seekers", type=int, default=50)
    parser.add_argument("--seed", type=int, default=20261210)
    parser.add_argument("--out", type=Path, default=Path("../../data/synthetic/out"))
    args = parser.parse_args()
    rng = random.Random(args.seed)  # deterministic fixtures, not security
    args.out.mkdir(parents=True, exist_ok=True)
    rows = [seeker(i, rng) for i in range(args.seekers)]
    (args.out / "seekers.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), "utf-8")
    print(f"wrote {len(rows)} synthetic seekers to {args.out}")


if __name__ == "__main__":
    main()
