"""JavaScript / TypeScript / Node.js ecosystem parser.

Detects Node.js/runtime versions and dependencies from:
    - package.json (engines, dependencies, devDependencies, etc.)
    - .nvmrc / .node-version
    - tsconfig.json (TypeScript target)
    - .npmrc / .yarnrc.yml
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency, DependencyScope, DependencyEcosystem


class JavaScriptParser:
    """Parser for the JavaScript/Node.js ecosystem."""

    name = "JavaScript"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── .nvmrc ─────────────────────────────────
        nvmrc = repo_path / ".nvmrc"
        if nvmrc.exists():
            try:
                raw = nvmrc.read_text().strip().splitlines()[0].strip()
                if raw:
                    normalized = re.sub(r'^v', '', raw)
                    sources.append(VersionSource(
                        source_file=".nvmrc",
                        language="Node.js",
                        raw_value=raw,
                        normalized=normalized,
                        emoji="📦",
                    ))
            except Exception:
                pass

        # ── .node-version ──────────────────────────
        nv = repo_path / ".node-version"
        if nv.exists():
            try:
                raw = nv.read_text().strip().splitlines()[0].strip()
                if raw:
                    normalized = re.sub(r'^v', '', raw)
                    sources.append(VersionSource(
                        source_file=".node-version",
                        language="Node.js",
                        raw_value=raw,
                        normalized=normalized,
                        emoji="📦",
                    ))
            except Exception:
                pass

        # ── package.json engines ───────────────────
        pj = repo_path / "package.json"
        if pj.exists():
            try:
                data = json.loads(pj.read_text())
                engines = data.get("engines", {})

                if "node" in engines:
                    raw = engines["node"]
                    sources.append(VersionSource(
                        source_file="package.json",
                        language="Node.js",
                        raw_value=raw,
                        normalized=_normalize_semver_range(raw),
                        is_range=">" in raw or "<" in raw or "^" in raw or "~" in raw or "||" in raw,
                        emoji="📦",
                    ))

                if "npm" in engines:
                    raw = engines["npm"]
                    sources.append(VersionSource(
                        source_file="package.json",
                        language="npm",
                        raw_value=raw,
                        normalized=_normalize_semver_range(raw),
                        is_range=True,
                        emoji="📦",
                    ))

                # packageManager field (Corepack)
                pm = data.get("packageManager", "")
                if pm:
                    m = re.match(r'(pnpm|yarn|npm)@(\d[\d.]*)', pm)
                    if m:
                        sources.append(VersionSource(
                            source_file="package.json",
                            language=m.group(1),
                            raw_value=pm,
                            normalized=m.group(2),
                            emoji="📦",
                        ))

            except Exception:
                pass

        # ── tsconfig.json ──────────────────────────
        ts = repo_path / "tsconfig.json"
        if ts.exists():
            try:
                # tsconfig can have comments; strip them naively
                text = re.sub(r'//.*?$', '', ts.read_text(), flags=re.MULTILINE)
                text = re.sub(r'/\*.*?\*/', '', text, flags=re.DOTALL)
                data = json.loads(text)
                target = data.get("compilerOptions", {}).get("target", "")
                if target:
                    sources.append(VersionSource(
                        source_file="tsconfig.json",
                        language="TypeScript",
                        raw_value=f"target: {target}",
                        normalized=target,
                        emoji="💠",
                    ))
            except Exception:
                pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        deps: list[Dependency] = []

        pj = repo_path / "package.json"
        if not pj.exists():
            return deps

        try:
            data = json.loads(pj.read_text())
        except Exception:
            return deps

        # ── dependencies ───────────────────────────
        for name, version in data.get("dependencies", {}).items():
            deps.append(_make_npm_dep(name, version, DependencyScope.RUNTIME, "package.json"))

        # ── devDependencies ────────────────────────
        for name, version in data.get("devDependencies", {}).items():
            deps.append(_make_npm_dep(name, version, DependencyScope.DEVELOPMENT, "package.json"))

        # ── peerDependencies ───────────────────────
        for name, version in data.get("peerDependencies", {}).items():
            deps.append(_make_npm_dep(name, version, DependencyScope.PEER, "package.json"))

        # ── optionalDependencies ───────────────────
        for name, version in data.get("optionalDependencies", {}).items():
            deps.append(_make_npm_dep(name, version, DependencyScope.OPTIONAL, "package.json"))

        return deps


# ── Helpers ────────────────────────────────────────────

def _normalize_semver_range(raw: str) -> str:
    """Extract the version number from a semver range like >=18.0.0 or ^20.0."""
    raw = raw.strip()
    # Take first part if || separated
    if "||" in raw:
        raw = raw.split("||")[-1].strip()
    # Strip operators
    cleaned = re.sub(r'^[><=^~!]+\s*', '', raw)
    # Strip trailing .x or .*
    cleaned = re.sub(r'\.[xX*]$', '', cleaned)
    return cleaned if cleaned else raw


def _make_npm_dep(
    name: str, version: str, scope: DependencyScope, source: str
) -> Dependency:
    """Create an npm Dependency."""
    is_pinned = bool(re.match(r'^\d+\.\d+\.\d+$', version.strip()))
    return Dependency(
        name=name,
        version_spec=version,
        scope=scope,
        ecosystem=DependencyEcosystem.NPM,
        source_file=source,
        is_pinned=is_pinned,
    )
