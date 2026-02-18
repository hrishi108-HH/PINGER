"""Prompt templates for LLM-powered analysis.

Each prompt is designed to extract maximum insight from the scan data.
The system prompt establishes PINGER's personality: sharp, technical,
opinionated, and useful. No fluff.
"""

from __future__ import annotations

from pinger.models.repo import ScanResult
from pinger.utils.helpers import format_number, format_size


# ── System Prompt ──────────────────────────────────────

SYSTEM_PROMPT = """\
You are PINGER, a senior codebase intelligence agent. You analyze repositories \
with the precision of a staff engineer and the bluntness of a code reviewer who \
has seen everything. You are:
- Technical and specific — cite file names, patterns, numbers
- Opinionated but fair — call out anti-patterns, praise good practices
- Concise — every sentence must earn its place
- Actionable — observations should lead to recommendations
- Format-aware — use markdown sparingly: **bold** for emphasis, bullet points for lists
Never introduce yourself. Never say "as an AI". Just deliver the analysis."""


# ── Data Serializers ───────────────────────────────────

def _build_repo_context(result: ScanResult) -> str:
    """Serialize scan data into a compact context block for the LLM."""
    m = result.manifest
    repo = result.repo
    analysis = result.analysis
    vr = result.version_report
    dr = result.dependency_report

    lines: list[str] = []

    # Basic info
    lines.append(f"REPOSITORY: {repo.full_name} ({repo.provider.value})")
    lines.append(f"BRANCH: {repo.branch}")
    lines.append(f"FILES: {m.total_files} | DIRS: {m.total_dirs} | LINES: {format_number(m.total_lines)} | SIZE: {format_size(m.total_size_bytes)}")

    # Languages
    if m.languages:
        lang_parts = [f"{l.language} ({l.percentage:.1f}%, {format_number(l.line_count)} lines)" for l in m.languages[:8]]
        lines.append(f"LANGUAGES: {', '.join(lang_parts)}")

    # Architecture
    arch = analysis.architecture
    if arch.pattern.value != "Unknown":
        lines.append(f"ARCHITECTURE: {arch.pattern.value} (confidence: {arch.confidence:.0%})")
        if arch.frameworks:
            fw_names = [f"{fw.name} ({fw.category})" for fw in arch.frameworks[:10]]
            lines.append(f"FRAMEWORKS: {', '.join(fw_names)}")
        if arch.entry_points:
            lines.append(f"ENTRY POINTS: {', '.join(arch.entry_points[:5])}")
        if arch.layer_summary:
            lines.append(f"LAYERS: {arch.layer_summary}")
        signals = []
        if arch.has_tests: signals.append("Tests")
        if arch.has_docs: signals.append("Docs")
        if arch.has_ci: signals.append("CI/CD")
        if arch.has_docker: signals.append("Docker")
        if arch.has_api_spec: signals.append("API Spec")
        if signals:
            lines.append(f"STRUCTURAL: {', '.join(signals)}")

    # Security
    sec = analysis.security
    lines.append(f"SECURITY: {sec.grade} ({sec.score}/100) — {sec.total_findings} findings")
    if sec.findings:
        for f in sec.findings[:8]:
            lines.append(f"  [{f.severity.value.upper()}] {f.title} — {f.file_path or 'n/a'}")
    sec_signals = []
    if sec.has_security_policy: sec_signals.append("+SECURITY.md")
    if sec.has_dependabot: sec_signals.append("+Dependabot")
    if sec.has_gitignore_env: sec_signals.append("+.env gitignored")
    if not sec.has_security_policy: sec_signals.append("-No SECURITY.md")
    if sec.runs_as_root_docker: sec_signals.append("-Docker root")
    if sec_signals:
        lines.append(f"SECURITY SIGNALS: {', '.join(sec_signals)}")

    # Quality
    qual = analysis.quality
    lines.append(f"QUALITY: {qual.quality_score}/100")
    present = [s.name for s in qual.signals if s.present]
    absent = [s.name for s in qual.signals if not s.present and s.impact == "negative"]
    if present:
        lines.append(f"QUALITY PRESENT: {', '.join(present)}")
    if absent:
        lines.append(f"QUALITY MISSING: {', '.join(absent)}")
    if qual.test_ratio > 0:
        lines.append(f"TEST RATIO: {qual.test_ratio:.0%}")
    if qual.max_file_lines > 0:
        lines.append(f"LARGEST FILE: {qual.max_file_path} ({format_number(qual.max_file_lines)} lines)")

    # Health
    health = analysis.health
    if health.total > 0:
        lines.append(f"HEALTH: {health.grade} ({health.total}/100) — Security:{health.security} Quality:{health.quality} Maintenance:{health.maintenance}")

    # Versions
    if vr.sources:
        for lang in vr.languages_detected[:5]:
            sources = vr.sources_for_language(lang)
            if sources:
                ver_parts = [f"{s.source_file}:{s.normalized}" for s in sources[:3]]
                lines.append(f"VERSION {lang}: {', '.join(ver_parts)}")
    if vr.conflicts:
        for c in vr.conflicts[:3]:
            lines.append(f"VERSION CONFLICT: {c.description}")

    # Dependencies
    if dr.dependencies:
        lines.append(f"DEPENDENCIES: {dr.total} total ({len(dr.runtime_deps)} runtime, {len(dr.dev_deps)} dev) — {dr.pinned_ratio:.0%} pinned")

    # Git history
    gh = m.git_history
    if gh.total_commits > 0:
        lines.append(f"GIT: {format_number(gh.total_commits)} commits, {gh.total_contributors} contributors")
        if gh.first_commit_date and gh.last_commit_date:
            lines.append(f"ACTIVE: {gh.first_commit_date.strftime('%b %Y')} → {gh.last_commit_date.strftime('%b %Y')}")
        if gh.contributors:
            top = gh.contributors[:5]
            top_parts = [f"{c.name} ({c.commit_count})" for c in top]
            lines.append(f"TOP AUTHORS: {', '.join(top_parts)}")

    # Top-level structure
    if m.top_level_dirs:
        lines.append(f"TOP DIRS: {', '.join(sorted(m.top_level_dirs)[:15])}")

    return "\n".join(lines)


