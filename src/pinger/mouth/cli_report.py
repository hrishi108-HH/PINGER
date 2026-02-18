"""Rich CLI report renderer.

Renders the ScanResult as beautiful terminal output using Rich
with panels, tables, trees, and colored text.
"""

from __future__ import annotations

from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text
from rich.tree import Tree
from rich.columns import Columns
from rich.rule import Rule
from rich import box

from pinger.models.repo import ScanResult
from pinger.models.version import VersionStatus
from pinger.models.dependency import DependencyScope
from pinger.models.analysis import (
    AnalysisResult,
    ArchitecturePattern,
    HealthScore,
    SecurityReport,
    Severity,
)
from pinger.utils.helpers import format_size, format_number, format_duration_ms
from pinger.utils.constants import LANGUAGE_COLORS

console = Console()


# ── Rich color mapping for languages ───────────────────
RICH_LANG_COLORS: dict[str, str] = {
    "Python": "blue",
    "JavaScript": "yellow",
    "TypeScript": "cyan",
    "Go": "bright_cyan",
    "Rust": "red",
    "Java": "bright_yellow",
    "Kotlin": "magenta",
    "C": "white",
    "C++": "blue",
    "C#": "green",
    "Ruby": "red",
    "PHP": "bright_magenta",
    "Swift": "bright_red",
    "Shell": "green",
    "HTML": "bright_red",
    "CSS": "bright_blue",
    "SCSS": "magenta",
    "Vue": "green",
    "Svelte": "bright_red",
    "Dart": "cyan",
    "YAML": "red",
    "JSON": "white",
    "TOML": "bright_yellow",
    "Markdown": "blue",
    "Dockerfile": "bright_cyan",
    "Docker Compose": "bright_cyan",
    "SQL": "yellow",
    "Makefile": "green",
    "Terraform": "magenta",
}


def render_header(result: ScanResult) -> None:
    """Render the PINGER header banner."""
    header_text = Text()
    header_text.append("🧠 PINGER", style="bold magenta")
    header_text.append(" — Codebase Intelligence Agent\n", style="dim")
    header_text.append(f"   Repository: ", style="dim")
    header_text.append(f"{result.repo.full_name}", style="bold cyan")
    header_text.append(f" ({result.repo.provider.value})\n", style="dim")
    header_text.append(f"   Branch: ", style="dim")
    header_text.append(f"{result.repo.branch}\n", style="yellow")
    header_text.append(f"   Scan time: ", style="dim")
    header_text.append(f"{format_duration_ms(result.scan_duration_ms)}", style="green")
    header_text.append(f" (clone: {format_duration_ms(result.repo.clone_time_ms)})", style="dim")

    console.print(Panel(header_text, border_style="magenta", padding=(1, 2)))


def render_overview(result: ScanResult) -> None:
    """Render overview stats cards."""
    m = result.manifest
    cards = [
        Panel(
            Text.from_markup(
                f"[bold bright_white]{format_number(m.total_files)}[/]\n"
                f"[dim]files[/]"
            ),
            title="📁 Files",
            border_style="blue",
            width=18,
            padding=(1, 2),
        ),
        Panel(
            Text.from_markup(
                f"[bold bright_white]{format_number(m.total_dirs)}[/]\n"
                f"[dim]directories[/]"
            ),
            title="📂 Dirs",
            border_style="cyan",
            width=18,
            padding=(1, 2),
        ),
        Panel(
            Text.from_markup(
                f"[bold bright_white]{format_number(m.total_lines)}[/]\n"
                f"[dim]lines of code[/]"
            ),
            title="📝 Lines",
            border_style="green",
            width=18,
            padding=(1, 2),
        ),
        Panel(
            Text.from_markup(
                f"[bold bright_white]{format_size(m.total_size_bytes)}[/]\n"
                f"[dim]total size[/]"
            ),
            title="💾 Size",
            border_style="yellow",
            width=18,
            padding=(1, 2),
        ),
    ]
    console.print(Columns(cards, equal=True, expand=True))


