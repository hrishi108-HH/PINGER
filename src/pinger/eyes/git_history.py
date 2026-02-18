"""Git history parser.

Extracts commit history, contributors, and timeline data
from the cloned repository's git log.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from git import Repo
from git.exc import GitCommandError

from pinger.models.repo import ContributorStats, GitCommit, GitHistory


def parse_git_history(repo_path: Path, max_commits: int = 500) -> GitHistory:
    """Parse git history from a cloned repository.

    Args:
        repo_path: Path to the cloned repo root.
        max_commits: Maximum number of commits to process.

    Returns:
        GitHistory with commits, contributors, and timeline.
    """
    try:
        repo = Repo(repo_path)
    except Exception:
        return GitHistory()

    if repo.bare:
        return GitHistory()

    commits: list[GitCommit] = []
    author_stats: dict[str, dict] = defaultdict(
        lambda: {
            "name": "",
            "email": "",
            "count": 0,
            "first": None,
            "last": None,
            "added": 0,
            "deleted": 0,
        }
    )
    commits_by_month: Counter[str] = Counter()

    try:
        for i, commit in enumerate(repo.iter_commits(max_count=max_commits)):
            if i >= max_commits:
                break

            ts = datetime.fromtimestamp(commit.committed_date)
            author_name = commit.author.name or "Unknown"
            author_email = commit.author.email or ""
            month_key = ts.strftime("%Y-%m")

            gc = GitCommit(
                hash=commit.hexsha,
                short_hash=commit.hexsha[:7],
                author_name=author_name,
                author_email=author_email,
                timestamp=ts,
                message=commit.message.strip().split("\n")[0][:120],
                files_changed=0,
                insertions=0,
                deletions=0,
            )

            # Try to get diff stats (can be slow, so we do it lightly)
            try:
                if commit.parents:
                    diff = commit.stats.total
                    gc.files_changed = diff.get("files", 0)
                    gc.insertions = diff.get("insertions", 0)
                    gc.deletions = diff.get("deletions", 0)
                    # Capture changed file paths for Gource visualization
                    gc.changed_files = list(commit.stats.files.keys())[:20]
            except (GitCommandError, Exception):
                pass

            commits.append(gc)
            commits_by_month[month_key] += 1

            # Track author stats
            key = author_email or author_name
            a = author_stats[key]
            a["name"] = author_name
            a["email"] = author_email
            a["count"] += 1
            a["added"] += gc.insertions
            a["deleted"] += gc.deletions
            if a["first"] is None or ts < a["first"]:
                a["first"] = ts
            if a["last"] is None or ts > a["last"]:
                a["last"] = ts

    except (GitCommandError, Exception):
        pass

    # Build contributor list sorted by commit count
    contributors: list[ContributorStats] = []
    for data in sorted(author_stats.values(), key=lambda x: x["count"], reverse=True):
        contributors.append(
            ContributorStats(
                name=data["name"],
                email=data["email"],
                commit_count=data["count"],
                first_commit=data["first"],
                last_commit=data["last"],
                lines_added=data["added"],
                lines_deleted=data["deleted"],
            )
        )

    # Compute overall stats
    first_date = commits[-1].timestamp if commits else None
    last_date = commits[0].timestamp if commits else None

    return GitHistory(
        total_commits=len(commits),
        total_contributors=len(contributors),
        first_commit_date=first_date,
        last_commit_date=last_date,
        commits=commits,
        contributors=contributors,
        commits_by_month=dict(sorted(commits_by_month.items())),
    )
