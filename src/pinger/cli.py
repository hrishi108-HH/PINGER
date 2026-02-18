"""PINGER CLI — Main command-line interface.

Usage:
    pinger scan <url>           Scan a repository
    pinger doctor               Check system health
    pinger auth add <provider>  Store auth token
    pinger --version            Show version
"""

from __future__ import annotations

import asyncio
import shutil
import sys

import click
from rich.console import Console
from rich.panel import Panel
from rich.progress import (
    Progress,
    SpinnerColumn,
    TextColumn,
    BarColumn,
    TimeElapsedColumn,
)
from rich.text import Text

from pinger import __version__
from pinger.eyes.cloner import CloneError, cleanup_repo, clone_repo
from pinger.eyes.git_history import parse_git_history
from pinger.eyes.walker import walk_repository
from pinger.eyes.versions import detect_versions
from pinger.eyes.deps import extract_dependencies
from pinger.models.repo import FileManifest, RepoInfo, ScanResult
from pinger.models.version import VersionReport
from pinger.models.dependency import DependencyReport
from pinger.models.analysis import AnalysisResult
from pinger.mouth.cli_report import render_full_report
from pinger.utils.helpers import timer

console = Console()


# ── ASCII Banner ───────────────────────────────────────
BANNER = r"""
[bold magenta]
    ██████╗ ██╗███╗   ██╗ ██████╗ ███████╗██████╗
    ██╔══██╗██║████╗  ██║██╔════╝ ██╔════╝██╔══██╗
    ██████╔╝██║██╔██╗ ██║██║  ███╗█████╗  ██████╔╝
    ██╔═══╝ ██║██║╚██╗██║██║   ██║██╔══╝  ██╔══██╗
    ██║     ██║██║ ╚████║╚██████╔╝███████╗██║  ██║
    ╚═╝     ╚═╝╚═╝  ╚═══╝ ╚═════╝ ╚══════╝╚═╝  ╚═╝
[/]
[dim]    Codebase Intelligence Agent • v{version}[/]
"""


def print_banner() -> None:
    """Print the PINGER ASCII banner."""
    console.print(BANNER.format(version=__version__))


# ── Main CLI Group ─────────────────────────────────────
@click.group(invoke_without_command=True)
@click.version_option(version=__version__, prog_name="pinger")
@click.pass_context
def main(ctx: click.Context) -> None:
    """🧠 PINGER — Codebase Intelligence Agent.

    Scan any GitHub/GitLab/Bitbucket repository and get a full intelligence report:
    architecture, versions, security, visualizations, and AI insights.
    """
    if ctx.invoked_subcommand is None:
        print_banner()
        console.print("  Run [bold cyan]pinger scan <url>[/] to scan a repository.")
        console.print("  Run [bold cyan]pinger doctor[/] to check system health.")
        console.print("  Run [bold cyan]pinger --help[/] for all commands.\n")


