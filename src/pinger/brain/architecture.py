"""Architecture pattern detector.

Analyzes the repository structure, framework signals, and directory patterns
to detect the architecture pattern (MVC, API server, CLI tool, library, etc.)
and identify key frameworks/technologies.
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.analysis import (
    ArchitecturePattern,
    ArchitectureReport,
    FrameworkSignal,
)
from pinger.models.repo import FileManifest


# ── Framework Detection Rules ──────────────────────────
# Each rule: (framework_name, category, detection_patterns, emoji)
# detection_patterns: list of (file_glob_or_name, content_regex_or_None)
FRAMEWORK_RULES: list[tuple[str, str, list[tuple[str, str | None]], str]] = [
    # Python Web
    ("FastAPI", "web", [("requirements*.txt", r"fastapi"), ("pyproject.toml", r"fastapi"), ("*.py", r"from fastapi import|from fastapi ")], "⚡"),
    ("Django", "web", [("requirements*.txt", r"django\b"), ("pyproject.toml", r"django\b"), ("manage.py", None), ("*/settings.py", None)], "🎸"),
    ("Flask", "web", [("requirements*.txt", r"flask\b"), ("pyproject.toml", r"flask\b"), ("*.py", r"from flask import")], "🧪"),
    ("Starlette", "web", [("pyproject.toml", r"starlette"), ("*.py", r"from starlette")], "⭐"),
    ("Tornado", "web", [("pyproject.toml", r"tornado"), ("*.py", r"tornado\.web")], "🌪️"),

    # JS/TS Web
    ("Next.js", "web", [("package.json", r'"next"'), ("next.config.*", None)], "▲"),
    ("React", "web", [("package.json", r'"react"'), ("*.tsx", r"from ['\"]react['\"]")], "⚛️"),
    ("Vue.js", "web", [("package.json", r'"vue"'), ("*.vue", None)], "💚"),
    ("Svelte", "web", [("package.json", r'"svelte"'), ("*.svelte", None)], "🔥"),
    ("Angular", "web", [("package.json", r'"@angular/core"'), ("angular.json", None)], "🅰️"),
    ("Express", "web", [("package.json", r'"express"')], "🚂"),
    ("Nest.js", "web", [("package.json", r'"@nestjs/core"')], "🐈"),
    ("Hono", "web", [("package.json", r'"hono"')], "🔥"),
    ("Fastify", "web", [("package.json", r'"fastify"')], "⚡"),

    # Go Web
    ("Gin", "web", [("go.mod", r"github\.com/gin-gonic/gin")], "🍸"),
    ("Echo", "web", [("go.mod", r"github\.com/labstack/echo")], "📢"),
    ("Fiber", "web", [("go.mod", r"github\.com/gofiber/fiber")], "⚡"),
    ("Chi", "web", [("go.mod", r"github\.com/go-chi/chi")], "🐿️"),

    # Rust Web
    ("Actix-web", "web", [("Cargo.toml", r"actix-web")], "🎭"),
    ("Axum", "web", [("Cargo.toml", r"axum")], "🪓"),
    ("Rocket", "web", [("Cargo.toml", r"rocket")], "🚀"),

    # ORM / Database
    ("SQLAlchemy", "orm", [("*.py", r"from sqlalchemy|import sqlalchemy"), ("pyproject.toml", r"sqlalchemy")], "🗄️"),
    ("Prisma", "orm", [("schema.prisma", None), ("package.json", r'"prisma"')], "🔷"),
    ("TypeORM", "orm", [("package.json", r'"typeorm"')], "🗃️"),
    ("Drizzle", "orm", [("package.json", r'"drizzle-orm"')], "💧"),
    ("GORM", "orm", [("go.mod", r"gorm\.io/gorm")], "🗄️"),
    ("Diesel", "orm", [("Cargo.toml", r"diesel")], "⛽"),

    # Testing
    ("pytest", "test", [("pyproject.toml", r"pytest"), ("conftest.py", None)], "🧪"),
    ("Jest", "test", [("package.json", r'"jest"'), ("jest.config.*", None)], "🃏"),
    ("Vitest", "test", [("package.json", r'"vitest"')], "⚡"),
    ("Mocha", "test", [("package.json", r'"mocha"')], "☕"),
    ("Go testing", "test", [("*_test.go", None)], "🧪"),

    # Build tools
    ("Webpack", "build", [("webpack.config.*", None), ("package.json", r'"webpack"')], "📦"),
    ("Vite", "build", [("vite.config.*", None), ("package.json", r'"vite"')], "⚡"),
    ("Turbopack", "build", [("package.json", r'"turbo"')], "🏎️"),
    ("esbuild", "build", [("package.json", r'"esbuild"')], "📦"),

    # DevOps
    ("Docker", "devops", [("Dockerfile", None), ("docker-compose.yml", None), ("compose.yml", None)], "🐳"),
    ("Kubernetes", "devops", [("*.yaml", r"kind:\s*(?:Deployment|Service|Pod|StatefulSet)"), ("k8s/", None), ("kustomization.yaml", None)], "☸️"),
    ("Terraform", "devops", [("*.tf", None), ("main.tf", None)], "🏗️"),
    ("GitHub Actions", "ci", [(".github/workflows/*.yml", None)], "⚙️"),
    ("GitLab CI", "ci", [(".gitlab-ci.yml", None)], "🦊"),

    # CLI
    ("Click", "cli", [("pyproject.toml", r"click"), ("*.py", r"import click|from click")], "🖱️"),
    ("Typer", "cli", [("pyproject.toml", r"typer"), ("*.py", r"import typer")], "⌨️"),
    ("Cobra", "cli", [("go.mod", r"github\.com/spf13/cobra")], "🐍"),
    ("Clap", "cli", [("Cargo.toml", r"clap")], "👏"),
    ("Commander", "cli", [("package.json", r'"commander"')], "🎖️"),
]


def detect_architecture(repo_path: Path, manifest: FileManifest) -> ArchitectureReport:
    """Analyze repository and detect architecture pattern + frameworks."""

    # ── Step 1: Detect frameworks ──────────────────
    frameworks = _detect_frameworks(repo_path, manifest)

    # ── Step 2: Detect structural signals ──────────
    has_tests = _has_directory(manifest, {"tests", "test", "spec", "__tests__", "specs"})
    has_docs = _has_directory(manifest, {"docs", "doc", "documentation", "wiki"})
    has_ci = (repo_path / ".github" / "workflows").is_dir() or (repo_path / ".gitlab-ci.yml").exists() or (repo_path / ".circleci").is_dir()
    has_docker = (repo_path / "Dockerfile").exists() or (repo_path / "docker-compose.yml").exists() or (repo_path / "compose.yml").exists()
    has_api_spec = any(
        f.name.lower() in ("openapi.json", "openapi.yaml", "openapi.yml", "swagger.json", "swagger.yaml", "schema.graphql")
        for f in manifest.files
    )

    # Find entry points
    entry_points = _detect_entry_points(manifest)

    # ── Step 3: Determine architecture pattern ─────
    pattern, confidence, description = _classify_architecture(
        frameworks, manifest, entry_points,
        has_tests=has_tests, has_docker=has_docker, has_api_spec=has_api_spec,
    )

    # ── Step 4: Build layer summary ────────────────
    layers = _detect_layers(frameworks, manifest)
    layer_summary = " + ".join(layers) if layers else ""

    return ArchitectureReport(
        pattern=pattern,
        confidence=confidence,
        description=description,
        frameworks=frameworks,
        entry_points=entry_points,
        has_tests=has_tests,
        has_docs=has_docs,
        has_ci=has_ci,
        has_docker=has_docker,
        has_api_spec=has_api_spec,
        layer_summary=layer_summary,
    )


def _detect_frameworks(repo_path: Path, manifest: FileManifest) -> list[FrameworkSignal]:
    """Detect frameworks by checking files against detection rules."""
    detected: list[FrameworkSignal] = []
    seen: set[str] = set()

    # Build quick lookup for file existence
    file_set = set(f.name for f in manifest.files)
    file_paths = set(f.path for f in manifest.files)

    for fw_name, category, patterns, emoji in FRAMEWORK_RULES:
        if fw_name in seen:
            continue

        for file_pattern, content_regex in patterns:
            matched = False

            # Check for directory-style patterns
            if "/" in file_pattern:
                # Check if any file path matches
                if any(p for p in file_paths if _glob_match(p, file_pattern)):
                    if content_regex is None:
                        matched = True
                    else:
                        # Would need to read files — skip for now
                        matched = True
            elif "*" in file_pattern:
                # Glob pattern — check extensions
                ext = file_pattern.replace("*", "")
                matching_files = [f for f in manifest.files if f.name.endswith(ext)]
                if matching_files and content_regex:
                    # Check content of first few matching files
                    for mf in matching_files[:5]:
                        fp = repo_path / mf.path
                        if fp.exists():
                            try:
                                text = fp.read_text(errors="ignore")[:10_000]
                                if re.search(content_regex, text):
                                    matched = True
                                    break
                            except OSError:
                                pass
                elif matching_files:
                    matched = True
            else:
                # Exact filename match
                if file_pattern in file_set:
                    if content_regex is None:
                        matched = True
                    else:
                        # Find and check content
                        for f in manifest.files:
                            if f.name == file_pattern:
                                fp = repo_path / f.path
                                if fp.exists():
                                    try:
                                        text = fp.read_text(errors="ignore")[:10_000]
                                        if re.search(content_regex, text):
                                            matched = True
                                            break
                                    except OSError:
                                        pass

            if matched:
                seen.add(fw_name)
                source = file_pattern if "/" not in file_pattern else file_pattern.split("/")[0]
                detected.append(FrameworkSignal(
                    name=fw_name,
                    category=category,
                    confidence=0.9,
                    source_file=source,
                    emoji=emoji,
                ))
                break

    return detected


def _detect_entry_points(manifest: FileManifest) -> list[str]:
    """Detect likely entry point files."""
    entry_names = {
        "main.py", "app.py", "server.py", "index.py", "run.py", "manage.py",
        "__main__.py", "cli.py", "wsgi.py", "asgi.py",
        "index.js", "index.ts", "server.js", "server.ts", "app.js", "app.ts",
        "main.js", "main.ts",
        "main.go", "cmd/main.go",
        "main.rs", "lib.rs",
        "Program.cs", "Startup.cs",
    }
    found = []
    for f in manifest.files:
        if f.name in entry_names:
            found.append(f.path)
    return sorted(found)[:10]


def _classify_architecture(
    frameworks: list[FrameworkSignal],
    manifest: FileManifest,
    entry_points: list[str],
    *,
    has_tests: bool,
    has_docker: bool,
    has_api_spec: bool,
) -> tuple[ArchitecturePattern, float, str]:
    """Classify the architecture pattern from signals."""
    fw_names = {f.name.lower() for f in frameworks}
    fw_categories = {f.category for f in frameworks}
    top_level = set(manifest.top_level_dirs)
    primary_lang = manifest.primary_language.lower()

    # ── Check for known patterns ───────────────────

    frontend_fws = {"react", "vue.js", "svelte", "angular", "next.js"}
    backend_fws = {"fastapi", "django", "flask", "express", "nest.js", "gin", "echo", "actix-web", "axum", "hono", "fastify", "fiber", "rocket", "chi"}

    has_frontend = bool(fw_names & frontend_fws)
    has_backend = bool(fw_names & backend_fws)

    # ── Library / Package (check FIRST — a project that IS a framework
    #    is itself a library, not an "API Server") ──
    is_lib = _is_library(manifest, entry_points, top_level)
    if is_lib:
        # Extra confidence: if the repo name matches a detected framework
        # (e.g. flask repo detecting Flask framework) it's definitely a library
        repo_name = manifest.primary_language  # fallback
        return (
            ArchitecturePattern.LIBRARY,
            0.9 if is_lib else 0.8,
            "Library or package designed for code reuse",
        )

    # Full-Stack: has both frontend and backend frameworks
    if has_frontend and has_backend:
        return (
            ArchitecturePattern.FULL_STACK,
            0.9,
            "Full-stack application with separate frontend and backend",
        )

    # MVC (Django has models/views pattern)
    if "django" in fw_names:
        return (
            ArchitecturePattern.MVC,
            0.85,
            "Django MVC (Model-View-Template) architecture",
        )

    # API Server
    if has_backend and has_api_spec:
        return (
            ArchitecturePattern.API_SERVER,
            0.9,
            "API server with documented endpoints",
        )
    if has_backend and not has_frontend:
        return (
            ArchitecturePattern.API_SERVER,
            0.8,
            "Backend API server",
        )

    # CLI Tool
    if "cli" in fw_categories or any("cli" in ep for ep in entry_points):
        return (
            ArchitecturePattern.CLI_TOOL,
            0.85,
            "Command-line interface tool",
        )

    # Data Pipeline / ML
    if any(d in top_level for d in ("notebooks", "data", "pipelines", "models")):
        if primary_lang == "python":
            return (
                ArchitecturePattern.DATA_PIPELINE if "data" in top_level or "pipelines" in top_level
                else ArchitecturePattern.ML_PROJECT,
                0.7,
                "Data/ML project with notebooks and data directories",
            )

    # Static Site
    if has_frontend and not has_backend:
        return (
            ArchitecturePattern.STATIC_SITE,
            0.7,
            "Frontend static site or single-page application",
        )

    # Microservice (Docker + small codebase)
    if has_docker and manifest.total_files < 50:
        return (
            ArchitecturePattern.MICROSERVICE,
            0.6,
            "Small containerized service (possibly part of a microservices architecture)",
        )

    # Monolith (large codebase, no clear separation)
    if manifest.total_files > 200:
        return (
            ArchitecturePattern.MONOLITH,
            0.5,
            "Large monolithic application",
        )

    return (ArchitecturePattern.UNKNOWN, 0.3, "Architecture pattern could not be confidently determined")


def _is_library(manifest: FileManifest, entry_points: list[str], top_level: set[str]) -> bool:
    """Heuristic: check if repo looks like a library/package."""
    signals = 0
    file_names = {f.name for f in manifest.files if "/" not in f.path}

    # Has src/ or lib/ directory
    if "src" in top_level or "lib" in top_level:
        signals += 1
    # Has tests
    if any(d in top_level for d in ("tests", "test", "spec", "__tests__")):
        signals += 1
    # Has publishing config at root (strong library signal)
    publish_files = {"pyproject.toml", "setup.py", "setup.cfg", "Cargo.toml"}
    if file_names & publish_files:
        signals += 1
    # package.json with "main" or "exports" field = npm library
    if "package.json" in file_names:
        # All npm packages have package.json — it's a library if it has
        # no app-style entry points at root
        app_js_entries = {"app.js", "server.js", "app.ts", "server.ts"}
        if not (file_names & app_js_entries):
            signals += 1
    # Does NOT have typical app entry points at root level
    app_entries = {"app.py", "server.py", "manage.py", "app.js", "server.js", "app.ts", "server.ts", "main.go"}
    if not (file_names & app_entries):
        signals += 1
    # Has docs / documentation directory
    if any(d in top_level for d in ("docs", "doc", "documentation")):
        signals += 1
    # Has examples directory (very common for libraries)
    if any(d in top_level for d in ("examples", "example", "samples")):
        signals += 1
    # Has a source directory with __init__.py (Python package)
    if any(f.name == "__init__.py" and f.path.count("/") <= 2 for f in manifest.files):
        signals += 1
    return signals >= 3


def _detect_layers(frameworks: list[FrameworkSignal], manifest: FileManifest) -> list[str]:
    """Detect architectural layers present."""
    layers = []
    categories = {f.category for f in frameworks}

    fw_names = {f.name.lower() for f in frameworks}
    frontend_fws = {"react", "vue.js", "svelte", "angular", "next.js"}
    backend_fws = {"fastapi", "django", "flask", "express", "nest.js", "gin", "echo", "actix-web", "axum", "hono", "fastify"}
    db_fws = {"sqlalchemy", "prisma", "typeorm", "drizzle", "gorm", "diesel"}

    if fw_names & frontend_fws:
        layers.append("Frontend")
    if fw_names & backend_fws:
        layers.append("Backend")
    if fw_names & db_fws:
        layers.append("Database")
    if "ci" in categories or "devops" in categories:
        layers.append("DevOps")

    return layers


def _has_directory(manifest: FileManifest, names: set[str]) -> bool:
    """Check if any of the given directory names exist in top-level dirs."""
    return bool(set(manifest.top_level_dirs) & names)


def _glob_match(path: str, pattern: str) -> bool:
    """Simple glob match (supports * at start)."""
    if pattern.startswith("*"):
        return path.endswith(pattern[1:])
    return path.startswith(pattern.rstrip("*"))
