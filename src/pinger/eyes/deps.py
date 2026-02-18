"""Dependency extraction engine.

Orchestrates all language parsers and produces a unified DependencyReport.
"""

from __future__ import annotations

from pathlib import Path

from pinger.models.dependency import Dependency, DependencyReport
from pinger.eyes.parsers import get_all_parsers


def extract_dependencies(repo_path: Path) -> DependencyReport:
    """Run all parsers and build a unified DependencyReport."""
    all_deps: list[Dependency] = []
    source_files: set[str] = set()

    for parser in get_all_parsers():
        try:
            deps = parser.extract_dependencies(repo_path)
            all_deps.extend(deps)
            for d in deps:
                if d.source_file:
                    source_files.add(d.source_file)
        except Exception:
            pass  # Individual parser failures don't stop the scan

    # Deduplicate (same name + same ecosystem + same source = keep first)
    all_deps = _deduplicate(all_deps)

    return DependencyReport(
        dependencies=all_deps,
        source_files=sorted(source_files),
    )


def _deduplicate(deps: list[Dependency]) -> list[Dependency]:
    """Remove exact duplicates, preferring the first occurrence."""
    seen: set[tuple[str, str, str]] = set()
    result: list[Dependency] = []
    for d in deps:
        key = (d.name, d.ecosystem.value, d.source_file)
        if key not in seen:
            seen.add(key)
            result.append(d)
    return result
