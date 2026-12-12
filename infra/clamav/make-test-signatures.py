"""Builds a ClamAV test signature database for local development and CI (MS-3 PR 49).

The real ClamAV engine (clamd) loads these instead of the official signatures, which this
environment cannot download. Scans against them are recorded as ``test-signatures`` and never
count as a security scan. The EICAR test string is assembled at run time; the repository stores
neither it nor any malware.

Usage: python3 -I infra/clamav/make-test-signatures.py <database directory>
"""

from __future__ import annotations

import hashlib
import pathlib
import sys

EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE!" + b"$H+H*"
# A synthetic marker that no real file contains, for a second, independent detection.
MARKER = b"MAKANNA-SYNTHETIC-MALWARE-TEST-MARKER-0001"


def main(directory: str) -> None:
    out = pathlib.Path(directory)
    out.mkdir(parents=True, exist_ok=True)
    (out / "makanna-test.hdb").write_text(
        f"{hashlib.md5(EICAR).hexdigest()}:{len(EICAR)}:Makanna.Test.EICAR-File\n"
    )
    # Body signatures: the string anywhere in any file or archive member (EICAR inside a PDF/DOCX).
    (out / "makanna-test.ndb").write_text(
        f"Makanna.Test.EICAR-Body:0:*:{EICAR.hex()}\nMakanna.Test.Marker:0:*:{MARKER.hex()}\n"
    )
    print(f"test signatures written to {out}")


if __name__ == "__main__":
    main(sys.argv[1])
