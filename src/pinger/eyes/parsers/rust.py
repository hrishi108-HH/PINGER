"""Rust ecosystem parser.

Detects Rust versions and dependencies from:
    - Cargo.toml (edition, rust-version MSRV, dependencies)
    - rust-toolchain.toml / rust-toolchain
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.version import VersionSource
from pinger.models.dependency import Dependency, DependencyScope, DependencyEcosystem


class RustParser:
    """Parser for the Rust ecosystem."""

    name = "Rust"

    def detect_versions(self, repo_path: Path) -> list[VersionSource]:
        sources: list[VersionSource] = []

        # ── Cargo.toml ─────────────────────────────
        cargo = repo_path / "Cargo.toml"
        if cargo.exists():
            try:
                text = cargo.read_text()

                # edition = "2021"
                m = re.search(r'edition\s*=\s*"(\d+)"', text)
                if m:
                    sources.append(VersionSource(
                        source_file="Cargo.toml",
                        language="Rust",
                        raw_value=f"edition {m.group(1)}",
                        normalized=_edition_to_rust_version(m.group(1)),
                        emoji="🦀",
                    ))

                # rust-version = "1.70.0" (MSRV)
                m = re.search(r'rust-version\s*=\s*"(\d[\d.]*)"', text)
                if m:
                    sources.append(VersionSource(
                        source_file="Cargo.toml (MSRV)",
                        language="Rust",
                        raw_value=m.group(1),
                        normalized=m.group(1),
                        emoji="🦀",
                    ))

            except Exception:
                pass

        # ── rust-toolchain.toml ────────────────────
        for toolchain_file in ("rust-toolchain.toml", "rust-toolchain"):
            tc = repo_path / toolchain_file
            if tc.exists():
                try:
                    text = tc.read_text()
                    # channel = "1.75.0" or channel = "nightly" or channel = "stable"
                    m = re.search(r'channel\s*=\s*"([^"]+)"', text)
                    if m:
                        raw = m.group(1)
                        sources.append(VersionSource(
                            source_file=toolchain_file,
                            language="Rust",
                            raw_value=raw,
                            normalized=raw if re.match(r'\d', raw) else raw,
                            emoji="🦀",
                        ))
                    elif re.match(r'\d[\d.]+', text.strip()):
                        # Plain version in rust-toolchain file
                        raw = text.strip()
                        sources.append(VersionSource(
                            source_file=toolchain_file,
                            language="Rust",
                            raw_value=raw,
                            normalized=raw,
                            emoji="🦀",
                        ))
                except Exception:
                    pass

        return sources

    def extract_dependencies(self, repo_path: Path) -> list[Dependency]:
        deps: list[Dependency] = []

        cargo = repo_path / "Cargo.toml"
        if not cargo.exists():
            return deps

        try:
            text = cargo.read_text()
        except Exception:
            return deps

        # ── [dependencies] ─────────────────────────
        deps.extend(_parse_cargo_section(text, "dependencies", DependencyScope.RUNTIME))

        # ── [dev-dependencies] ─────────────────────
        deps.extend(_parse_cargo_section(text, "dev-dependencies", DependencyScope.DEVELOPMENT))

        # ── [build-dependencies] ───────────────────
        deps.extend(_parse_cargo_section(text, "build-dependencies", DependencyScope.BUILD))

        return deps


# ── Helpers ────────────────────────────────────────────

def _edition_to_rust_version(edition: str) -> str:
    """Map Rust edition to minimum Rust version."""
    edition_map = {
        "2015": "1.0",
        "2018": "1.31",
        "2021": "1.56",
        "2024": "1.85",
    }
    return edition_map.get(edition, edition)


def _parse_cargo_section(
    text: str, section: str, scope: DependencyScope
) -> list[Dependency]:
    """Parse a [dependencies]-style section from Cargo.toml."""
    deps: list[Dependency] = []

    # Match the section header and content up to the next section
    pattern = rf'\[{re.escape(section)}\]\s*\n(.*?)(?=\n\[|\Z)'
    m = re.search(pattern, text, re.DOTALL)
    if not m:
        return deps

    block = m.group(1)

    for line in block.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("["):
            continue

        # Simple: serde = "1.0"
        simple = re.match(r'^([\w][\w-]*)\s*=\s*"([^"]*)"', line)
        if simple:
            name, version = simple.group(1), simple.group(2)
            deps.append(Dependency(
                name=name,
                version_spec=version,
                scope=scope,
                ecosystem=DependencyEcosystem.CARGO,
                source_file="Cargo.toml",
                is_pinned=bool(re.match(r'^\d+\.\d+\.\d+$', version)),
            ))
            continue

        # Table inline: serde = { version = "1.0", features = ["derive"] }
        table = re.match(r'^([\w][\w-]*)\s*=\s*\{(.*)\}', line)
        if table:
            name = table.group(1)
            attrs = table.group(2)
            vm = re.search(r'version\s*=\s*"([^"]*)"', attrs)
            version = vm.group(1) if vm else "*"
            deps.append(Dependency(
                name=name,
                version_spec=version,
                scope=scope,
                ecosystem=DependencyEcosystem.CARGO,
                source_file="Cargo.toml",
                is_pinned=bool(re.match(r'^\d+\.\d+\.\d+$', version)),
            ))

    return deps
