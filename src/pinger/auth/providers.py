"""Provider-specific token validation.

Validates tokens against GitHub, GitLab, and Bitbucket APIs
to verify they're working and detect available scopes.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx


@dataclass
class ValidationResult:
    """Result of a token validation attempt."""

    valid: bool
    provider: str
    username: str = ""
    scopes: list[str] | None = None
    error: str = ""
    rate_limit_remaining: int | None = None


# ── Timeout for all validation requests ────────────────
_TIMEOUT = httpx.Timeout(10.0, connect=5.0)


async def validate_github(token: str) -> ValidationResult:
    """Validate a GitHub personal access token."""
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.get(
                "https://api.github.com/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
            )

            if resp.status_code == 200:
                data = resp.json()
                scopes_header = resp.headers.get("x-oauth-scopes", "")
                scopes = [s.strip() for s in scopes_header.split(",") if s.strip()]
                rate_remaining = resp.headers.get("x-ratelimit-remaining")

                return ValidationResult(
                    valid=True,
                    provider="github",
                    username=data.get("login", ""),
                    scopes=scopes if scopes else ["fine-grained (no x-oauth-scopes)"],
                    rate_limit_remaining=int(rate_remaining) if rate_remaining else None,
                )
            elif resp.status_code == 401:
                return ValidationResult(
                    valid=False,
                    provider="github",
                    error="Invalid token — authentication failed (401)",
                )
            elif resp.status_code == 403:
                return ValidationResult(
                    valid=False,
                    provider="github",
                    error="Token forbidden — may lack required scopes (403)",
                )
            else:
                return ValidationResult(
                    valid=False,
                    provider="github",
                    error=f"Unexpected response: HTTP {resp.status_code}",
                )

    except httpx.ConnectError:
        return ValidationResult(
            valid=False,
            provider="github",
            error="Could not connect to api.github.com — check your network",
        )
    except httpx.TimeoutException:
        return ValidationResult(
            valid=False,
            provider="github",
            error="Connection to api.github.com timed out",
        )
    except Exception as e:
        return ValidationResult(
            valid=False,
            provider="github",
            error=f"Validation error: {e}",
        )


async def validate_gitlab(token: str) -> ValidationResult:
    """Validate a GitLab personal access token."""
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.get(
                "https://gitlab.com/api/v4/user",
                headers={"PRIVATE-TOKEN": token},
            )

            if resp.status_code == 200:
                data = resp.json()
                return ValidationResult(
                    valid=True,
                    provider="gitlab",
                    username=data.get("username", ""),
                    scopes=["api"],  # GitLab doesn't expose scopes in response
                )
            elif resp.status_code == 401:
                return ValidationResult(
                    valid=False,
                    provider="gitlab",
                    error="Invalid token — authentication failed (401)",
                )
            else:
                return ValidationResult(
                    valid=False,
                    provider="gitlab",
                    error=f"Unexpected response: HTTP {resp.status_code}",
                )

    except httpx.ConnectError:
        return ValidationResult(
            valid=False,
            provider="gitlab",
            error="Could not connect to gitlab.com — check your network",
        )
    except httpx.TimeoutException:
        return ValidationResult(
            valid=False,
            provider="gitlab",
            error="Connection to gitlab.com timed out",
        )
    except Exception as e:
        return ValidationResult(
            valid=False,
            provider="gitlab",
            error=f"Validation error: {e}",
        )


async def validate_bitbucket(token: str) -> ValidationResult:
    """Validate a Bitbucket app password."""
    # Bitbucket uses Basic auth with username:app-password
    # For now we just check if the token format looks right
    # Full validation requires username, which we'd need separately
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            # Try the 2.0 API with Bearer token
            resp = await client.get(
                "https://api.bitbucket.org/2.0/user",
                headers={"Authorization": f"Bearer {token}"},
            )

            if resp.status_code == 200:
                data = resp.json()
                return ValidationResult(
                    valid=True,
                    provider="bitbucket",
                    username=data.get("username", data.get("display_name", "")),
                    scopes=["authenticated"],
                )
            elif resp.status_code == 401:
                return ValidationResult(
                    valid=False,
                    provider="bitbucket",
                    error="Invalid token — authentication failed (401)",
                )
            else:
                return ValidationResult(
                    valid=False,
                    provider="bitbucket",
                    error=f"Unexpected response: HTTP {resp.status_code}",
                )

    except httpx.ConnectError:
        return ValidationResult(
            valid=False,
            provider="bitbucket",
            error="Could not connect to api.bitbucket.org — check your network",
        )
    except httpx.TimeoutException:
        return ValidationResult(
            valid=False,
            provider="bitbucket",
            error="Connection to api.bitbucket.org timed out",
        )
    except Exception as e:
        return ValidationResult(
            valid=False,
            provider="bitbucket",
            error=f"Validation error: {e}",
        )


async def validate_token(provider: str, token: str) -> ValidationResult:
    """Validate a token for the given provider."""
    validators = {
        "github": validate_github,
        "gitlab": validate_gitlab,
        "bitbucket": validate_bitbucket,
    }
    validator = validators.get(provider)
    if not validator:
        return ValidationResult(
            valid=False,
            provider=provider,
            error=f"Unknown provider: {provider}",
        )
    return await validator(token)


def build_authenticated_url(url: str, provider: str, token: str) -> str:
    """Inject a token into a clone URL for authenticated access.

    GitHub:    https://<token>@github.com/user/repo.git
    GitLab:    https://oauth2:<token>@gitlab.com/user/repo.git
    Bitbucket: https://x-token-auth:<token>@bitbucket.org/user/repo.git
    """
    if provider == "github":
        return url.replace("https://github.com", f"https://{token}@github.com")
    elif provider == "gitlab":
        return url.replace("https://gitlab.com", f"https://oauth2:{token}@gitlab.com")
    elif provider == "bitbucket":
        return url.replace(
            "https://bitbucket.org", f"https://x-token-auth:{token}@bitbucket.org"
        )
    return url