def render_languages(result: ScanResult) -> None:
    """Render language breakdown table with bar chart."""
    langs = result.manifest.languages
    if not langs:
        return

    console.print(Rule("[bold]📊 Language Breakdown", style="magenta"))
    console.print()

    table = Table(
        box=box.ROUNDED,
        border_style="dim",
        header_style="bold",
        show_lines=False,
        padding=(0, 1),
    )
    table.add_column("Language", style="bold", min_width=14)
    table.add_column("Files", justify="right", style="dim", min_width=6)
    table.add_column("Lines", justify="right", min_width=8)
    table.add_column("%", justify="right", min_width=6)
    table.add_column("Distribution", min_width=30)

    max_pct = max(l.percentage for l in langs) if langs else 100
    for lang in langs[:12]:  # Top 12
        color = RICH_LANG_COLORS.get(lang.language, "white")
        bar_width = int((lang.percentage / max_pct) * 25) if max_pct > 0 else 0
        bar = f"[{color}]{'█' * bar_width}{'░' * (25 - bar_width)}[/]"

        table.add_row(
            f"[{color}]● {lang.language}[/]",
            format_number(lang.file_count),
            f"[bold]{format_number(lang.line_count)}[/]",
            f"[{color}]{lang.percentage:.1f}%[/]",
            bar,
        )

    console.print(table)


def render_directory_tree(result: ScanResult) -> None:
    """Render top-level directory structure as a tree."""
    m = result.manifest
    if not m.top_level_dirs:
        return

    console.print()
    console.print(Rule("[bold]🗂️  Directory Structure", style="magenta"))
    console.print()

    tree = Tree(
        f"📁 [bold cyan]{result.repo.name}[/]",
        guide_style="dim",
    )

    # Group files by top-level directory
    dir_stats: dict[str, dict] = {}
    for f in m.files:
        parts = f.path.split("/")
        top_dir = parts[0] if len(parts) > 1 else "."
        if top_dir not in dir_stats:
            dir_stats[top_dir] = {"files": 0, "lines": 0, "size": 0, "langs": set()}
        dir_stats[top_dir]["files"] += 1
        dir_stats[top_dir]["lines"] += f.line_count
        dir_stats[top_dir]["size"] += f.size_bytes
        if f.language != "Other":
            dir_stats[top_dir]["langs"].add(f.language)

    # Add top-level dirs
    for dirname in sorted(m.top_level_dirs):
        stats = dir_stats.get(dirname, {"files": 0, "lines": 0, "size": 0, "langs": set()})
        langs_str = ", ".join(sorted(stats["langs"])[:3])
        if len(stats["langs"]) > 3:
            langs_str += f" +{len(stats['langs']) - 3}"

        label = (
            f"📂 [bold]{dirname}[/]"
            f"  [dim]{stats['files']} files"
            f" • {format_number(stats['lines'])} lines"
            f" • {format_size(stats['size'])}[/]"
        )
        if langs_str:
            label += f"  [cyan]({langs_str})[/]"

        tree.add(label)

    # Root-level files
    root_files = [f for f in m.files if "/" not in f.path]
    if root_files:
        root_branch = tree.add(f"📄 [dim]{len(root_files)} root files[/]")
        for f in root_files[:8]:
            color = RICH_LANG_COLORS.get(f.language, "white")
            root_branch.add(f"[{color}]{f.name}[/] [dim]({format_size(f.size_bytes)})[/]")
        if len(root_files) > 8:
            root_branch.add(f"[dim]... +{len(root_files) - 8} more[/]")

    console.print(tree)


