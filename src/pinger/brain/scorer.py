"""Health score calculator.

Combines security, quality, and maintenance signals into a single
overall health score for the repository.
"""

from __future__ import annotations

from datetime import datetime, timezone

from pinger.models.analysis import HealthScore, SecurityReport, QualityReport
from pinger.models.repo import GitHistory


def compute_health_score(
    security: SecurityReport,
    quality: QualityReport,
    git_history: GitHistory,
) -> HealthScore:
    """Compute the overall health score.

    Weights:
        Security:    40%
        Quality:     35%
        Maintenance: 25%
    """
    security_score = security.score
    quality_score = quality.quality_score
    maintenance_score = _compute_maintenance_score(git_history)

    total = int(
        security_score * 0.40
        + quality_score * 0.35
        + maintenance_score * 0.25
    )
    total = max(0, min(100, total))

    return HealthScore(
        total=total,
        security=security_score,
        quality=quality_score,
        maintenance=maintenance_score,
        grade=_score_to_grade(total),
    )


def _compute_maintenance_score(git_history: GitHistory) -> int:
    """Score based on git activity recency and contributor count."""
    if git_history.total_commits == 0:
        return 50  # Unknown — neutral

    score = 50  # Base

    # Recency bonus: last commit within...
    if git_history.last_commit_date:
        now = datetime.now(tz=timezone.utc)
        last = git_history.last_commit_date
        if last.tzinfo is None:
            # Make naive datetime timezone-aware
            last = last.replace(tzinfo=timezone.utc)
        days_since = (now - last).days

        if days_since <= 7:
            score += 25        # Active this week
        elif days_since <= 30:
            score += 20        # Active this month
        elif days_since <= 90:
            score += 10        # Active this quarter
        elif days_since <= 365:
            score += 0         # Active this year (neutral)
        else:
            score -= 15        # Inactive > 1 year

    # Contributor diversity bonus
    if git_history.total_contributors >= 10:
        score += 15
    elif git_history.total_contributors >= 5:
        score += 10
    elif git_history.total_contributors >= 2:
        score += 5
    # Bus factor: single contributor penalty
    if git_history.total_contributors == 1:
        score -= 5

    # Commit volume bonus (shows active development)
    if git_history.total_commits >= 500:
        score += 10
    elif git_history.total_commits >= 100:
        score += 5

    return max(0, min(100, score))


def _score_to_grade(score: int) -> str:
    """Convert a numeric score to a letter grade."""
    if score >= 95:
        return "A+"
    elif score >= 90:
        return "A"
    elif score >= 85:
        return "A-"
    elif score >= 80:
        return "B+"
    elif score >= 75:
        return "B"
    elif score >= 70:
        return "B-"
    elif score >= 65:
        return "C+"
    elif score >= 60:
        return "C"
    elif score >= 55:
        return "C-"
    elif score >= 50:
        return "D"
    elif score >= 40:
        return "D-"
    return "F"
