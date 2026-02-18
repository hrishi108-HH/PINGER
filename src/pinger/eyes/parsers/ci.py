"""CI/CD pipeline parser.

Detects language/runtime versions from CI configuration files:
    - GitHub Actions (.github/workflows/*.yml) — setup-python, setup-node, setup-go, etc.
    - GitLab CI (.gitlab-ci.yml) — image directives
    - Travis CI (.travis.yml) — language version matrices
    - CircleCI (.circleci/config.yml) — docker images
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency


# GitHub Actions setup-* action → language mapping
SETUP_ACTION_MAP: dict[str, str] = {
    "setup-python": "Python",
    "setup-node": "Node.js",
    "setup-go": "Go",
    "setup-java": "Java",
    "setup-dotnet": ".NET",
    "setup-ruby": "Ruby",
    "setup-elixir": "Elixir",
    "setup-haskell": "Haskell",
    "setup-swift": "Swift",
    "setup-flutter": "Dart",
}


class CIParser:
    """Parser for CI/CD configuration files."""

    name = "CI/CD"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── GitHub Actions ─────────────────────────
        gha_dir = repo_path / ".github" / "workflows"
        if gha_dir.is_dir():
            for wf in sorted(gha_dir.glob("*.yml")):
                try:
                    text = wf.read_text()
                    rel_path = f".github/workflows/{wf.name}"
                    sources.extend(_parse_github_actions(text, rel_path))
                except Exception:
                    pass
            for wf in sorted(gha_dir.glob("*.yaml")):
                try:
                    text = wf.read_text()
                    rel_path = f".github/workflows/{wf.name}"
                    sources.extend(_parse_github_actions(text, rel_path))
                except Exception:
                    pass

        # ── GitLab CI ──────────────────────────────
        glci = repo_path / ".gitlab-ci.yml"
        if glci.exists():
            try:
                text = glci.read_text()
                sources.extend(_parse_gitlab_ci(text))
            except Exception:
                pass

        # ── Travis CI ──────────────────────────────
        travis = repo_path / ".travis.yml"
        if travis.exists():
            try:
                text = travis.read_text()
                sources.extend(_parse_travis_ci(text))
            except Exception:
                pass

        # ── CircleCI ───────────────────────────────
        circleci = repo_path / ".circleci" / "config.yml"
        if circleci.exists():
            try:
                text = circleci.read_text()
                sources.extend(_parse_circleci(text))
            except Exception:
                pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        """CI parsers don't extract dependencies (they use versions only)."""
        return []


# ── GitHub Actions Parser ──────────────────────────────

def _parse_github_actions(text: str, filename: str) -> list[VersionSource]:
    """Extract versions from GitHub Actions workflow files."""
    sources: list[VersionSource] = []

    # Match setup-* actions with version inputs
    # Pattern: uses: actions/setup-python@v5 ... python-version: "3.11"
    # We need to find action usage and then the version parameter

    for action_key, language in SETUP_ACTION_MAP.items():
        # Find all uses of this setup action
        if action_key not in text:
            continue

        # Find version parameters near setup actions
        # Handles both inline and matrix versions
        version_key = _get_version_key(action_key)

        # Direct version specification
        for m in re.finditer(
            rf'{version_key}:\s*["\']?(\${{{{[^}}]+}}}}|[\d][^\s\n"\']*)["\']?',
            text,
        ):
            raw = m.group(1)

            # Check if it's a matrix reference
            if "${{" in raw:
                # Try to find the matrix definition
                matrix_versions = _extract_matrix_versions(text, raw)
                if matrix_versions:
                    all_versions = ", ".join(str(v) for v in matrix_versions)
                    # Use highest version as normalized
                    highest = max(matrix_versions, key=lambda v: [int(x) for x in str(v).split(".")[:3] if x.isdigit()])
                    sources.append(VersionSource(
                        source_file=filename,
                        language=language,
                        raw_value=f"matrix: [{all_versions}]",
                        normalized=str(highest),
                        is_range=True,
                        emoji="⚙️",
                    ))
                continue

            sources.append(VersionSource(
                source_file=filename,
                language=language,
                raw_value=str(raw),
                normalized=str(raw).strip("'\""),
                is_range=bool(re.search(r'\.x\b|\.X\b|\.\*', str(raw))),
                emoji="⚙️",
            ))

        # Multi-line version array
        # python-version: \n  - "3.10" \n  - "3.11"
        for m in re.finditer(
            rf'{version_key}:\s*\n((?:\s+-\s*["\']?[\d][^\n]*\n?)+)', text
        ):
            versions_block = m.group(1)
            versions = re.findall(r'-\s*["\']?([\d][^\s"\']*)["\']?', versions_block)
            if versions:
                all_versions = ", ".join(versions)
                highest = max(versions, key=lambda v: [int(x) for x in v.split(".")[:3] if x.isdigit()])
                sources.append(VersionSource(
                    source_file=filename,
                    language=language,
                    raw_value=f"[{all_versions}]",
                    normalized=highest,
                    is_range=True,
                    emoji="⚙️",
                ))

    return sources