def render_git_history(result: ScanResult) -> None:
    """Render git history summary."""
    gh = result.manifest.git_history
    if gh.total_commits == 0:
        return

    console.print()
    console.print(Rule("[bold]📜 Git History", style="magenta"))
    console.print()

    # Stats row
    git_info = Text()
    git_info.append(f"  Commits: ", style="dim")
    git_info.append(f"{format_number(gh.total_commits)}", style="bold green")
    git_info.append(f"  │  Contributors: ", style="dim")
    git_info.append(f"{gh.total_contributors}", style="bold cyan")
    if gh.first_commit_date and gh.last_commit_date:
        git_info.append(f"  │  Active: ", style="dim")
        git_info.append(
            f"{gh.first_commit_date.strftime('%b %Y')} → {gh.last_commit_date.strftime('%b %Y')}",
            style="yellow",
        )
    console.print(git_info)
    console.print()

    # Top contributors table
    if gh.contributors:
        table = Table(
            box=box.SIMPLE_HEAVY,
            border_style="dim",
            header_style="bold",
            show_lines=False,
            title="👥 Top Contributors",
            title_style="bold",
            padding=(0, 1),
        )
        table.add_column("#", style="dim", width=3)
        table.add_column("Author", style="bold", min_width=20)
        table.add_column("Commits", justify="right", style="green")
        table.add_column("Added", justify="right", style="bright_green")
        table.add_column("Deleted", justify="right", style="red")
        table.add_column("Activity", min_width=20)

        max_commits = gh.contributors[0].commit_count if gh.contributors else 1
        for i, c in enumerate(gh.contributors[:10], 1):
            bar_w = int((c.commit_count / max_commits) * 15)
            bar = f"[magenta]{'█' * bar_w}{'░' * (15 - bar_w)}[/]"
            table.add_row(
                str(i),
                c.name,
                format_number(c.commit_count),
                f"+{format_number(c.lines_added)}",
                f"-{format_number(c.lines_deleted)}",
                bar,
            )

        console.print(table)

    # Recent commits
    if gh.commits:
        console.print()
        console.print("[bold]  📝 Recent Commits[/]")
        for commit in gh.commits[:5]:
            ts = commit.timestamp.strftime("%Y-%m-%d %H:%M")
            console.print(
                f"  [dim]{commit.short_hash}[/] "
                f"[white]{commit.message[:70]}[/] "
                f"[dim]— {commit.author_name} ({ts})[/]"
            )
        if len(gh.commits) > 5:
            console.print(f"  [dim]... +{len(gh.commits) - 5} more commits[/]")


def render_largest_files(result: ScanResult) -> None:
    """Render the largest files in the repo."""
    files = sorted(
        [f for f in result.manifest.files if not f.is_binary],
        key=lambda f: f.line_count,
        reverse=True,
    )[:10]

    if not files:
        return

    console.print()
    console.print(Rule("[bold]📏 Largest Files (by lines)", style="magenta"))
    console.print()

    table = Table(
        box=box.SIMPLE,
        border_style="dim",
        header_style="bold",
        show_lines=False,
        padding=(0, 1),
    )
    table.add_column("#", style="dim", width=3)
    table.add_column("File", style="bold", min_width=40)
    table.add_column("Language", min_width=12)
    table.add_column("Lines", justify="right", style="yellow")
    table.add_column("Size", justify="right", style="dim")

    for i, f in enumerate(files, 1):
        color = RICH_LANG_COLORS.get(f.language, "white")
        table.add_row(
            str(i),
            f.path,
            f"[{color}]{f.language}[/]",
            format_number(f.line_count),
            format_size(f.size_bytes),
        )

    console.print(table)


# ── Phase 2: Tech Stack & Version Detection ──────────

# Status icons for version detection
VERSION_STATUS_ICONS: dict[VersionStatus, str] = {
    VersionStatus.CONSISTENT: "[green]✓[/]",
    VersionStatus.COMPATIBLE: "[cyan]~[/]",
    VersionStatus.MISMATCH: "[bold red]✗[/]",
    VersionStatus.OUTDATED: "[yellow]⚠[/]",
    VersionStatus.UNKNOWN: "[dim]?[/]",
}