# ── SCAN Command ──────────────────────────────────────
@main.command()
@click.argument("url")
@click.option("--branch", "-b", default=None, help="Branch to scan (default: repo's default branch)")
@click.option(
    "--depth",
    type=click.Choice(["full", "shallow"]),
    default="full",
    help="Clone depth: full (with history) or shallow (fast, no history)",
)
@click.option("--output", "-o", type=click.Choice(["cli", "json", "md", "html", "all"]), default="cli", help="Output format")
@click.option("--no-ai", is_flag=True, default=False, help="Skip AI-powered analysis (Cerebras LLM)")
def scan(url: str, branch: str | None, depth: str, output: str, no_ai: bool) -> None:
    """⚡ Scan a repository and generate an intelligence report.

    Examples:

        pinger scan https://github.com/fastapi/fastapi

        pinger scan https://bitbucket.org/atlassian/python-bitbucket

        pinger scan https://github.com/user/repo --branch develop

        pinger scan https://github.com/user/repo --depth shallow
    """
    # In JSON mode, redirect Rich to stderr so stdout stays clean for JSON
    json_mode = output == "json"
    progress_console = Console(stderr=True, quiet=False) if json_mode else console

    if not json_mode:
        print_banner()

    # Parse URL
    repo_info = RepoInfo.from_url(url, branch=branch)

    if json_mode:
        progress_console.print(f"  🔗 Scanning [bold cyan]{repo_info.full_name}[/]...")
    else:
        console.print(
            f"  🔗 Target: [bold cyan]{repo_info.full_name}[/] "
            f"([dim]{repo_info.provider.value}[/])\n"
        )

    errors: list[str] = []
    manifest = FileManifest()
    version_report = VersionReport()
    dep_report = DependencyReport()
    analysis = AnalysisResult()

    with timer() as scan_timer:
        with Progress(
            SpinnerColumn("dots"),
            TextColumn("[progress.description]{task.description}"),
            BarColumn(bar_width=30, complete_style="magenta", finished_style="green"),
            TimeElapsedColumn(),
            console=progress_console,
            transient=json_mode,
        ) as progress:
            # ── Step 1: Clone ──────────────────────
            task_clone = progress.add_task("  📥 Cloning repository...", total=1)
            try:
                clone_depth = 1 if depth == "shallow" else None
                repo_path = clone_repo(repo_info, depth=clone_depth)
                auth_tag = " [dim](authenticated)[/]" if repo_info.is_private else ""
                progress.update(task_clone, completed=1, description=f"  ✅ Repository cloned{auth_tag}")
            except CloneError as e:
                progress.update(task_clone, completed=1, description="  ❌ Clone failed")
                console.print(f"\n  [bold red]Error:[/] {e}\n")
                sys.exit(1)

            try:
                # ── Step 2: Walk Files ─────────────
                task_walk = progress.add_task("  🔍 Scanning file tree...", total=1)
                manifest = walk_repository(repo_path)
                progress.update(task_walk, completed=1, description=f"  ✅ Scanned {manifest.total_files:,} files")

                # ── Step 3: Git History ────────────
                if depth != "shallow":
                    task_git = progress.add_task("  📜 Parsing git history...", total=1)
                    try:
                        git_history = parse_git_history(repo_path, max_commits=500)
                        manifest.git_history = git_history
                        progress.update(
                            task_git,
                            completed=1,
                            description=f"  ✅ Parsed {git_history.total_commits:,} commits",
                        )
                    except Exception as e:
                        errors.append(f"Git history parsing failed: {e}")
                        progress.update(task_git, completed=1, description="  ⚠️ Git history skipped")

                # ── Step 4: Version Detection ──────
                task_ver = progress.add_task("  🔎 Detecting versions...", total=1)
                try:
                    version_report = detect_versions(repo_path)
                    ver_count = version_report.total_sources
                    conflict_count = version_report.total_conflicts
                    ver_desc = f"  ✅ {ver_count} version source{'s' if ver_count != 1 else ''} detected"
                    if conflict_count:
                        ver_desc += f" ({conflict_count} conflict{'s' if conflict_count != 1 else ''})"
                    progress.update(task_ver, completed=1, description=ver_desc)
                except Exception as e:
                    errors.append(f"Version detection failed: {e}")
                    progress.update(task_ver, completed=1, description="  ⚠️ Version detection skipped")

                # ── Step 5: Dependency Extraction ──
                task_deps = progress.add_task("  📦 Extracting dependencies...", total=1)
                try:
                    dep_report = extract_dependencies(repo_path)
                    dep_count = dep_report.total
                    progress.update(
                        task_deps,
                        completed=1,
                        description=f"  ✅ {dep_count} dependenc{'ies' if dep_count != 1 else 'y'} found",
                    )
                except Exception as e:
                    errors.append(f"Dependency extraction failed: {e}")
                    progress.update(task_deps, completed=1, description="  ⚠️ Dependency extraction skipped")

                # ── Step 6: Security Scan ──────────
                task_sec = progress.add_task("  🛡️  Security scanning...", total=1)
                try:
                    from pinger.brain.security import scan_security
                    sec_report = scan_security(repo_path, manifest)
                    analysis.security = sec_report
                    sec_desc = f"  ✅ Security: {sec_report.grade} ({sec_report.score}/100)"
                    if sec_report.total_findings:
                        sec_desc += f" — {sec_report.total_findings} finding{'s' if sec_report.total_findings != 1 else ''}"
                    progress.update(task_sec, completed=1, description=sec_desc)
                except Exception as e:
                    errors.append(f"Security scan failed: {e}")
                    progress.update(task_sec, completed=1, description="  ⚠️ Security scan skipped")

                # ── Step 7: Architecture Detection ─
                task_arch = progress.add_task("  🏗️  Detecting architecture...", total=1)
                try:
                    from pinger.brain.architecture import detect_architecture
                    arch_report = detect_architecture(repo_path, manifest)
                    analysis.architecture = arch_report
                    fw_count = len(arch_report.frameworks)
                    progress.update(
                        task_arch,
                        completed=1,
                        description=f"  ✅ {arch_report.pattern.value} — {fw_count} framework{'s' if fw_count != 1 else ''}",
                    )
                except Exception as e:
                    errors.append(f"Architecture detection failed: {e}")
                    progress.update(task_arch, completed=1, description="  ⚠️ Architecture detection skipped")

                # ── Step 8: Quality Analysis ───────
                task_qual = progress.add_task("  📋 Quality analysis...", total=1)
                try:
                    from pinger.brain.quality import analyze_quality
                    qual_report = analyze_quality(repo_path, manifest)
                    analysis.quality = qual_report
                    progress.update(
                        task_qual,
                        completed=1,
                        description=f"  ✅ Quality score: {qual_report.quality_score}/100",
                    )
                except Exception as e:
                    errors.append(f"Quality analysis failed: {e}")
                    progress.update(task_qual, completed=1, description="  ⚠️ Quality analysis skipped")

                # ── Step 9: Health Score ────────────
                task_health = progress.add_task("  🏆 Computing health score...", total=1)
                try:
                    from pinger.brain.scorer import compute_health_score
                    health = compute_health_score(
                        analysis.security,
                        analysis.quality,
                        manifest.git_history,
                    )
                    analysis.health = health
                    progress.update(
                        task_health,
                        completed=1,
                        description=f"  ✅ Health: {health.grade} ({health.total}/100)",
                    )
                except Exception as e:
                    errors.append(f"Health scoring failed: {e}")
                    progress.update(task_health, completed=1, description="  ⚠️ Health scoring skipped")

                # ── Step 10: AI Analysis (Cerebras LLM) ──
                if not no_ai:
                    from pinger.utils.config import get_config_value
                    cerebras_key = get_config_value("cerebras-key")
                    if cerebras_key:
                        task_ai = progress.add_task("  🧠 AI analysis (Cerebras)...", total=5)
                        ai_steps_done = 0

                        def _ai_progress(name: str, emoji: str, success: bool) -> None:
                            nonlocal ai_steps_done
                            ai_steps_done += 1
                            status = "✅" if success else "⚠️"
                            progress.update(
                                task_ai,
                                completed=ai_steps_done,
                                description=f"  {status} {emoji} {name}",
                            )

                        try:
                            from pinger.brain.llm.analyzer import analyze_with_ai
                            ai_insights = analyze_with_ai(
                                result=ScanResult(
                                    repo=repo_info,
                                    manifest=manifest,
                                    version_report=version_report,
                                    dependency_report=dep_report,
                                    analysis=analysis,
                                ),
                                on_progress=_ai_progress,
                            )
                            analysis.ai_insights = ai_insights  # type: ignore[attr-defined]
                            remaining = 5 - ai_steps_done
                            if remaining > 0:
                                progress.update(task_ai, completed=5)
                            ai_ok = ai_insights.success_count
                            progress.update(
                                task_ai,
                                completed=5,
                                description=f"  ✅ AI insights: {ai_ok}/{ai_insights.total_sections} sections ({ai_insights.token_usage.total_tokens} tokens)",
                            )
                        except Exception as e:
                            errors.append(f"AI analysis failed: {e}")
                            progress.update(task_ai, completed=5, description="  ⚠️ AI analysis skipped")
                    else:
                        progress.add_task("  💤 AI analysis skipped (no API key)", total=1, completed=1)

                # ── Step 11: Generate Report ───────
                task_report = progress.add_task("  📊 Generating report...", total=1)
                progress.update(task_report, completed=1, description="  ✅ Report ready")

            finally:
                # Always cleanup
                cleanup_repo(repo_path)

    # Build result
    result = ScanResult(
        repo=repo_info,
        manifest=manifest,
        version_report=version_report,
        dependency_report=dep_report,
        analysis=analysis,
        scan_duration_ms=scan_timer["ms"],
        errors=errors,
    )

    console.print()

    # Render output
    if output in ("cli", "all"):
        render_full_report(result)

    if output in ("json", "all"):
        from pinger.mouth.json_export import scan_result_to_json
        json_str = scan_result_to_json(result, indent=2 if output == "all" else None)
        if output == "json":
            # Pure JSON to stdout — no Rich formatting, clean for piping
            click.echo(json_str)
            progress_console.print(f"  ✅ [dim]{len(json_str):,} bytes JSON → stdout[/]")
        else:
            console.print("\n[bold cyan]JSON Output:[/]")
            console.print(f"[dim]{len(json_str):,} bytes of JSON generated[/]")

    if output == "md":
        console.print("[dim]Markdown export coming in Phase 6...[/]")

    if output == "html":
        console.print("[dim]HTML report coming in Phase 6...[/]")


