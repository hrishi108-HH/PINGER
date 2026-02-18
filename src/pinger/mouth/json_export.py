"""JSON export — serialize a ScanResult to a JSON-serializable dict.

This is the critical bridge between the Python CLI and the Bun web server.
The Bun server spawns `pinger scan <url> --output json` and parses stdout.

Every dataclass, enum, datetime, and Path is recursively converted to
plain Python dicts/lists/strings that `json.dumps` can handle.
"""

from __future__ import annotations

import json
from dataclasses import asdict, fields, is_dataclass
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any

from pinger.models.repo import ScanResult


# ── Recursive Serializer ───────────────────────────────

def _serialize(obj: Any) -> Any:
    """Recursively convert an object to a JSON-serializable form."""
    if obj is None:
        return None
    if isinstance(obj, (str, int, float, bool)):
        return obj
    if isinstance(obj, Enum):
        return obj.value
    if isinstance(obj, datetime):
        return obj.isoformat()
    if isinstance(obj, Path):
        return str(obj)
    if isinstance(obj, dict):
        return {str(k): _serialize(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_serialize(item) for item in obj]
    if isinstance(obj, set):
        return [_serialize(item) for item in sorted(obj, key=str)]
    if is_dataclass(obj) and not isinstance(obj, type):
        # Convert dataclass to dict, but handle each field manually
        # so we can pick up dynamically-set attributes (like ai_insights)
        result: dict[str, Any] = {}
        for f in fields(obj):
            result[f.name] = _serialize(getattr(obj, f.name))
        # Also pick up dynamic attributes (ai_insights on AnalysisResult)
        for attr in getattr(obj, "__dict__", {}):
            if attr not in result and not attr.startswith("_"):
                result[attr] = _serialize(getattr(obj, attr))
        return result
    # Fallback — try str()
    return str(obj)


# ── Computed Properties ────────────────────────────────

def _add_computed_fields(data: dict[str, Any], result: ScanResult) -> dict[str, Any]:
    """Inject useful computed properties that the frontend needs.

    Dataclass @property fields are NOT included by dataclasses.asdict(),
    so we add them explicitly here.
    """
    # Repo-level computed
    data["repo"]["provider_name"] = result.repo.provider.value

    # Manifest computed
    data["manifest"]["total_size_mb"] = result.manifest.total_size_mb
    data["manifest"]["primary_language"] = result.manifest.primary_language

    # File nodes — add computed
    for f in data["manifest"]["files"]:
        f["directory"] = str(Path(f["path"]).parent)
        f["size_kb"] = round(f["size_bytes"] / 1024, 1) if f["size_bytes"] else 0

    # Version report computed
    data["version_report"]["total_sources"] = result.version_report.total_sources
    data["version_report"]["total_conflicts"] = result.version_report.total_conflicts
    data["version_report"]["has_conflicts"] = result.version_report.has_conflicts

    # Dependency report computed
    data["dependency_report"]["total"] = result.dependency_report.total
    data["dependency_report"]["pinned_count"] = result.dependency_report.pinned_count
    data["dependency_report"]["pinned_ratio"] = round(result.dependency_report.pinned_ratio, 3)

    # Security report computed
    sec = result.analysis.security
    data["analysis"]["security"]["critical_count"] = sec.critical_count
    data["analysis"]["security"]["high_count"] = sec.high_count
    data["analysis"]["security"]["medium_count"] = sec.medium_count
    data["analysis"]["security"]["low_count"] = sec.low_count
    data["analysis"]["security"]["total_findings"] = sec.total_findings
    data["analysis"]["security"]["score_color"] = sec.score_color

    # Quality report computed
    data["analysis"]["quality"]["quality_score"] = result.analysis.quality.quality_score

    # Health score computed
    health = result.analysis.health
    data["analysis"]["health"]["grade_color"] = health.grade_color
    data["analysis"]["health"]["grade_emoji"] = health.grade_emoji

    # AI insights computed (if present)
    ai = data["analysis"].get("ai_insights")
    if ai and isinstance(ai, dict):
        ai_obj = getattr(result.analysis, "ai_insights", None)
        if ai_obj:
            ai["has_content"] = ai_obj.has_content
            ai["success_count"] = ai_obj.success_count
            ai["total_sections"] = ai_obj.total_sections
            if hasattr(ai_obj, "token_usage") and ai_obj.token_usage:
                ai["token_usage"]["avg_time_ms"] = round(ai_obj.token_usage.avg_time_ms, 1)

    # Dependency display versions
    for dep in data["dependency_report"]["dependencies"]:
        vs = dep.get("version_spec", "")
        dep["display_version"] = "any" if not vs or vs == "*" else vs
        eco = dep.get("ecosystem", "unknown")
        icons = {"pypi": "🐍", "npm": "📦", "go": "🐹", "cargo": "🦀", "docker": "🐳"}
        dep["ecosystem_icon"] = icons.get(eco, "📎")

    # Version source major_minor
    for src in data["version_report"]["sources"]:
        normalized = src.get("normalized", "")
        parts = normalized.split(".")
        src["major_minor"] = f"{parts[0]}.{parts[1]}" if len(parts) >= 2 else normalized

    # Success flag
    data["success"] = result.success

    return data


# ── Public API ─────────────────────────────────────────

def scan_result_to_dict(result: ScanResult) -> dict[str, Any]:
    """Convert a ScanResult to a fully JSON-serializable dict.

    Includes all nested dataclasses, computed properties, and
    dynamically-attached fields like ai_insights.
    """
    data = _serialize(result)
    data = _add_computed_fields(data, result)
    return data


def scan_result_to_json(result: ScanResult, *, indent: int | None = None) -> str:
    """Convert a ScanResult to a JSON string.

    Args:
        result: The complete scan result
        indent: JSON indentation level (None for compact, 2 for pretty)

    Returns:
        JSON string ready for stdout or API response
    """
    data = scan_result_to_dict(result)
    return json.dumps(data, ensure_ascii=False, indent=indent, default=str)