def render_tech_stack(result: ScanResult) -> None:
    """Render detected tech stack / language versions."""
    vr = result.version_report
    if not vr.sources:
        return

    console.print()
    console.print(Rule("[bold]🔧 Tech Stack & Versions", style="magenta"))
    console.print()

    # Group by language
    for lang in vr.languages_detected:
        sources = vr.sources_for_language(lang)
        if not sources:
            continue

        # Language header with emoji
        emoji = sources[0].emoji if sources else "🔹"
        console.print(f"  {emoji} [bold]{lang}[/]")

        for s in sources:
            icon = VERSION_STATUS_ICONS.get(s.status, "[dim]?[/]")
            range_tag = " [dim](range)[/]" if s.is_range else ""
            console.print(
                f"     {icon} [cyan]{s.source_file}[/] → "
                f"[bold white]{s.normalized}[/]{range_tag}"
                f"  [dim]({s.raw_value})[/]"
            )

        console.print()

    # Conflicts summary
    if vr.conflicts:
        console.print(
            Panel(
                _render_conflicts_text(vr.conflicts),
                title="⚠️  Version Conflicts",
                border_style="red",
                padding=(1, 2),
            )
        )


def _render_conflicts_text(conflicts: list) -> str:
    """Build Rich markup for version conflicts."""
    lines: list[str] = []
    for c in conflicts:
        severity_color = "red" if c.severity == "error" else "yellow"
        lines.append(f"[{severity_color}]● {c.description}[/]")
        for s in c.sources:
            lines.append(f"  [dim]└─ {s.source_file}: {s.raw_value}[/]")
    return "\n".join(lines)


def render_version_matrix(result: ScanResult) -> None:
    """Render a cross-reference matrix of versions across sources."""
    vr = result.version_report
    if not vr.sources or len(vr.sources) < 2:
        return

    # Only show if there are multiple sources for at least one language
    multi_source_langs = [
        lang for lang in vr.languages_detected
        if len(vr.sources_for_language(lang)) >= 2
    ]

    if not multi_source_langs:
        return

    console.print()
    console.print(Rule("[bold]🔀 Version Cross-Reference", style="magenta"))
    console.print()

    table = Table(
        box=box.ROUNDED,
        border_style="dim",
        header_style="bold",
        show_lines=True,
        padding=(0, 1),
    )
    table.add_column("Language", style="bold", min_width=12)
    table.add_column("Source File", style="cyan", min_width=24)
    table.add_column("Version", min_width=14)
    table.add_column("Type", style="dim", min_width=8)
    table.add_column("Status", min_width=10)

    for lang in multi_source_langs:
        sources = vr.sources_for_language(lang)
        for i, s in enumerate(sources):
            icon = VERSION_STATUS_ICONS.get(s.status, "[dim]?[/]")
            status_label = s.status.value.capitalize()
            status_color = {
                VersionStatus.CONSISTENT: "green",
                VersionStatus.COMPATIBLE: "cyan",
                VersionStatus.MISMATCH: "red",
                VersionStatus.OUTDATED: "yellow",
                VersionStatus.UNKNOWN: "dim",
            }.get(s.status, "white")

            table.add_row(
                f"{s.emoji} {lang}" if i == 0 else "",
                s.source_file,
                f"[bold]{s.normalized}[/]",
                "range" if s.is_range else "exact",
                f"{icon} [{status_color}]{status_label}[/]",
            )

    console.print(table)


