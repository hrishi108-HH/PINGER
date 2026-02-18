"""Docker ecosystem parser.

Detects language/runtime versions from:
    - Dockerfile / Containerfile (FROM directives)
    - docker-compose.yml / docker-compose.yaml (image directives)
    - .dockerignore (presence detection)
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency, DependencyScope, DependencyEcosystem


# Known base images that imply language versions
IMAGE_LANGUAGE_MAP: dict[str, str] = {
    "python": "Python",
    "node": "Node.js",
    "golang": "Go",
    "rust": "Rust",
    "ruby": "Ruby",
    "php": "PHP",
    "openjdk": "Java",
    "eclipse-temurin": "Java",
    "amazoncorretto": "Java",
    "maven": "Java",
    "gradle": "Java",
    "dotnet": ".NET",
    "mcr.microsoft.com/dotnet/sdk": ".NET",
    "mcr.microsoft.com/dotnet/aspnet": ".NET",
    "elixir": "Elixir",
    "erlang": "Erlang",
    "swift": "Swift",
    "julia": "Julia",
    "perl": "Perl",
    "haskell": "Haskell",
    "clojure": "Clojure",
    "dart": "Dart",
}


class DockerParser:
    """Parser for Docker files."""

    name = "Docker"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── Dockerfiles ────────────────────────────
        for dockerfile_name in ("Dockerfile", "Containerfile"):
            df = repo_path / dockerfile_name
            if df.exists():
                try:
                    text = df.read_text()
                    sources.extend(_parse_dockerfile_versions(text, dockerfile_name))
                except Exception:
                    pass

        # Also check for multi-stage / variant Dockerfiles
        for df_path in sorted(repo_path.glob("Dockerfile.*")):
            try:
                text = df_path.read_text()
                sources.extend(_parse_dockerfile_versions(text, df_path.name))
            except Exception:
                pass

        # ── docker-compose ─────────────────────────
        for compose_name in (
            "docker-compose.yml",
            "docker-compose.yaml",
            "compose.yml",
            "compose.yaml",
        ):
            dc = repo_path / compose_name
            if dc.exists():
                try:
                    text = dc.read_text()
                    sources.extend(_parse_compose_versions(text, compose_name))
                except Exception:
                    pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        """Extract Docker base images as dependencies."""
        deps: list[Dependency] = []

        for dockerfile_name in ("Dockerfile", "Containerfile"):
            df = repo_path / dockerfile_name
            if df.exists():
                try:
                    text = df.read_text()
                    deps.extend(_parse_dockerfile_deps(text, dockerfile_name))
                except Exception:
                    pass

        return deps


# ── Helpers ────────────────────────────────────────────

def _parse_dockerfile_versions(text: str, filename: str) -> list[VersionSource]:
    """Extract language versions from FROM directives."""
    sources: list[VersionSource] = []

    for m in re.finditer(r'^FROM\s+(?:--platform=\S+\s+)?(\S+)', text, re.MULTILINE):
        image_ref = m.group(1)
        source = _parse_image_ref(image_ref, filename)
        if source:
            sources.append(source)

    return sources


def _parse_compose_versions(text: str, filename: str) -> list[VersionSource]:
    """Extract language versions from docker-compose image directives."""
    sources: list[VersionSource] = []

    for m in re.finditer(r'image:\s*["\']?(\S+?)["\']?\s*$', text, re.MULTILINE):
        image_ref = m.group(1)
        source = _parse_image_ref(image_ref, filename)
        if source:
            sources.append(source)

    return sources


def _parse_image_ref(image_ref: str, filename: str) -> VersionSource | None:
    """Parse a Docker image reference like 'python:3.11-slim' into a VersionSource."""
    # Strip registry prefix if present
    # e.g. docker.io/library/python:3.11 -> python:3.11
    parts = image_ref.split("/")
    image_name_tag = parts[-1]
    # For multi-segment images like mcr.microsoft.com/dotnet/sdk:8.0
    full_image = "/".join(parts[:-1]) + "/" + image_name_tag.split(":")[0] if len(parts) > 1 else image_name_tag.split(":")[0]
    base_name = image_name_tag.split(":")[0]

    # Determine language from image name
    language = IMAGE_LANGUAGE_MAP.get(base_name)
    if not language:
        # Try full path match
        for key, lang in IMAGE_LANGUAGE_MAP.items():
            if key in image_ref.lower():
                language = lang
                break

    if not language:
        return None

    # Extract version from tag
    if ":" in image_ref:
        tag = image_ref.split(":")[-1]
        # Extract version numbers from tag like "3.11-slim", "18-alpine", "1.21.5-bookworm"
        vm = re.match(r'(\d+(?:\.\d+)*)', tag)
        if vm:
            version = vm.group(1)
            return VersionSource(
                source_file=filename,
                language=language,
                raw_value=image_ref,
                normalized=version,
                emoji="🐳",
            )

    return None


def _parse_dockerfile_deps(text: str, filename: str) -> list[Dependency]:
    """Extract base images as Docker dependencies."""
    deps: list[Dependency] = []

    for m in re.finditer(r'^FROM\s+(?:--platform=\S+\s+)?(\S+)', text, re.MULTILINE):
        image_ref = m.group(1)
        if image_ref.lower() == "scratch":
            continue

        # Split image:tag
        if ":" in image_ref:
            name, tag = image_ref.rsplit(":", 1)
        else:
            name, tag = image_ref, "latest"

        # Skip build stage aliases
        if re.match(r'^[a-z_][a-z0-9_-]*$', name) and "/" not in name and name not in IMAGE_LANGUAGE_MAP:
            continue

        deps.append(Dependency(
            name=name,
            version_spec=tag,
            scope=DependencyScope.BUILD,
            ecosystem=DependencyEcosystem.DOCKER,
            source_file=filename,
            is_pinned="@sha256:" in image_ref,
        ))

    return deps
