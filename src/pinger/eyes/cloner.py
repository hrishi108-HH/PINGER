"""Git repository cloner.

Handles cloning repositories to temporary directories,
with support for public and private repos (token-authenticated).
"""

from __future__ import annotations

import shutil
import tempfile
from pathlib import Path

from git import Repo, GitCommandError
from rich.console import Console

from pinger.models.repo import RepoInfo
from pinger.utils.helpers import timer

console = Console()


class CloneError(Exception):
    """Raised when cloning fails."""


def _get_authenticated_url(repo_info: RepoInfo) -> str:
    """Try to inject a stored auth token into the clone URL.

    If a token is stored for the repo's provider, returns an
    authenticated URL.  Otherwise returns the original URL.
    """
    from pinger.auth import has_token, get_token
    from pinger.auth.providers import build_authenticated_url

    provider = repo_info.provider.value
    if has_token(provider):
        token = get_token(provider)
        if token:
            repo_info.is_private = True
            return build_authenticated_url(repo_info.url, provider, token)
    return repo_info.url


def clone_repo(repo_info: RepoInfo, depth: int | None = None) -> Path:
    """Clone a repository to a temporary directory.

    Automatically uses stored auth tokens for private repos.

    Args:
        repo_info: Repository information parsed from URL.
        depth: If set, do a shallow clone (--depth N). None = full clone.

    Returns:
        Path to the cloned repository root.

    Raises:
        CloneError: If cloning fails.
    """
    tmp_dir = Path(tempfile.mkdtemp(prefix=f"pinger_{repo_info.name}_"))

    clone_url = _get_authenticated_url(repo_info)

    clone_kwargs: dict = {
        "url": clone_url,
        "to_path": str(tmp_dir),
    }

    # Only specify branch if explicitly requested; otherwise let git use remote HEAD
    if repo_info.branch:
        clone_kwargs["branch"] = repo_info.branch

    if depth is not None:
        clone_kwargs["depth"] = depth

    try:
        with timer() as t:
            Repo.clone_from(**clone_kwargs)
        repo_info.clone_time_ms = t["ms"]
        repo_info.local_path = tmp_dir

        # If no branch was specified, detect the actual branch that was cloned
        if not repo_info.branch:
            try:
                cloned = Repo(str(tmp_dir))
                repo_info.branch = cloned.active_branch.name
            except Exception:
                repo_info.branch = "main"  # safe fallback

        return tmp_dir

    except GitCommandError as e:
        # Clean up on failure
        cleanup_repo(tmp_dir)

        error_msg = str(e)
        if "not found" in error_msg.lower() or "404" in error_msg:
            raise CloneError(
                f"Repository not found: {repo_info.full_name}\n"
                f"Check the URL or ensure you have access."
            ) from e
        elif "authentication" in error_msg.lower() or "403" in error_msg:
            raise CloneError(
                f"Authentication required for: {repo_info.full_name}\n"
                f"Run: pinger auth add {repo_info.provider.value} --token <your-token>"
            ) from e
        elif "branch" in error_msg.lower() or "remote ref" in error_msg.lower():
            raise CloneError(
                f"Branch '{repo_info.branch}' not found in {repo_info.full_name}\n"
                f"Try: pinger scan {repo_info.url} --branch main"
            ) from e
        else:
            raise CloneError(f"Failed to clone {repo_info.full_name}: {error_msg}") from e

    except Exception as e:
        cleanup_repo(tmp_dir)
        raise CloneError(f"Unexpected error cloning {repo_info.full_name}: {e}") from e


def clone_repo_shallow(repo_info: RepoInfo) -> Path:
    """Shallow clone (depth=1) — fast, no git history."""
    return clone_repo(repo_info, depth=1)


def cleanup_repo(path: Path) -> None:
    """Remove a cloned repository directory."""
    if path.exists():
        shutil.rmtree(path, ignore_errors=True)