def render_dependencies(result: ScanResult) -> None:
    """Render dependency summary."""
    dr = result.dependency_report
    if not dr.dependencies:
        return

    console.print()
    console.print(Rule("[bold]📦 Dependencies", style="magenta"))
    console.print()

    # Summary cards
    runtime_count = len(dr.runtime_deps)
    dev_count = len(dr.dev_deps)
    other_count = dr.total - runtime_count - dev_count
    pinned_pct = dr.pinned_ratio * 100

    summary = (
        f"  [bold]{dr.total}[/] total dependencies"
        f"  │  [green]{runtime_count}[/] runtime"
        f"  │  [cyan]{dev_count}[/] dev"
    )
    if other_count > 0:
        summary += f"  │  [dim]{other_count}[/] other"
    summary += f"  │  [{'green' if pinned_pct > 50 else 'yellow'}]{pinned_pct:.0f}%[/] pinned"
    console.print(summary)
    console.print()

    # By ecosystem
    by_eco = dr.by_ecosystem
    for eco_name, eco_deps in sorted(by_eco.items(), key=lambda x: -len(x[1])):
        eco_icon = eco_deps[0].ecosystem_icon if eco_deps else "📎"

        table = Table(
            box=box.SIMPLE_HEAVY,
            border_style="dim",
            header_style="bold",
            show_lines=False,
            title=f"{eco_icon} {eco_name.upper()} ({len(eco_deps)})",
            title_style="bold",
            padding=(0, 1),
        )
        table.add_column("Package", style="bold", min_width=24)
        table.add_column("Version", min_width=16)
        table.add_column("Scope", min_width=8)
        table.add_column("Source", style="dim", min_width=20)
        table.add_column("📌", justify="center", width=3)

        # Sort: runtime first, then by name
        scope_order = {
            DependencyScope.RUNTIME: 0,
            DependencyScope.BUILD: 1,
            DependencyScope.PEER: 2,
            DependencyScope.OPTIONAL: 3,
            DependencyScope.DEVELOPMENT: 4,
            DependencyScope.TEST: 5,
        }
        sorted_deps = sorted(
            eco_deps,
            key=lambda d: (scope_order.get(d.scope, 99), d.name.lower()),
        )

        # Show top 25 per ecosystem
        for dep in sorted_deps[:25]:
            scope_color = {
                DependencyScope.RUNTIME: "green",
                DependencyScope.DEVELOPMENT: "cyan",
                DependencyScope.BUILD: "yellow",
                DependencyScope.TEST: "magenta",
                DependencyScope.OPTIONAL: "dim",
                DependencyScope.PEER: "blue",
            }.get(dep.scope, "white")

            pin_icon = "[green]✓[/]" if dep.is_pinned else "[dim]·[/]"

            table.add_row(
                dep.name,
                dep.display_version,
                f"[{scope_color}]{dep.scope.value}[/]",
                dep.source_file,
                pin_icon,
            )

        if len(eco_deps) > 25:
            table.add_row(
                f"[dim]... +{len(eco_deps) - 25} more[/]",
                "", "", "", "",
            )

        console.print(table)
        console.print()


def render_footer(result: ScanResult) -> None:
    """Render the footer with scan metadata."""
    console.print()
    console.print(
        Panel(
            Text.from_markup(
                f"[dim]PINGER v{result.pinger_version} • "
                f"Scanned at {result.scanned_at.strftime('%Y-%m-%d %H:%M:%S')} • "
                f"Total scan time: {format_duration_ms(result.scan_duration_ms)}[/]\n"
                f"[dim magenta]🧠 Phase 4 Complete — Eyes + Brain + LLM (Full Intelligence)[/]"
            ),
            border_style="dim",
            padding=(0, 2),
        )
    )


def render_errors(result: ScanResult) -> None:
    """Render any errors encountered during scanning."""
    if not result.errors:
        return

    console.print()
    for error in result.errors:
        console.print(f"  [bold red]⚠ Error:[/] [red]{error}[/]")


# ── Phase 3: Analysis Report Renderers ────────────────

def render_health_score(result: ScanResult) -> None:
    """Render the overall health score as a big colored gauge."""
    health = result.analysis.health
    if health.total == 0 and health.grade == "?":
        return

    console.print()
    console.print(Rule("[bold]🏆 Repository Health Score", style="magenta"))
    console.print()

    # Big score display
    grade_color = health.grade_color
    bar_filled = health.total // 5  # 0-20 blocks
    bar_empty = 20 - bar_filled

    if health.total >= 70:
        bar_color = "green"
    elif health.total >= 50:
        bar_color = "yellow"
    else:
        bar_color = "red"

    score_text = Text()
    score_text.append(f"\n  {health.grade_emoji}  ", style="bold")
    score_text.append(f"{health.grade}", style=f"{grade_color}")
    score_text.append(f"  ({health.total}/100)\n\n", style="bold")
    score_text.append(f"  [{'█' * bar_filled}{'░' * bar_empty}]\n\n", style=bar_color)
    score_text.append(f"  🛡️  Security:    ", style="dim")
    score_text.append(f"{health.security}/100\n", style=_score_style(health.security))
    score_text.append(f"  📋 Quality:     ", style="dim")
    score_text.append(f"{health.quality}/100\n", style=_score_style(health.quality))
    score_text.append(f"  🔧 Maintenance: ", style="dim")
    score_text.append(f"{health.maintenance}/100\n", style=_score_style(health.maintenance))

    console.print(
        Panel(score_text, border_style=bar_color, padding=(0, 2), title="Health", title_align="left")
    )