# ── DOCTOR Command ────────────────────────────────────
@main.command()
def doctor() -> None:
    """🩺 Check system health and dependencies."""
    print_banner()
    console.print("  [bold]System Health Check[/]\n")

    checks: list[tuple[str, bool, str]] = []

    # Check Python
    py_ver = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    py_ok = sys.version_info >= (3, 11)
    checks.append(("Python", py_ok, f"v{py_ver}" + (" ✓" if py_ok else " (need 3.11+)")))

    # Check Git
    git_path = shutil.which("git")
    checks.append(("Git", git_path is not None, git_path or "Not found"))

    # Check GitPython
    try:
        import git
        checks.append(("GitPython", True, f"v{git.__version__}"))
    except ImportError:
        checks.append(("GitPython", False, "Not installed"))

    # Check Rich
    try:
        from importlib.metadata import version as pkg_version
        rich_ver = pkg_version("rich")
        checks.append(("Rich", True, f"v{rich_ver}"))
    except Exception:
        checks.append(("Rich", False, "Not installed"))

    # Check Click
    checks.append(("Click", True, f"v{click.__version__}"))

    # Check httpx
    try:
        import httpx
        checks.append(("httpx", True, f"v{httpx.__version__}"))
    except ImportError:
        checks.append(("httpx", False, "Not installed (needed for API calls)"))

    # Check Cerebras SDK
    try:
        import cerebras.cloud.sdk  # type: ignore
        checks.append(("Cerebras SDK", True, "Installed"))
    except ImportError:
        checks.append(("Cerebras SDK", False, "Not installed (needed for AI insights)"))

    # Check Cerebras API Key
    from pinger.utils.config import get_config_value
    cerebras_key = get_config_value("cerebras-key")
    checks.append(("Cerebras API Key", bool(cerebras_key), "Configured" if cerebras_key else "Not set (run: pinger config set cerebras-key <key>)"))

    # Check ~/.pinger directory
    from pinger.utils.config import PINGER_HOME
    checks.append(("PINGER Home", PINGER_HOME.exists(), str(PINGER_HOME)))

    # Check stored auth tokens
    from pinger.auth import list_tokens
    tokens = list_tokens()
    if tokens:
        providers = [t["provider"] for t in tokens]
        checks.append(("Auth Tokens", True, f"{', '.join(providers)} ({len(tokens)} stored)"))
    else:
        checks.append(("Auth Tokens", False, "None stored (run: pinger auth add <provider>)"))

    # Check cryptography
    try:
        import cryptography
        from importlib.metadata import version as pkg_version
        crypto_ver = pkg_version("cryptography")
        checks.append(("Cryptography", True, f"v{crypto_ver}"))
    except ImportError:
        checks.append(("Cryptography", False, "Not installed (needed for token encryption)"))

    # Render
    all_ok = True
    for name, ok, detail in checks:
        icon = "[green]✓[/]" if ok else "[red]✗[/]"
        style = "green" if ok else "red"
        console.print(f"  {icon} [bold]{name}[/] — [{style}]{detail}[/]")
        if not ok:
            all_ok = False

    console.print()
    if all_ok:
        console.print(Panel("  [bold green]All systems operational! 🚀[/]", border_style="green"))
    else:
        console.print(Panel("  [bold yellow]Some checks failed — see above.[/]", border_style="yellow"))
    console.print()


