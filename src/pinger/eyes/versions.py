"""Version detection engine.

Orchestrates all language parsers, collects version sources,
cross-references them, and flags conflicts/mismatches.
"""

from __future__ import annotations

from pathlib import Path

from pinger.models.version import (
    VersionConflict,
    VersionReport,
    VersionSource,
    VersionStatus,
)
from pinger.eyes.parsers import get_all_parsers


def detect_versions(repo_path: Path) -> VersionReport:
    """Run all parsers and build a complete VersionReport with conflict detection."""
    all_sources: list[VersionSource] = []

    # Run every parser
    for parser in get_all_parsers():
        try:
            sources = parser.detect_versions(repo_path)
            all_sources.extend(sources)
        except Exception:
            pass  # Individual parser failures don't stop the scan

    # Deduplicate (same file + same language + same value = skip)
    all_sources = _deduplicate(all_sources)

    # Determine unique languages
    languages = sorted(set(s.language for s in all_sources))

    # Cross-reference versions and detect conflicts
    conflicts = _detect_conflicts(all_sources, languages)

    # Mark status on each source
    _mark_statuses(all_sources, conflicts)

    return VersionReport(
        sources=all_sources,
        conflicts=conflicts,
        languages_detected=languages,
    )


def _deduplicate(sources: list[VersionSource]) -> list[VersionSource]:
    """Remove exact duplicates (same file, language, and normalized value)."""
    seen: set[tuple[str, str, str]] = set()
    result: list[VersionSource] = []
    for s in sources:
        key = (s.source_file, s.language, s.normalized)
        if key not in seen:
            seen.add(key)
            result.append(s)
    return result


def _detect_conflicts(
    sources: list[VersionSource], languages: list[str]
) -> list[VersionConflict]:
    """Cross-reference version sources per language and detect mismatches."""
    conflicts: list[VersionConflict] = []

    for lang in languages:
        lang_sources = [s for s in sources if s.language == lang]
        if len(lang_sources) < 2:
            continue

        # Get concrete (non-range) versions
        concrete = [s for s in lang_sources if not s.is_range]
        ranges = [s for s in lang_sources if s.is_range]

        if not concrete:
            continue

        # Check if concrete versions conflict with each other
        major_minors = set(s.major_minor for s in concrete)
        if len(major_minors) > 1:
            # Hard conflict: different major.minor across sources
            conflicts.append(VersionConflict(
                language=lang,
                sources=lang_sources,
                description=(
                    f"{lang} version mismatch: "
                    + ", ".join(
                        f"{s.source_file}→{s.normalized}" for s in concrete
                    )
                ),
                severity="error",
            ))
            continue

        # Check if concrete version is outside a range
        if concrete and ranges:
            concrete_mm = concrete[0].major_minor
            for r in ranges:
                # Simple heuristic: if range normalized major.minor differs from concrete
                if r.major_minor and r.major_minor != concrete_mm:
                    # Only flag if the range's minimum is actually higher
                    if _version_tuple(r.major_minor) > _version_tuple(concrete_mm):
                        conflicts.append(VersionConflict(
                            language=lang,
                            sources=[concrete[0], r],
                            description=(
                                f"{lang} version drift: {concrete[0].source_file} "
                                f"specifies {concrete[0].normalized} but "
                                f"{r.source_file} requires {r.raw_value}"
                            ),
                            severity="warning",
                        ))

    return conflicts


def _mark_statuses(
    sources: list[VersionSource], conflicts: list[VersionConflict]
) -> None:
    """Set the status field on each VersionSource based on conflicts."""
    # Build set of sources involved in conflicts
    conflict_files: set[tuple[str, str]] = set()
    for c in conflicts:
        for s in c.sources:
            conflict_files.add((s.source_file, s.language))

    for s in sources:
        if (s.source_file, s.language) in conflict_files:
            s.status = VersionStatus.MISMATCH
        elif s.is_range:
            s.status = VersionStatus.COMPATIBLE
        else:
            s.status = VersionStatus.CONSISTENT


def _version_tuple(version_str: str) -> tuple[int, ...]:
    """Convert '3.11' to (3, 11) for comparison."""
    try:
        return tuple(int(x) for x in version_str.split(".") if x.isdigit())
    except (ValueError, AttributeError):
        return (0,)