def render_security(result: ScanResult) -> None:
    """Render security scan results."""
    sec = result.analysis.security
    if sec.score == 100 and not sec.findings:
        # Still show the clean report
        console.print()
        console.print(Rule("[bold]🛡️  Security Analysis", style="magenta"))
        console.print()
        console.print(
            Panel(
                Text.from_markup(
                    f"  [bold green]Score: {sec.grade} ({sec.score}/100)[/]\n"
                    f"  [green]No security issues detected! ✨[/]"
                ),
                border_style="green",
                padding=(1, 2),
            )
        )
        return

    console.print()
    console.print(Rule("[bold]🛡️  Security Analysis", style="magenta"))
    console.print()

    # Score summary
    score_color = sec.score_color
    console.print(
        f"  Security Grade: [{score_color}][bold]{sec.grade}[/bold][/] "
        f"({sec.score}/100)"
    )
    console.print(
        f"  Findings: [red]{sec.critical_count} critical[/] · "
        f"[bright_red]{sec.high_count} high[/] · "
        f"[yellow]{sec.medium_count} medium[/] · "
        f"[cyan]{sec.low_count} low[/]"
    )
    console.print()

    # Positive signals
    signals = []
    if sec.has_security_policy:
        signals.append("[green]✓[/] SECURITY.md")
    if sec.has_dependabot:
        signals.append("[green]✓[/] Dependabot/Renovate")
    if sec.has_gitignore_env:
        signals.append("[green]✓[/] .env in .gitignore")
    if sec.has_secret_scanning:
        signals.append("[green]✓[/] Secret scanning")
    if not sec.runs_as_root_docker:
        signals.append("[green]✓[/] Docker non-root")

    neg_signals = []
    if not sec.has_security_policy:
        neg_signals.append("[dim]✗ No SECURITY.md[/]")
    if not sec.has_dependabot:
        neg_signals.append("[dim]✗ No Dependabot/Renovate[/]")
    if not sec.has_gitignore_env:
        neg_signals.append("[yellow]✗ .env not in .gitignore[/]")
    if sec.runs_as_root_docker:
        neg_signals.append("[yellow]✗ Docker runs as root[/]")

    if signals or neg_signals:
        all_signals = signals + neg_signals
        console.print("  " + "  │  ".join(all_signals[:6]))
        console.print()

    # Findings table
    if sec.findings:
        table = Table(
            box=box.ROUNDED,
            border_style="dim",
            header_style="bold",
            show_lines=False,
            padding=(0, 1),
            title="Security Findings",
            title_style="bold",
        )
        table.add_column("Sev", width=3)
        table.add_column("Finding", style="bold", min_width=30)
        table.add_column("Category", min_width=10)
        table.add_column("File", style="cyan", min_width=24)
        table.add_column("Line", justify="right", width=5)

        for f in sec.findings[:20]:
            table.add_row(
                f.severity_icon,
                f.title,
                f.category,
                f.file_path if f.file_path else "-",
                str(f.line_number) if f.line_number else "-",
            )

        if len(sec.findings) > 20:
            table.add_row("", f"[dim]... +{len(sec.findings) - 20} more findings[/]", "", "", "")

        console.print(table)


