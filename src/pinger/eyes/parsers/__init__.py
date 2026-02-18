"""Language and ecosystem parsers for version detection and dependency extraction.

Each parser implements a common interface:
    - detect_versions(repo_path) -> list[VersionSource]
    - extract_dependencies(repo_path) -> list[Dependency]
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency


class Parser(Protocol):
    """Protocol for all language/ecosystem parsers."""

    name: str

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        """Detect language/runtime versions from config files."""
        ...

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        """Extract dependencies from manifest files."""
        ...


# Registry — import and instantiate all parsers
def get_all_parsers() -> list[Parser]:
    """Return instances of all available parsers."""
    from pinger.eyes.parsers.python import PythonParser
    from pinger.eyes.parsers.javascript import JavaScriptParser
    from pinger.eyes.parsers.go import GoParser
    from pinger.eyes.parsers.rust import RustParser
    from pinger.eyes.parsers.docker import DockerParser
    from pinger.eyes.parsers.ci import CIParser

    return [
        PythonParser(),
        JavaScriptParser(),
        GoParser(),
        RustParser(),
        DockerParser(),
        CIParser(),
    ]