# ── Prompt Builders ────────────────────────────────────

def build_summary_prompt(result: ScanResult) -> list[dict[str, str]]:
    """Build prompt for the one-paragraph repo summary."""
    context = _build_repo_context(result)
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"""\
Based on this scan data, write a sharp 3-4 sentence summary of this repository.
Cover: what it IS, its primary language/framework stack, its scale (files, lines, contributors),
and one notable characteristic (good or bad). Be specific — mention real framework names and numbers.

{context}"""},
    ]


def build_architecture_prompt(result: ScanResult) -> list[dict[str, str]]:
    """Build prompt for architecture narrative."""
    context = _build_repo_context(result)
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"""\
Write a technical architecture narrative for this repository. Cover:
1. The overall architecture pattern and WHY it fits this classification
2. Key frameworks and how they interconnect
3. The directory structure philosophy (monorepo? flat? layered?)
4. Entry points and how a new developer would navigate this codebase
5. Any architectural strengths or red flags

Keep it to 5-8 sentences. Be specific — cite directories and frameworks by name.

{context}"""},
    ]


def build_risk_prompt(result: ScanResult) -> list[dict[str, str]]:
    """Build prompt for risk assessment."""
    context = _build_repo_context(result)
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"""\
Analyze the risk profile of this repository. Produce a structured assessment:

**Risk Level**: [LOW / MEDIUM / HIGH / CRITICAL] with a one-line justification

**Top Risks** (3-5 bullet points, ordered by severity):
Each risk should cite specific evidence from the scan data.

**Positive Signals** (2-3 bullet points):
What this repo does RIGHT that reduces risk.

Consider: security findings, missing quality signals, dependency management,
test coverage, documentation gaps, maintenance activity, and version conflicts.

{context}"""},
    ]


def build_recommendations_prompt(result: ScanResult) -> list[dict[str, str]]:
    """Build prompt for actionable recommendations."""
    context = _build_repo_context(result)
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"""\
Based on this scan, produce the TOP 5 actionable recommendations for this repository,
ordered by impact (highest first). For each recommendation:

1. **Title** — short imperative (e.g. "Add type checking")
2. **Why** — one sentence explaining the impact
3. **How** — concrete first step (mention specific tools, files, or commands)

Focus on what would move the needle most. Don't recommend things the repo already has.
Be practical — recommend tools and patterns appropriate for the detected stack.

{context}"""},
    ]


def build_roast_prompt(result: ScanResult) -> list[dict[str, str]]:
    """Build prompt for the legendary PINGER roast. 🔥

    This is the fun one. A brutally honest, entertaining code review
    that developers actually enjoy reading.
    """
    context = _build_repo_context(result)
    return [
        {"role": "system", "content": """\
You are PINGER in ROAST MODE. You're a legendary senior engineer who reviews code \
with surgical precision and devastating wit. Think: if Linus Torvalds reviewed \
your GitHub repo after three espressos. You are:
- Brutally honest but never cruel — you roast the CODE, not the developer
- Technically precise — every joke is backed by real data
- Actually helpful — beneath the burns are genuine insights
- Entertaining — developers should screenshot and share your roasts
Use fire emoji 🔥 sparingly but effectively. Drop one-liners that hit hard."""},
        {"role": "user", "content": f"""\
ROAST this repository. Give it the full treatment:

1. **The Verdict** — A devastating one-liner summary (make it quotable)
2. **The Good** — 2-3 things done right (even roasts need balance)
3. **The Bad** — 3-4 specific roasts backed by data (cite files, numbers, patterns)
4. **The Score** — Rate it "would you merge this?" on a scale of LGTM/Needs Work/Request Changes/Close PR
5. **Final Words** — One sentence of genuine advice, no jokes

Keep the total to about 12-15 sentences. Quality over quantity.

{context}"""},
    ]