def _get_version_key(action_key: str) -> str:
    """Get the version input key for a GitHub Actions setup action."""
    key_map = {
        "setup-python": "python-version",
        "setup-node": "node-version",
        "setup-go": "go-version",
        "setup-java": "java-version",
        "setup-dotnet": "dotnet-version",
        "setup-ruby": "ruby-version",
        "setup-elixir": "elixir-version",
        "setup-haskell": "ghc-version",
        "setup-swift": "swift-version",
        "setup-flutter": "flutter-version",
    }
    return key_map.get(action_key, f"{action_key.replace('setup-', '')}-version")


def _extract_matrix_versions(text: str, matrix_ref: str) -> list:
    """Extract version list from a matrix strategy definition."""
    # e.g. ${{ matrix.python-version }} → look for python-version: [3.10, 3.11, 3.12]
    m = re.search(r'matrix\.([\w-]+)', matrix_ref)
    if not m:
        return []

    var_name = m.group(1)

    # Array format: python-version: [3.10, 3.11, 3.12]
    m = re.search(
        rf'{re.escape(var_name)}:\s*\[([^\]]+)\]', text
    )
    if m:
        raw_list = m.group(1)
        versions = [v.strip().strip("'\"") for v in raw_list.split(",")]
        return [v for v in versions if v and re.match(r'\d', v)]

    # YAML list format:
    # python-version:
    #   - "3.10"
    #   - "3.11"
    m = re.search(
        rf'{re.escape(var_name)}:\s*\n((?:\s+-\s*["\']?[\d][^\n]*\n?)+)', text
    )
    if m:
        return re.findall(r'-\s*["\']?([\d][^\s"\']*)["\']?', m.group(1))

    return []


# ── GitLab CI Parser ──────────────────────────────────

def _parse_gitlab_ci(text: str) -> list[VersionSource]:
    """Extract versions from .gitlab-ci.yml image directives."""
    sources: list[VersionSource] = []

    # Global image: python:3.11
    for m in re.finditer(r'image:\s*["\']?(\S+?)["\']?\s*$', text, re.MULTILINE):
        image = m.group(1)
        source = _parse_ci_image(image, ".gitlab-ci.yml")
        if source:
            sources.append(source)

    return sources


# ── Travis CI Parser ──────────────────────────────────

def _parse_travis_ci(text: str) -> list[VersionSource]:
    """Extract versions from .travis.yml."""
    sources: list[VersionSource] = []

    # language: python
    lang_m = re.search(r'^language:\s*(\w+)', text, re.MULTILINE)
    if not lang_m:
        return sources

    lang = lang_m.group(1).lower()
    lang_display = {
        "python": "Python",
        "node_js": "Node.js",
        "go": "Go",
        "ruby": "Ruby",
        "java": "Java",
        "rust": "Rust",
    }.get(lang)

    if not lang_display:
        return sources

    # Version list (python: or node_js: etc.)
    key = lang if lang != "node_js" else "node_js"
    m = re.search(rf'^{key}:\s*\n((?:\s+-\s*["\']?[\d][^\n]*\n?)+)', text, re.MULTILINE)
    if m:
        versions = re.findall(r'-\s*["\']?([\d][^\s"\']*)["\']?', m.group(1))
        if versions:
            all_v = ", ".join(versions)
            highest = max(versions, key=lambda v: [int(x) for x in v.split(".")[:3] if x.isdigit()])
            sources.append(VersionSource(
                source_file=".travis.yml",
                language=lang_display,
                raw_value=f"[{all_v}]",
                normalized=highest,
                is_range=True,
                emoji="⚙️",
            ))

    return sources


# ── CircleCI Parser ───────────────────────────────────

def _parse_circleci(text: str) -> list[VersionSource]:
    """Extract versions from .circleci/config.yml docker images."""
    sources: list[VersionSource] = []

    for m in re.finditer(r'-\s*image:\s*["\']?(\S+?)["\']?\s*$', text, re.MULTILINE):
        image = m.group(1)
        source = _parse_ci_image(image, ".circleci/config.yml")
        if source:
            sources.append(source)

    return sources


# ── Shared helper ──────────────────────────────────────

def _parse_ci_image(image_ref: str, filename: str) -> VersionSource | None:
    """Parse a CI docker image reference into a VersionSource."""
    # Known image prefixes
    image_lang_map = {
        "python": "Python",
        "node": "Node.js",
        "golang": "Go",
        "ruby": "Ruby",
        "openjdk": "Java",
        "rust": "Rust",
        "elixir": "Elixir",
        "php": "PHP",
    }

    base = image_ref.split(":")[0].split("/")[-1].lower()
    language = image_lang_map.get(base)

    if not language or ":" not in image_ref:
        return None

    tag = image_ref.split(":")[-1]
    vm = re.match(r'(\d+(?:\.\d+)*)', tag)
    if not vm:
        return None

    return VersionSource(
        source_file=filename,
        language=language,
        raw_value=image_ref,
        normalized=vm.group(1),
        emoji="⚙️",
    )