# ── CONFIG Command (placeholder for Phase 3) ──────────
@main.group()
def config() -> None:
    """⚙️ Manage PINGER configuration."""


@config.command("set")
@click.argument("key")
@click.argument("value")
def config_set(key: str, value: str) -> None:
    """Set a configuration value."""
    from pinger.utils.config import load_config, save_config
    cfg = load_config()
    cfg[key] = value
    save_config(cfg)
    console.print(f"  ✅ [bold]{key}[/] = [cyan]{value}[/]")


@config.command("show")
def config_show() -> None:
    """Show current configuration."""
    from pinger.utils.config import load_config
    cfg = load_config()
    if cfg:
        for k, v in cfg.items():
            display_v = v if "key" not in k.lower() else v[:8] + "..." + v[-4:]
            console.print(f"  [bold]{k}[/] = [cyan]{display_v}[/]")
    else:
        console.print("  [dim]No configuration set yet.[/]")


# ── AUTH Command ───────────────────────────────────────
@main.group()
def auth() -> None:
    """🔐 Manage authentication tokens for private repos."""


@auth.command("add")
@click.argument("provider", type=click.Choice(["github", "gitlab", "bitbucket"]))
@click.option("--token", "-t", prompt=True, hide_input=True, help="API token")
def auth_add(provider: str, token: str) -> None:
    """Store an authentication token (encrypted).

    The token is validated against the provider API before storing.

    Examples:

        pinger auth add github --token ghp_xxxxxxxxxxxx

        pinger auth add gitlab
    """
    from pinger.auth import store_token
    from pinger.auth.providers import validate_token

    with console.status(f"  Validating {provider} token...", spinner="dots"):
        result = asyncio.run(validate_token(provider, token))

    if result.valid:
        store_token(
            provider=provider,
            token=token,
            username=result.username,
            scopes=result.scopes,
        )
        console.print(f"  ✅ [bold green]Token validated![/]")
        console.print(f"     User: [cyan]{result.username}[/]")
        if result.scopes:
            console.print(f"     Scopes: [dim]{', '.join(result.scopes)}[/]")
        if result.rate_limit_remaining is not None:
            console.print(f"     Rate limit remaining: [dim]{result.rate_limit_remaining}[/]")
        console.print(f"  🔒 Encrypted and stored in [dim]~/.pinger/credentials.json[/]")
    else:
        console.print(f"  ❌ [bold red]Validation failed:[/] {result.error}")
        console.print(f"  Token was NOT stored.")


