from __future__ import annotations

import faulthandler

# Import faiss before pytest plugins / C extensions initialize Windows TLS/OpenMP slots.
try:
    import faiss  # noqa: F401
except Exception:
    pass


def pytest_configure(config) -> None:
    """Disable faulthandler on Windows before FAISS OpenMP DLL initialization."""
    if faulthandler.is_enabled():
        faulthandler.disable()
