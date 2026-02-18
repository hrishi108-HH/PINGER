"""Authentication token manager.

Handles encrypted storage, retrieval, and validation of
provider tokens (GitHub, GitLab, Bitbucket) in ~/.pinger/credentials.json.

Tokens are encrypted at rest using Fernet symmetric encryption
with a machine-derived key.
"""

from __future__ import annotations

import base64
import hashlib
import json
import platform
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from pinger.utils.config import CREDENTIALS_FILE, ensure_pinger_home


# ── Key Derivation ─────────────────────────────────────

def _get_machine_id() -> str:
    """Derive a stable machine identifier for key generation.

    Uses a combination of hostname + platform + MAC address to create
    a reproducible machine-specific seed. NOT meant to be cryptographically
    unbreakable — just enough to prevent casual credential theft if the
    file is copied to another machine.
    """
    parts = [
        platform.node(),           # hostname
        platform.system(),         # OS
        platform.machine(),        # arch
        str(uuid.getnode()),       # MAC address as int
    ]
    return "|".join(parts)


def _derive_key() -> bytes:
    """Derive a Fernet key from machine-specific data."""
    machine_id = _get_machine_id()
    # SHA-256 → 32 bytes → base64 encode → Fernet-compatible key
    digest = hashlib.sha256(machine_id.encode()).digest()
    return base64.urlsafe_b64encode(digest)


def _get_fernet() -> Fernet:
    """Get a Fernet instance with the machine-derived key."""
    return Fernet(_derive_key())


# ── Encrypt / Decrypt ──────────────────────────────────

def encrypt_token(token: str) -> str:
    """Encrypt a token string."""
    f = _get_fernet()
    return f.encrypt(token.encode()).decode()


def decrypt_token(encrypted: str) -> str:
    """Decrypt a token string."""
    f = _get_fernet()
    try:
        return f.decrypt(encrypted.encode()).decode()
    except InvalidToken:
        raise AuthError(
            "Failed to decrypt token — credentials may have been "
            "created on a different machine. Re-add the token."
        )


# ── Credential Storage ────────────────────────────────

class AuthError(Exception):
    """Raised for authentication errors."""


def _load_credentials() -> dict[str, Any]:
    """Load the raw credentials file."""
    if not CREDENTIALS_FILE.exists():
        return {"version": 1, "tokens": {}}
    try:
        data = json.loads(CREDENTIALS_FILE.read_text())
        if "tokens" not in data:
            data["tokens"] = {}
        return data
    except (json.JSONDecodeError, OSError):
        return {"version": 1, "tokens": {}}


def _save_credentials(data: dict[str, Any]) -> None:
    """Save the credentials file."""
    ensure_pinger_home()
    # Set restrictive permissions (owner read/write only)
    CREDENTIALS_FILE.write_text(json.dumps(data, indent=2))
    try:
        CREDENTIALS_FILE.chmod(0o600)
    except OSError:
        pass  # Windows may not support chmod


def store_token(
    provider: str,
    token: str,
    username: str = "",
    scopes: list[str] | None = None,
) -> None:
    """Encrypt and store a provider token.

    Args:
        provider: One of 'github', 'gitlab', 'bitbucket'.
        token: The raw API token.
        username: Optional username associated with the token.
        scopes: Optional list of token scopes.
    """
    creds = _load_credentials()
    creds["tokens"][provider] = {
        "token": encrypt_token(token),
        "added_at": datetime.now(timezone.utc).isoformat(),
        "username": username,
        "scopes": scopes or [],
    }
    _save_credentials(creds)


def get_token(provider: str) -> str | None:
    """Retrieve and decrypt a provider token.

    Returns None if no token is stored for this provider.
    """
    creds = _load_credentials()
    entry = creds.get("tokens", {}).get(provider)
    if not entry:
        return None
    try:
        return decrypt_token(entry["token"])
    except AuthError:
        return None


def get_token_info(provider: str) -> dict[str, Any] | None:
    """Get token metadata (without decrypting the token itself)."""
    creds = _load_credentials()
    entry = creds.get("tokens", {}).get(provider)
    if not entry:
        return None
    return {
        "provider": provider,
        "added_at": entry.get("added_at", "unknown"),
        "username": entry.get("username", ""),
        "scopes": entry.get("scopes", []),
        "token_preview": _token_preview(entry.get("token", "")),
    }


def _token_preview(encrypted_token: str) -> str:
    """Show first/last chars of decrypted token for identification."""
    try:
        raw = decrypt_token(encrypted_token)
        if len(raw) > 12:
            return f"{raw[:4]}...{raw[-4:]}"
        return "****"
    except AuthError:
        return "⚠ decrypt failed"


def list_tokens() -> list[dict[str, Any]]:
    """List all stored tokens with metadata (no secrets exposed)."""
    creds = _load_credentials()
    results = []
    for provider, entry in creds.get("tokens", {}).items():
        results.append({
            "provider": provider,
            "added_at": entry.get("added_at", "unknown"),
            "username": entry.get("username", ""),
            "scopes": entry.get("scopes", []),
            "token_preview": _token_preview(entry.get("token", "")),
        })
    return results


def remove_token(provider: str) -> bool:
    """Remove a stored token. Returns True if it existed."""
    creds = _load_credentials()
    if provider in creds.get("tokens", {}):
        del creds["tokens"][provider]
        _save_credentials(creds)
        return True
    return False


def has_token(provider: str) -> bool:
    """Check if a token exists for a provider."""
    creds = _load_credentials()
    return provider in creds.get("tokens", {})
