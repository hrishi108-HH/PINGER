"""Version detection data models."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class VersionStatus(str, Enum):
    """Status of a version detection."""

    CONSISTENT = "consistent"      # Matches other sources
    COMPATIBLE = "compatible"      # Range includes detected version
    MISMATCH = "mismatch"          # Conflicts with other sources
    OUTDATED = "outdated"          # Behind latest stable
    UNKNOWN = "unknown"            # Could not determine


@dataclass
class VersionSource:
    """A single version detected from a specific source file."""

    source_file: str       # e.g. ".python-version", "Dockerfile", "CI workflow"
    language: str          # e.g. "Python", "Node.js"
    raw_value: str         # e.g. "3.11.4", ">=3.8", "python:3.11-slim"
    normalized: str        # e.g. "3.11.4", "3.8", "3.11"
    is_range: bool = False # True if it's a range like ">=3.8"
    status: VersionStatus = VersionStatus.UNKNOWN
    emoji: str = "🔹"      # Language emoji for display

    @property
    def major_minor(self) -> str:
        """Extract major.minor from version string."""
        parts = self.normalized.split(".")
        if len(parts) >= 2:
            return f"{parts[0]}.{parts[1]}"
        return self.normalized


@dataclass
class VersionConflict:
    """A detected version conflict between sources."""

    language: str
    sources: list[VersionSource]
    description: str       # Human-readable description
    severity: str = "warning"  # "warning" or "error"

    @property
    def source_files(self) -> list[str]:
        return [s.source_file for s in self.sources]


@dataclass
class VersionReport:
    """Complete version detection report."""

    sources: list[VersionSource] = field(default_factory=list)
    conflicts: list[VersionConflict] = field(default_factory=list)
    languages_detected: list[str] = field(default_factory=list)

    @property
    def total_sources(self) -> int:
        return len(self.sources)

    @property
    def total_conflicts(self) -> int:
        return len(self.conflicts)

    @property
    def has_conflicts(self) -> bool:
        return len(self.conflicts) > 0

    def sources_for_language(self, lang: str) -> list[VersionSource]:
        return [s for s in self.sources if s.language == lang]