def render_architecture(result: ScanResult) -> None:
    """Render architecture detection results."""
    arch = result.analysis.architecture
    if arch.pattern == ArchitecturePattern.UNKNOWN and not arch.frameworks:
        return

    console.print()
    console.print(Rule("[bold]🏗️  Architecture & Frameworks", style="magenta"))
    console.print()

    # Pattern
    confidence_bar = "█" * int(arch.confidence * 10) + "░" * (10 - int(arch.confidence * 10))
    console.print(
        f"  Pattern: [bold bright_white]{arch.pattern.value}[/]"
        f"  [dim]confidence: [{_score_style_val(arch.confidence * 100)}]{confidence_bar}[/] {arch.confidence:.0%}[/]"
    )
    if arch.description:
        console.print(f"  [dim]{arch.description}[/]")
    if arch.layer_summary:
        console.print(f"  Layers: [cyan]{arch.layer_summary}[/]")
    console.print()

    # Structural signals
    signals_line = "  "
    if arch.has_tests:
        signals_line += "[green]✓[/] Tests  "
    else:
        signals_line += "[dim]✗ Tests[/]  "
    if arch.has_docs:
        signals_line += "[green]✓[/] Docs  "
    else:
        signals_line += "[dim]✗ Docs[/]  "
    if arch.has_ci:
        signals_line += "[green]✓[/] CI/CD  "
    else:
        signals_line += "[dim]✗ CI/CD[/]  "
    if arch.has_docker:
        signals_line += "[green]✓[/] Docker  "
    else:
        signals_line += "[dim]✗ Docker[/]  "
    if arch.has_api_spec:
        signals_line += "[green]✓[/] API Spec  "
    console.print(signals_line)
    console.print()

    # Frameworks grid
    if arch.frameworks:
        table = Table(
            box=box.SIMPLE_HEAVY,
            border_style="dim",
            header_style="bold",
            show_lines=False,
            padding=(0, 1),
        )
        table.add_column("", width=3)
        table.add_column("Framework", style="bold", min_width=16)
        table.add_column("Category", min_width=10)
        table.add_column("Detected in", style="dim", min_width=20)

        for fw in arch.frameworks:
            table.add_row(
                fw.emoji,
                fw.name,
                fw.category,
                fw.source_file,
            )

        console.print(table)

    # Entry points
    if arch.entry_points:
        console.print()
        console.print("  [bold]Entry Points:[/]")
        for ep in arch.entry_points[:5]:
            console.print(f"    [cyan]→[/] {ep}")


def render_quality(result: ScanResult) -> None:
    """Render code quality analysis."""
    qual = result.analysis.quality
    if not qual.signals:
        return

    console.print()
    console.print(Rule("[bold]📋 Code Quality", style="magenta"))
    console.print()

    # Quality score
    qs = qual.quality_score
    console.print(f"  Quality Score: [{_score_style_val(qs)}][bold]{qs}/100[/][/]")
    console.print()

    # Signal grid — two columns
    present = [s for s in qual.signals if s.present]
    absent = [s for s in qual.signals if not s.present]

    if present:
        console.print("  [bold green]Present:[/]")
        for s in present:
            console.print(f"    {s.emoji} [green]✓[/] {s.name}  [dim]{s.description}[/]")
        console.print()

    if absent:
        neg = [s for s in absent if s.impact == "negative"]
        neutral = [s for s in absent if s.impact != "negative"]
        if neg:
            console.print("  [bold yellow]Missing (recommended):[/]")
            for s in neg:
                console.print(f"    {s.emoji} [yellow]✗[/] {s.name}  [dim]{s.description}[/]")
            console.print()
        if neutral:
            console.print("  [bold dim]Optional:[/]")
            for s in neutral:
                console.print(f"    {s.emoji} [dim]· {s.name}  {s.description}[/]")
            console.print()

    # File stats
    if qual.max_file_lines > 0:
        console.print(
            f"  📏 Avg file: [bold]{qual.avg_file_size_lines:.0f}[/] lines  │  "
            f"Largest: [bold]{format_number(qual.max_file_lines)}[/] lines "
            f"[dim]({qual.max_file_path})[/]"
        )
    if qual.test_ratio > 0:
        console.print(f"  🧪 Test ratio: [bold]{qual.test_ratio:.0%}[/]")


def _score_style(score: int) -> str:
    """Get Rich style for a score value."""
    if score >= 80:
        return "bold green"
    elif score >= 60:
        return "green"
    elif score >= 40:
        return "yellow"
    return "red"


def _score_style_val(score: float) -> str:
    """Get Rich color name for a score value."""
    if score >= 80:
        return "green"
    elif score >= 60:
        return "yellow"
    return "red"


