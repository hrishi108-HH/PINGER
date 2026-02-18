"""Code quality heuristics.

Analyzes the repository for code quality signals:
    - Test presence and coverage
    - Linting / formatting configuration
    - Type checking configuration
    - Documentation ratio
    - File size analysis
    - Pre-commit hooks
    - Code of Conduct, Contributing guide
"""

from __future__ import annotations

from pathlib import Path

from pinger.models.analysis import QualityReport, QualitySignal
from pinger.models.repo import FileManifest


def analyze_quality(repo_path: Path, manifest: FileManifest) -> QualityReport:
    """Analyze code quality signals in the repository."""
    signals: list[QualitySignal] = []
    file_names = {f.name for f in manifest.files}
    file_paths = {f.path for f in manifest.files}
    top_dirs = set(manifest.top_level_dirs)

    # ── Test presence ──────────────────────────────
    has_tests = bool(top_dirs & {"tests", "test", "spec", "specs", "__tests__"})
    test_files = [f for f in manifest.files
                  if any(d in f.path.split("/") for d in ("tests", "test", "spec", "__tests__"))
                  or f.name.startswith("test_") or f.name.endswith("_test.py")
                  or f.name.endswith(".test.js") or f.name.endswith(".test.ts")
                  or f.name.endswith(".spec.js") or f.name.endswith(".spec.ts")]
    code_files = [f for f in manifest.files if not f.is_binary and not f.is_generated
                  and f.language not in ("Markdown", "Text", "Other", "JSON", "YAML", "TOML",
                                         "Git Config", "EditorConfig", "reStructuredText")]
    test_ratio = len(test_files) / max(len(code_files), 1)

    signals.append(QualitySignal(
        name="Test Suite",
        present=has_tests,
        description=f"{len(test_files)} test files ({test_ratio:.0%} ratio)" if has_tests else "No test directory found",
        impact="positive" if has_tests else "negative",
        emoji="🧪",
    ))

    # ── Linter config ──────────────────────────────
    linter_files = {".eslintrc", ".eslintrc.js", ".eslintrc.json", ".eslintrc.yml",
                    "eslint.config.js", "eslint.config.mjs",
                    ".flake8", ".pylintrc", ".rubocop.yml",
                    "biome.json", "biome.jsonc"}
    # Also check pyproject.toml for ruff/flake8
    has_linter = bool(file_names & linter_files)
    if not has_linter:
        pyproject = repo_path / "pyproject.toml"
        if pyproject.exists():
            try:
                text = pyproject.read_text()
                if "[tool.ruff]" in text or "[tool.flake8]" in text or "[tool.pylint]" in text:
                    has_linter = True
            except OSError:
                pass

    signals.append(QualitySignal(
        name="Linter",
        present=has_linter,
        description="Linting configuration detected" if has_linter else "No linter configuration found",
        impact="positive" if has_linter else "negative",
        emoji="🔍",
    ))

    # ── Formatter config ───────────────────────────
    formatter_files = {".prettierrc", ".prettierrc.json", ".prettierrc.yml", ".prettierrc.js",
                       "prettier.config.js", "prettier.config.mjs",
                       ".clang-format", "rustfmt.toml", ".editorconfig"}
    has_formatter = bool(file_names & formatter_files)
    if not has_formatter:
        pyproject = repo_path / "pyproject.toml"
        if pyproject.exists():
            try:
                text = pyproject.read_text()
                if "[tool.black]" in text or "[tool.ruff.format]" in text or "[tool.yapf]" in text:
                    has_formatter = True
            except OSError:
                pass

    signals.append(QualitySignal(
        name="Formatter",
        present=has_formatter,
        description="Code formatter configured" if has_formatter else "No formatter configuration",
        impact="positive" if has_formatter else "neutral",
        emoji="✨",
    ))

    # ── Type checking ──────────────────────────────
    type_check_files = {"tsconfig.json", "mypy.ini", ".mypy.ini", "pyrightconfig.json",
                        "py.typed"}
    has_type_checking = bool(file_names & type_check_files)
    if not has_type_checking:
        pyproject = repo_path / "pyproject.toml"
        if pyproject.exists():
            try:
                text = pyproject.read_text()
                if "[tool.mypy]" in text or "[tool.pyright]" in text or "[tool.pytype]" in text:
                    has_type_checking = True
            except OSError:
                pass

    signals.append(QualitySignal(
        name="Type Checking",
        present=has_type_checking,
        description="Type checking configured" if has_type_checking else "No type checking setup",
        impact="positive" if has_type_checking else "neutral",
        emoji="🔷",
    ))

    # ── Pre-commit hooks ───────────────────────────
    has_pre_commit = ".pre-commit-config.yaml" in file_names or (repo_path / ".husky").is_dir()
    signals.append(QualitySignal(
        name="Pre-commit Hooks",
        present=has_pre_commit,
        description="Pre-commit hooks configured" if has_pre_commit else "No pre-commit setup",
        impact="positive" if has_pre_commit else "neutral",
        emoji="🪝",
    ))

    # ── Documentation ──────────────────────────────
    has_docs = bool(top_dirs & {"docs", "doc", "documentation", "wiki"})
    doc_files = [f for f in manifest.files if f.language in ("Markdown", "reStructuredText", "AsciiDoc")]
    doc_ratio = len(doc_files) / max(len(manifest.files), 1)

    signals.append(QualitySignal(
        name="Documentation",
        present=has_docs,
        description=f"{len(doc_files)} doc files ({doc_ratio:.0%} ratio)" if doc_files else "No documentation directory",
        impact="positive" if has_docs else "neutral",
        emoji="📚",
    ))

    # ── README ─────────────────────────────────────
    has_readme = any(f.lower().startswith("readme") for f in file_names)
    signals.append(QualitySignal(
        name="README",
        present=has_readme,
        description="README file present" if has_readme else "No README found",
        impact="positive" if has_readme else "negative",
        emoji="📖",
    ))

    # ── License ────────────────────────────────────
    has_license = any(f.lower().startswith("license") or f.lower().startswith("licence") for f in file_names)
    signals.append(QualitySignal(
        name="License",
        present=has_license,
        description="License file present" if has_license else "No license file found",
        impact="positive" if has_license else "negative",
        emoji="⚖️",
    ))

    # ── Contributing guide ─────────────────────────
    has_contributing = any(f.lower().startswith("contributing") for f in file_names)
    signals.append(QualitySignal(
        name="Contributing Guide",
        present=has_contributing,
        description="CONTRIBUTING guide present" if has_contributing else "No contributing guide",
        impact="positive" if has_contributing else "neutral",
        emoji="🤝",
    ))

    # ── CI/CD ──────────────────────────────────────
    has_ci = (repo_path / ".github" / "workflows").is_dir() or (repo_path / ".gitlab-ci.yml").exists()
    signals.append(QualitySignal(
        name="CI/CD Pipeline",
        present=has_ci,
        description="CI/CD pipeline configured" if has_ci else "No CI/CD setup detected",
        impact="positive" if has_ci else "negative",
        emoji="⚙️",
    ))

    # ── Code of Conduct ────────────────────────────
    has_coc = any(f.lower().startswith("code_of_conduct") or f.lower().startswith("code-of-conduct") for f in file_names)
    signals.append(QualitySignal(
        name="Code of Conduct",
        present=has_coc,
        description="Code of Conduct present" if has_coc else "No Code of Conduct",
        impact="positive" if has_coc else "neutral",
        emoji="📜",
    ))

    # ── Changelog ──────────────────────────────────
    has_changelog = any(f.lower().startswith("change") for f in file_names)
    signals.append(QualitySignal(
        name="Changelog",
        present=has_changelog,
        description="Changelog maintained" if has_changelog else "No changelog file",
        impact="positive" if has_changelog else "neutral",
        emoji="📋",
    ))

    # ── File size analysis ─────────────────────────
    code_file_sizes = [f.line_count for f in code_files if f.line_count > 0]
    avg_file_size = sum(code_file_sizes) / max(len(code_file_sizes), 1)
    max_file = max(code_files, key=lambda f: f.line_count, default=None)

    return QualityReport(
        signals=signals,
        test_ratio=test_ratio,
        doc_ratio=doc_ratio,
        avg_file_size_lines=avg_file_size,
        max_file_lines=max_file.line_count if max_file else 0,
        max_file_path=max_file.path if max_file else "",
        has_type_checking=has_type_checking,
        has_linter=has_linter,
        has_formatter=has_formatter,
        has_pre_commit=has_pre_commit,
    )
