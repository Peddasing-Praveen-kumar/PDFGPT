"""Deterministic pytest runner that initializes FAISS before pytest plugins on Windows Python 3.14."""
from __future__ import annotations

import faiss  # noqa: F401
import sys
import pytest

if __name__ == "__main__":
    args = sys.argv[1:] or ["-v"]
    sys.exit(pytest.main(args))