def render_ai_insights(result: ScanResult) -> None:
    """Render AI-generated insights — the crown jewel of the report. 🧠"""
    ai = getattr(result.analysis, "ai_insights", None)
    if not ai or not getattr(ai, "enabled", False) or not getattr(ai, "has_content", False):
        return

    console.print()
    console.print(Rule("[bold]🧠 AI Intelligence Report", style="magenta"))
    console.print()

    # Model badge
    model_name = ai.model_used or "unknown"
    console.print(
        f"  [dim]Powered by[/] [bold cyan]{model_name}[/] "
        f"[dim]• {ai.token_usage.total_tokens} tokens "
        f"• {ai.token_usage.total_time_ms / 1000:.1f}s "
        f"• {ai.success_count}/{ai.total_sections} sections[/]"
    )
    console.print()

    # ── Summary ─────────────────────────────────
    if ai.summary:
        console.print(
            Panel(
                Text.from_markup(f"[white]{ai.summary}[/]"),
                title="[bold]📝 Summary",
                title_align="left",
                border_style="bright_blue",
                padding=(1, 3),
            )
        )

    # ── Architecture Narrative ──────────────────
    if ai.architecture_narrative:
        console.print(
            Panel(
                Text.from_markup(f"[white]{ai.architecture_narrative}[/]"),
                title="[bold]🏗️  Architecture Deep-Dive",
                title_align="left",
                border_style="cyan",
                padding=(1, 3),
            )
        )

    # ── Risk Assessment ─────────────────────────
    if ai.risk_assessment:
        # Detect risk level for border color
        risk_text = ai.risk_assessment.lower()
        if "critical" in risk_text[:100]:
            risk_border = "bold red"
        elif "high" in risk_text[:100]:
            risk_border = "red"
        elif "medium" in risk_text[:100]:
            risk_border = "yellow"
        else:
            risk_border = "green"

        console.print(
            Panel(
                Text.from_markup(f"[white]{ai.risk_assessment}[/]"),
                title="[bold]⚠️  Risk Assessment",
                title_align="left",
                border_style=risk_border,
                padding=(1, 3),
            )
        )

    # ── Recommendations ─────────────────────────
    if ai.recommendations:
        console.print(
            Panel(
                Text.from_markup(f"[white]{ai.recommendations}[/]"),
                title="[bold]💡 Top Recommendations",
                title_align="left",
                border_style="bright_green",
                padding=(1, 3),
            )
        )

    # ── THE ROAST 🔥 ───────────────────────────
    if ai.roast:
        console.print()
        console.print(
            Panel(
                Text.from_markup(f"[white]{ai.roast}[/]"),
                title="[bold red]🔥 THE ROAST",
                title_align="left",
                border_style="bright_red",
                padding=(1, 3),
                subtitle="[dim italic]roasted with love by PINGER[/]",
                subtitle_align="right",
            )
        )

    # ── Token Usage Summary ─────────────────────
    if ai.token_usage.total_calls > 0:
        console.print()
        usage = ai.token_usage
        usage_text = (
            f"  [dim]AI Token Usage: "
            f"{usage.prompt_tokens:,} prompt + {usage.completion_tokens:,} completion "
            f"= {usage.total_tokens:,} total  •  "
            f"{usage.total_calls} calls  •  "
            f"{usage.total_time_ms / 1000:.1f}s total  •  "
            f"{usage.avg_time_ms:.0f}ms avg[/]"
        )
        console.print(usage_text)

    # Show errors if any
    if ai.errors:
        console.print()
        for err in ai.errors:
            console.print(f"  [dim yellow]⚠ AI: {err}[/]")


def render_full_report(result: ScanResult) -> None:
    """Render the complete CLI report."""
    console.print()
    render_header(result)
    console.print()
    render_health_score(result)
    render_overview(result)
    render_languages(result)
    render_architecture(result)
    render_security(result)
    render_quality(result)
    render_ai_insights(result)
    render_tech_stack(result)
    render_version_matrix(result)
    render_dependencies(result)
    render_directory_tree(result)
    render_git_history(result)
    render_largest_files(result)
    render_errors(result)
    render_footer(result)
    console.print()
