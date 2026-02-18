"""Dependency extraction data models."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class DependencyScope(str, Enum):
    """Scope/category of a dependency."""

    RUNTIME = "runtime"
    DEVELOPMENT = "dev"
    BUILD = "build"
    TEST = "test"
    OPTIONAL = "optional"
    PEER = "peer"


class DependencyEcosystem(str, Enum):
    """Package ecosystem."""

    PYPI = "pypi"
    NPM = "npm"
    GO = "go"
    CARGO = "cargo"
    DOCKER = "docker"
    UNKNOWN = "unknown"


@dataclass
class Dependency:
    """A single detected dependency."""

    name: str
    version_spec: str              # e.g. ">=1.0,<2.0", "^1.2.3", "*"
    scope: DependencyScope = DependencyScope.RUNTIME
    ecosystem: DependencyEcosystem = DependencyEcosystem.UNKNOWN
    source_file: str = ""          # e.g. "pyproject.toml", "package.json"
    is_pinned: bool = False        # True if exact version (no range)
    extras: list[str] = field(default_factory=list)  # e.g. [uvloop] for httpx

    @property
    def display_version(self) -> str:
        if not self.version_spec or self.version_spec == "*":
            return "any"
        return self.version_spec

    @property
    def ecosystem_icon(self) -> str:
        icons = {
            DependencyEcosystem.PYPI: "🐍",
            DependencyEcosystem.NPM: "📦",
            DependencyEcosystem.GO: "🐹",
            DependencyEcosystem.CARGO: "🦀",
            DependencyEcosystem.DOCKER: "🐳",
        }
        return icons.get(self.ecosystem, "📎")


@dataclass
class DependencyReport:
    """Complete dependency extraction report."""

    dependencies: list[Dependency] = field(default_factory=list)
    source_files: list[str] = field(default_factory=list)

    @property
    def total(self) -> int:
        return len(self.dependencies)

    @property
    def runtime_deps(self) -> list[Dependency]:
        return [d for d in self.dependencies if d.scope == DependencyScope.RUNTIME]

    @property
    def dev_deps(self) -> list[Dependency]:
        return [d for d in self.dependencies if d.scope == DependencyScope.DEVELOPMENT]

    @property
    def by_ecosystem(self) -> dict[str, list[Dependency]]:
        result: dict[str, list[Dependency]] = {}
        for dep in self.dependencies:
            key = dep.ecosystem.value
            result.setdefault(key, []).append(dep)
        return result

    @property
    def pinned_count(self) -> int:
        return sum(1 for d in self.dependencies if d.is_pinned)

    @property
    def pinned_ratio(self) -> float:
        if not self.dependencies:
            return 0.0
        return self.pinned_count / len(self.dependencies)

    def for_ecosystem(self, eco: DependencyEcosystem) -> list[Dependency]:
        return [d for d in self.dependencies if d.ecosystem == eco]
