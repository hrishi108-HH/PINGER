"""Go ecosystem parser.

Detects Go versions and dependencies from:
    - go.mod (go directive + require block)
    - go.work (workspace Go version)
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency, DependencyScope, DependencyEcosystem


class GoParser:
    """Parser for the Go ecosystem."""

    name = "Go"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── go.mod ─────────────────────────────────
        gomod = repo_path / "go.mod"
        if gomod.exists():
            try:
                text = gomod.read_text()

                # go directive: "go 1.21" or "go 1.21.5"
                m = re.search(r'^go\s+(\d[\d.]+)', text, re.MULTILINE)
                if m:
                    sources.append(VersionSource(
                        source_file="go.mod",
                        language="Go",
                        raw_value=m.group(1),
                        normalized=m.group(1),
                        emoji="🐹",
                    ))

                # toolchain directive (Go 1.21+): "toolchain go1.21.5"
                m = re.search(r'^toolchain\s+go(\d[\d.]+)', text, re.MULTILINE)
                if m:
                    sources.append(VersionSource(
                        source_file="go.mod (toolchain)",
                        language="Go",
                        raw_value=f"go{m.group(1)}",
                        normalized=m.group(1),
                        emoji="🐹",
                    ))
            except Exception:
                pass

        # ── go.work (workspace mode) ───────────────
        gowork = repo_path / "go.work"
        if gowork.exists():
            try:
                text = gowork.read_text()
                m = re.search(r'^go\s+(\d[\d.]+)', text, re.MULTILINE)
                if m:
                    sources.append(VersionSource(
                        source_file="go.work",
                        language="Go",
                        raw_value=m.group(1),
                        normalized=m.group(1),
                        emoji="🐹",
                    ))
            except Exception:
                pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        deps: list[Dependency] = []

        gomod = repo_path / "go.mod"
        if not gomod.exists():
            return deps

        try:
            text = gomod.read_text()
        except Exception:
            return deps

        # Parse require block
        # Single-line: require github.com/pkg/errors v0.9.1
        for m in re.finditer(r'^require\s+(\S+)\s+(\S+)\s*$', text, re.MULTILINE):
            if not m.group(1).startswith("("):
                deps.append(_make_go_dep(m.group(1), m.group(2), "go.mod"))

        # Multi-line require block
        for block_match in re.finditer(r'require\s*\((.*?)\)', text, re.DOTALL):
            block = block_match.group(1)
            for line in block.splitlines():
                line = line.strip()
                if not line or line.startswith("//"):
                    continue
                parts = line.split()
                if len(parts) >= 2:
                    module = parts[0]
                    version = parts[1]
                    # Skip indirect dependencies (have // indirect comment)
                    is_indirect = "// indirect" in line
                    deps.append(Dependency(
                        name=module,
                        version_spec=version,
                        scope=DependencyScope.RUNTIME if not is_indirect else DependencyScope.OPTIONAL,
                        ecosystem=DependencyEcosystem.GO,
                        source_file="go.mod",
                        is_pinned=True,  # Go always pins
                    ))

        return deps


def _make_go_dep(module: str, version: str, source: str) -> Dependency:
    """Create a Go module Dependency."""
    return Dependency(
        name=module,
        version_spec=version,
        scope=DependencyScope.RUNTIME,
        ecosystem=DependencyEcosystem.GO,
        source_file=source,
        is_pinned=True,
    )
