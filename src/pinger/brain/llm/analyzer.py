"""AI Analyzer — orchestrates all LLM-powered analysis.

This is the conductor. It takes the scan result, fires off
multiple LLM calls (summary, architecture, risk, recommendations,
roast), and assembles the AIInsights object.

Each analysis is independent and fails gracefully — if one call
errors out, the others still run.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from pinger.brain.llm.client import (
    CerebrasClient,
    LLMError,
    TokenUsage,
    FAST_MODEL,
)
from pinger.brain.llm.prompts import (
    build_summary_prompt,
    build_architecture_prompt,
    build_risk_prompt,
    build_recommendations_prompt,
    build_roast_prompt,
)
from pinger.models.repo import ScanResult


# ── AI Insights Data Model ────────────────────────────

@dataclass
class AIInsights:
    """All AI-generated insights for a repository."""

    summary: str = ""
    architecture_narrative: str = ""
    risk_assessment: str = ""
    recommendations: str = ""
    roast: str = ""

    # Metadata
    model_used: str = ""
    token_usage: TokenUsage = field(default_factory=TokenUsage)
    errors: list[str] = field(default_factory=list)
    enabled: bool = False

    @property
    def has_content(self) -> bool:
        """Whether any AI content was generated."""
        return bool(self.summary or self.architecture_narrative or self.risk_assessment)

    @property
    def success_count(self) -> int:
        """Number of successfully generated sections."""
        count = 0
        if self.summary: count += 1
        if self.architecture_narrative: count += 1
        if self.risk_assessment: count += 1
        if self.recommendations: count += 1
        if self.roast: count += 1
        return count

    @property
    def total_sections(self) -> int:
        return 5


# ── Analysis Task ──────────────────────────────────────

@dataclass
class _AnalysisTask:
    """A single LLM analysis task."""

    name: str
    prompt_builder: Callable
    field_name: str
    max_tokens: int
    temperature: float
    emoji: str


# Task definitions
_TASKS = [
    _AnalysisTask(
        name="Repository Summary",
        prompt_builder=build_summary_prompt,
        field_name="summary",
        max_tokens=300,
        temperature=0.3,
        emoji="📝",
    ),
    _AnalysisTask(
        name="Architecture Analysis",
        prompt_builder=build_architecture_prompt,
        field_name="architecture_narrative",
        max_tokens=500,
        temperature=0.3,
        emoji="🏗️",
    ),
    _AnalysisTask(
        name="Risk Assessment",
        prompt_builder=build_risk_prompt,
        field_name="risk_assessment",
        max_tokens=500,
        temperature=0.2,
        emoji="⚠️",
    ),
    _AnalysisTask(
        name="Recommendations",
        prompt_builder=build_recommendations_prompt,
        field_name="recommendations",
        max_tokens=600,
        temperature=0.3,
        emoji="💡",
    ),
    _AnalysisTask(
        name="Code Roast",
        prompt_builder=build_roast_prompt,
        field_name="roast",
        max_tokens=500,
        temperature=0.7,  # Higher temp for creativity 🔥
        emoji="🔥",
    ),
]


# ── Main Analyzer ──────────────────────────────────────

def analyze_with_ai(
    result: ScanResult,
    *,
    api_key: str | None = None,
    model: str | None = None,
    on_progress: Callable[[str, str, bool], None] | None = None,
    skip_roast: bool = False,
) -> AIInsights:
    """Run all AI analyses on the scan result.

    Args:
        result: The completed scan result with all heuristic analysis done
        api_key: Override API key (otherwise loaded from config)
        model: Override model (otherwise uses default)
        on_progress: Callback(task_name, emoji, success) for progress updates
        skip_roast: Skip the roast section (for serious mode)

    Returns:
        AIInsights with all generated content and usage stats
    """
    insights = AIInsights(enabled=True)

    # Initialize client
    try:
        client = CerebrasClient(api_key=api_key, model=model or "llama-3.3-70b")
        insights.model_used = client.model
    except LLMError as e:
        insights.errors.append(str(e))
        if on_progress:
            on_progress("AI Init", "❌", False)
        return insights

    # Run each task sequentially (could parallelize but sequential gives
    # better progress feedback and respects rate limits)
    tasks = _TASKS if not skip_roast else [t for t in _TASKS if t.field_name != "roast"]

    for task in tasks:
        try:
            messages = task.prompt_builder(result)

            content = client.chat(
                messages=messages,
                max_tokens=task.max_tokens,
                temperature=task.temperature,
                purpose=task.field_name,
            )

            setattr(insights, task.field_name, content)

            if on_progress:
                on_progress(task.name, task.emoji, True)

        except LLMError as e:
            insights.errors.append(f"{task.name}: {e}")
            if on_progress:
                on_progress(task.name, task.emoji, False)

    # Copy usage stats
    insights.token_usage = client.usage

    return insights