@auth.command("list")
def auth_list() -> None:
    """List stored credentials (tokens masked)."""
    from pinger.auth import list_tokens

    tokens = list_tokens()
    if not tokens:
        console.print("  [dim]No credentials stored. Run:[/] pinger auth add <provider>")
        return

    from rich.table import Table
    from rich import box

    table = Table(box=box.ROUNDED, border_style="dim", header_style="bold", padding=(0, 1))
    table.add_column("Provider", style="bold cyan", min_width=12)
    table.add_column("Username", min_width=16)
    table.add_column("Token", min_width=20)
    table.add_column("Scopes", style="dim", min_width=20)
    table.add_column("Added", style="dim", min_width=16)

    for t in tokens:
        table.add_row(
            t["provider"],
            t.get("username", ""),
            t.get("token_preview", "****"),
            ", ".join(t.get("scopes", [])),
            t.get("added_at", "")[:16],
        )

    console.print(table)


@auth.command("remove")
@click.argument("provider", type=click.Choice(["github", "gitlab", "bitbucket"]))
def auth_remove(provider: str) -> None:
    """Remove a stored token."""
    from pinger.auth import remove_token

    if remove_token(provider):
        console.print(f"  ✅ [bold]{provider}[/] token removed.")
    else:
        console.print(f"  [dim]No token stored for {provider}.[/]")


@auth.command("test")
@click.argument("provider", type=click.Choice(["github", "gitlab", "bitbucket"]))
def auth_test(provider: str) -> None:
    """Test a stored token by validating it against the API."""
    from pinger.auth import get_token
    from pinger.auth.providers import validate_token

    token = get_token(provider)
    if not token:
        console.print(f"  [dim]No token stored for {provider}. Run:[/] pinger auth add {provider}")
        return

    with console.status(f"  Testing {provider} token...", spinner="dots"):
        result = asyncio.run(validate_token(provider, token))

    if result.valid:
        console.print(f"  ✅ [bold green]{provider} token is valid![/]")
        console.print(f"     User: [cyan]{result.username}[/]")
        if result.rate_limit_remaining is not None:
            console.print(f"     Rate limit remaining: [dim]{result.rate_limit_remaining}[/]")
    else:
        console.print(f"  ❌ [bold red]Token invalid:[/] {result.error}")
        console.print(f"  Run: pinger auth remove {provider} && pinger auth add {provider}")


if __name__ == "__main__":
    main()
