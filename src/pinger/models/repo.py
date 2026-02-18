"""Repository and file manifest data models."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path

from pinger.models.version import VersionReport
from pinger.models.dependency import DependencyReport
from pinger.models.analysis import AnalysisResult


class RepoProvider(str, Enum):
    """Git hosting provider."""

    GITHUB = "github"
    GITLAB = "gitlab"
    BITBUCKET = "bitbucket"
    UNKNOWN = "unknown"


@dataclass
class RepoInfo:
    """Metadata about the repository being scanned."""

    url: str
    name: str  # e.g. "fastapi"
    owner: str  # e.g. "fastapi" (org/user)
    full_name: str  # e.g. "fastapi/fastapi"
    provider: RepoProvider
    branch: str | None = None
    local_path: Path | None = None
    is_private: bool = False
    clone_time_ms: float = 0.0

    @classmethod
    def from_url(cls, url: str, branch: str | None = None) -> RepoInfo:
        """Parse a Git URL into RepoInfo."""
        clean = url.rstrip("/").removesuffix(".git")

        # Detect provider
        if "github.com" in clean:
            provider = RepoProvider.GITHUB
        elif "gitlab.com" in clean:
            provider = RepoProvider.GITLAB
        elif "bitbucket.org" in clean:
            provider = RepoProvider.BITBUCKET
        else:
            provider = RepoProvider.UNKNOWN

        # Extract owner/name
        parts = clean.split("/")
        name = parts[-1] if len(parts) >= 1 else "unknown"
        owner = parts[-2] if len(parts) >= 2 else "unknown"
        full_name = f"{owner}/{name}"

        return cls(
            url=url,
            name=name,
            owner=owner,
            full_name=full_name,
            provider=provider,
            branch=branch,
        )


@dataclass
class FileNode:
    """A single file in the repository."""

    path: str  # Relative path from repo root (e.g. "src/main.py")
    name: str  # Filename (e.g. "main.py")
    extension: str  # e.g. ".py"
    language: str  # e.g. "Python"
    size_bytes: int = 0
    line_count: int = 0
    is_binary: bool = False
    is_generated: bool = False  # lockfiles, compiled, etc.

    @property
    def size_kb(self) -> float:
        return round(self.size_bytes / 1024, 1)

    @property
    def directory(self) -> str:
        return str(Path(self.path).parent)


@dataclass
class DirectoryNode:
    """A directory in the repository."""

    path: str
    name: str
    file_count: int = 0
    total_size_bytes: int = 0
    total_lines: int = 0
    children_dirs: list[str] = field(default_factory=list)
    children_files: list[str] = field(default_factory=list)


@dataclass
class LanguageStats:
    """Statistics for a single language."""

    language: str
    file_count: int = 0
    line_count: int = 0
    byte_count: int = 0
    percentage: float = 0.0  # Percentage of total lines
    extensions: list[str] = field(default_factory=list)
    color: str = "#888888"  # Hex color for charts


@dataclass
class GitCommit:
    """A single git commit."""

    hash: str
    short_hash: str
    author_name: str
    author_email: str
    timestamp: datetime
    message: str
    files_changed: int = 0
    insertions: int = 0
    deletions: int = 0
    changed_files: list[str] = field(default_factory=list)


@dataclass
class ContributorStats:
    """Statistics for a single contributor."""

    name: str
    email: str
    commit_count: int = 0
    first_commit: datetime | None = None
    last_commit: datetime | None = None
    lines_added: int = 0
    lines_deleted: int = 0


@dataclass
class GitHistory:
    """Aggregated git history data."""

    total_commits: int = 0
    total_contributors: int = 0
    first_commit_date: datetime | None = None
    last_commit_date: datetime | None = None
    commits: list[GitCommit] = field(default_factory=list)
    contributors: list[ContributorStats] = field(default_factory=list)
    commits_by_month: dict[str, int] = field(default_factory=dict)


@dataclass
class FileManifest:
    """Complete file manifest for the repository."""

    total_files: int = 0
    total_dirs: int = 0
    total_lines: int = 0
    total_size_bytes: int = 0
    files: list[FileNode] = field(default_factory=list)
    directories: list[DirectoryNode] = field(default_factory=list)
    languages: list[LanguageStats] = field(default_factory=list)
    top_level_dirs: list[str] = field(default_factory=list)
    git_history: GitHistory = field(default_factory=GitHistory)

    @property
    def total_size_mb(self) -> float:
        return round(self.total_size_bytes / (1024 * 1024), 2)

    @property
    def primary_language(self) -> str:
        if self.languages:
            return self.languages[0].language
        return "Unknown"


@dataclass
class ScanResult:
    """Complete result of a PINGER scan."""

    repo: RepoInfo
    manifest: FileManifest
    version_report: VersionReport = field(default_factory=VersionReport)
    dependency_report: DependencyReport = field(default_factory=DependencyReport)
    analysis: AnalysisResult = field(default_factory=AnalysisResult)
    scan_duration_ms: float = 0.0
    scanned_at: datetime = field(default_factory=datetime.now)
    pinger_version: str = ""
    errors: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.pinger_version:
            from pinger import __version__
            self.pinger_version = __version__

    @property
    def success(self) -> bool:
        return len(self.errors) == 0 and self.manifest.total_files > 0
