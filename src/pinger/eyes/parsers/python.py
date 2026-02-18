"""Python ecosystem parser.

Detects Python versions and dependencies from:
    - pyproject.toml (PEP 621 / Poetry / Flit / Hatch)
    - setup.py / setup.cfg
    - requirements.txt / requirements-*.txt
    - Pipfile / Pipfile.lock
    - .python-version
    - tox.ini
    - runtime.txt (Heroku)
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency, DependencyScope, DependencyEcosystem


class PythonParser:
    """Parser for the Python ecosystem."""

    name = "Python"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── .python-version ────────────────────────
        pv = repo_path / ".python-version"
        if pv.exists():
            try:
                raw = pv.read_text().strip().splitlines()[0].strip()
                if raw and not raw.startswith("#"):
                    sources.append(VersionSource(
                        source_file=".python-version",
                        language="Python",
                        raw_value=raw,
                        normalized=_normalize_py_version(raw),
                        emoji="🐍",
                    ))
            except Exception:
                pass

        # ── pyproject.toml ─────────────────────────
        pp = repo_path / "pyproject.toml"
        if pp.exists():
            try:
                text = pp.read_text()
                sources.extend(_parse_pyproject_versions(text))
            except Exception:
                pass

        # ── setup.py ───────────────────────────────
        sp = repo_path / "setup.py"
        if sp.exists():
            try:
                text = sp.read_text()
                sources.extend(_parse_setup_py_versions(text))
            except Exception:
                pass

        # ── setup.cfg ──────────────────────────────
        sc = repo_path / "setup.cfg"
        if sc.exists():
            try:
                text = sc.read_text()
                sources.extend(_parse_setup_cfg_versions(text))
            except Exception:
                pass

        # ── Pipfile ────────────────────────────────
        pf = repo_path / "Pipfile"
        if pf.exists():
            try:
                text = pf.read_text()
                m = re.search(r'python_version\s*=\s*["\'](\d[\d.]*)', text)
                if m:
                    sources.append(VersionSource(
                        source_file="Pipfile",
                        language="Python",
                        raw_value=m.group(1),
                        normalized=m.group(1),
                        emoji="🐍",
                    ))
            except Exception:
                pass

        # ── tox.ini ────────────────────────────────
        tox = repo_path / "tox.ini"
        if tox.exists():
            try:
                text = tox.read_text()
                # e.g. envlist = py38,py39,py310,py311
                m = re.search(r'envlist\s*=\s*(.+)', text)
                if m:
                    envs = m.group(1)
                    py_versions = re.findall(r'py(\d)(\d+)', envs)
                    if py_versions:
                        versions_str = ", ".join(f"{a}.{b}" for a, b in py_versions)
                        # Use the highest as normalized
                        highest = max(py_versions, key=lambda x: (int(x[0]), int(x[1])))
                        sources.append(VersionSource(
                            source_file="tox.ini",
                            language="Python",
                            raw_value=f"py{{{envs.strip()}}}",
                            normalized=f"{highest[0]}.{highest[1]}",
                            is_range=True,
                            emoji="🐍",
                        ))
            except Exception:
                pass

        # ── runtime.txt (Heroku) ───────────────────
        rt = repo_path / "runtime.txt"
        if rt.exists():
            try:
                raw = rt.read_text().strip()
                m = re.match(r'python-(\d[\d.]*)', raw)
                if m:
                    sources.append(VersionSource(
                        source_file="runtime.txt",
                        language="Python",
                        raw_value=raw,
                        normalized=m.group(1),
                        emoji="🐍",
                    ))
            except Exception:
                pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        deps: list[Dependency] = []

        # ── pyproject.toml ─────────────────────────
        pp = repo_path / "pyproject.toml"
        if pp.exists():
            try:
                text = pp.read_text()
                deps.extend(_parse_pyproject_deps(text))
            except Exception:
                pass

        # ── requirements.txt and variants ──────────
        for req_file in sorted(repo_path.glob("requirements*.txt")):
            try:
                text = req_file.read_text()
                is_dev = any(k in req_file.name.lower() for k in ("dev", "test", "lint", "ci"))
                scope = DependencyScope.DEVELOPMENT if is_dev else DependencyScope.RUNTIME
                deps.extend(_parse_requirements_txt(text, req_file.name, scope))
            except Exception:
                pass

        # ── setup.py ───────────────────────────────
        sp = repo_path / "setup.py"
        if sp.exists() and not pp.exists():  # only if no pyproject.toml
            try:
                text = sp.read_text()
                deps.extend(_parse_setup_py_deps(text))
            except Exception:
                pass

        # ── Pipfile ────────────────────────────────
        pf = repo_path / "Pipfile"
        if pf.exists():
            try:
                text = pf.read_text()
                deps.extend(_parse_pipfile_deps(text))
            except Exception:
                pass

        return deps


# ── Internal helpers ───────────────────────────────────

def _normalize_py_version(raw: str) -> str:
    """Normalize a Python version string."""
    raw = raw.strip()
    # Strip prefix
    raw = re.sub(r'^(python-?|cpython-?|pypy-?)', '', raw, flags=re.IGNORECASE)
    # Strip comparison operators for normalization
    raw = re.sub(r'^[><=!~]+', '', raw)
    # Take first version if comma-separated range
    if "," in raw:
        raw = raw.split(",")[0].strip()
        raw = re.sub(r'^[><=!~]+', '', raw)
    return raw.strip()


def _parse_pyproject_versions(text: str) -> list[VersionSource]:
    """Extract Python version from pyproject.toml."""
    sources: list[VersionSource] = []

    # PEP 621: requires-python = ">=3.8"
    m = re.search(r'requires-python\s*=\s*"([^"]+)"', text)
    if m:
        raw = m.group(1)
        sources.append(VersionSource(
            source_file="pyproject.toml",
            language="Python",
            raw_value=raw,
            normalized=_normalize_py_version(raw),
            is_range=">" in raw or "<" in raw or "~" in raw,
            emoji="🐍",
        ))

    # Poetry: [tool.poetry.dependencies] python = "^3.8"
    m = re.search(r'\[tool\.poetry\.dependencies\].*?python\s*=\s*"([^"]+)"', text, re.DOTALL)
    if m and not sources:
        raw = m.group(1)
        sources.append(VersionSource(
            source_file="pyproject.toml (Poetry)",
            language="Python",
            raw_value=raw,
            normalized=_normalize_py_version(raw),
            is_range="^" in raw or "~" in raw or ">" in raw,
            emoji="🐍",
        ))

    return sources


def _parse_setup_py_versions(text: str) -> list[VersionSource]:
    """Extract Python version from setup.py."""
    sources: list[VersionSource] = []
    m = re.search(r'python_requires\s*=\s*["\']([^"\']+)["\']', text)
    if m:
        raw = m.group(1)
        sources.append(VersionSource(
            source_file="setup.py",
            language="Python",
            raw_value=raw,
            normalized=_normalize_py_version(raw),
            is_range=">" in raw or "<" in raw,
            emoji="🐍",
        ))
    return sources


def _parse_setup_cfg_versions(text: str) -> list[VersionSource]:
    """Extract Python version from setup.cfg."""
    sources: list[VersionSource] = []
    m = re.search(r'python_requires\s*=\s*(.+)', text)
    if m:
        raw = m.group(1).strip()
        sources.append(VersionSource(
            source_file="setup.cfg",
            language="Python",
            raw_value=raw,
            normalized=_normalize_py_version(raw),
            is_range=">" in raw or "<" in raw,
            emoji="🐍",
        ))
    return sources


def _parse_pyproject_deps(text: str) -> list[Dependency]:
    """Extract dependencies from pyproject.toml."""
    deps: list[Dependency] = []

    # PEP 621: dependencies = ["click>=8.0", "rich"]
    m = re.search(r'\bdependencies\s*=\s*\[(.*?)\]', text, re.DOTALL)
    if m:
        block = m.group(1)
        for dep_str in re.findall(r'"([^"]+)"', block):
            dep = _parse_dep_string(dep_str, "pyproject.toml", DependencyScope.RUNTIME)
            if dep:
                deps.append(dep)

    # PEP 621: [project.optional-dependencies] dev = [...]
    for opt_match in re.finditer(
        r'\[project\.optional-dependencies\].*?(\w+)\s*=\s*\[(.*?)\]', text, re.DOTALL
    ):
        group_name = opt_match.group(1)
        block = opt_match.group(2)
        scope = DependencyScope.DEVELOPMENT if group_name in ("dev", "test", "lint", "ci", "docs") else DependencyScope.OPTIONAL
        for dep_str in re.findall(r'"([^"]+)"', block):
            dep = _parse_dep_string(dep_str, f"pyproject.toml [{group_name}]", scope)
            if dep:
                deps.append(dep)

    # Poetry: [tool.poetry.dependencies]
    poetry_deps = re.search(
        r'\[tool\.poetry\.dependencies\](.*?)(?:\[|$)', text, re.DOTALL
    )
    if poetry_deps and not deps:  # Only if PEP 621 didn't yield results
        block = poetry_deps.group(1)
        for line in block.splitlines():
            line = line.strip()
            if "=" in line and not line.startswith("[") and not line.startswith("#"):
                m = re.match(r'(\w[\w-]*)\s*=\s*(?:"([^"]+)"|{.*?version\s*=\s*"([^"]+)")', line)
                if m:
                    name = m.group(1)
                    version = m.group(2) or m.group(3) or "*"
                    if name.lower() != "python":
                        deps.append(Dependency(
                            name=name,
                            version_spec=version,
                            scope=DependencyScope.RUNTIME,
                            ecosystem=DependencyEcosystem.PYPI,
                            source_file="pyproject.toml (Poetry)",
                            is_pinned=bool(re.match(r'^\d+\.\d+', version)),
                        ))

    return deps


def _parse_dep_string(dep_str: str, source: str, scope: DependencyScope) -> Dependency | None:
    """Parse a PEP 508 dependency string like 'click>=8.0,<9.0' or 'httpx[http2]>=0.24'."""
    dep_str = dep_str.strip()
    if not dep_str or dep_str.startswith("#"):
        return None

    # Strip environment markers (e.g. ; python_version >= "3.8")
    dep_str = dep_str.split(";")[0].strip()

    # Extract extras: httpx[http2] -> httpx, extras=[http2]
    extras: list[str] = []
    m = re.match(r'^([\w][\w.-]*)\[([^\]]+)\](.*)', dep_str)
    if m:
        name = m.group(1)
        extras = [e.strip() for e in m.group(2).split(",")]
        version_part = m.group(3).strip()
    else:
        m = re.match(r'^([\w][\w.-]*)(.*)', dep_str)
        if not m:
            return None
        name = m.group(1)
        version_part = m.group(2).strip()

    # Clean version spec
    version_spec = version_part if version_part else "*"
    is_pinned = bool(re.match(r'^==\d', version_spec))

    return Dependency(
        name=name,
        version_spec=version_spec,
        scope=scope,
        ecosystem=DependencyEcosystem.PYPI,
        source_file=source,
        is_pinned=is_pinned,
        extras=extras,
    )


def _parse_requirements_txt(
    text: str, filename: str, scope: DependencyScope
) -> list[Dependency]:
    """Parse requirements.txt format."""
    deps: list[Dependency] = []
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("-"):
            continue
        dep = _parse_dep_string(line, filename, scope)
        if dep:
            deps.append(dep)
    return deps


def _parse_setup_py_deps(text: str) -> list[Dependency]:
    """Extract install_requires from setup.py."""
    deps: list[Dependency] = []
    m = re.search(r'install_requires\s*=\s*\[(.*?)\]', text, re.DOTALL)
    if m:
        block = m.group(1)
        for dep_str in re.findall(r'["\']([^"\']+)["\']', block):
            dep = _parse_dep_string(dep_str, "setup.py", DependencyScope.RUNTIME)
            if dep:
                deps.append(dep)
    return deps


def _parse_pipfile_deps(text: str) -> list[Dependency]:
    """Extract dependencies from Pipfile."""
    deps: list[Dependency] = []

    # [packages] section
    pkg_section = re.search(r'\[packages\](.*?)(?:\[|$)', text, re.DOTALL)
    if pkg_section:
        for line in pkg_section.group(1).splitlines():
            line = line.strip()
            if "=" in line and not line.startswith("#"):
                m = re.match(r'(\w[\w-]*)\s*=\s*(?:"([^"]*)"|\*)', line)
                if m:
                    name = m.group(1)
                    version = m.group(2) if m.group(2) else "*"
                    deps.append(Dependency(
                        name=name,
                        version_spec=version,
                        scope=DependencyScope.RUNTIME,
                        ecosystem=DependencyEcosystem.PYPI,
                        source_file="Pipfile",
                    ))

    # [dev-packages] section
    dev_section = re.search(r'\[dev-packages\](.*?)(?:\[|$)', text, re.DOTALL)
    if dev_section:
        for line in dev_section.group(1).splitlines():
            line = line.strip()
            if "=" in line and not line.startswith("#"):
                m = re.match(r'(\w[\w-]*)\s*=\s*(?:"([^"]*)"|\*)', line)
                if m:
                    name = m.group(1)
                    version = m.group(2) if m.group(2) else "*"
                    deps.append(Dependency(
                        name=name,
                        version_spec=version,
                        scope=DependencyScope.DEVELOPMENT,
                        ecosystem=DependencyEcosystem.PYPI,
                        source_file="Pipfile",
                    ))

    return deps
