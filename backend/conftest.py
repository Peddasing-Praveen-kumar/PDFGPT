from __future__ import annotations

import faulthandler


def pytest_configure(config) -> None:
    """Disable faulthandler on Windows before FAISS OpenMP DLL initialization."""
    if faulthandler.is_enabled():
        faulthandler.disable()
