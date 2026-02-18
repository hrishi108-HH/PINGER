"""Analysis data models.

Data models for the Brain layer: security findings, architecture detection,
code quality heuristics, and the final health score.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


# ── Security ───────────────────────────────────────────

class Severity(str, Enum):
    """Severity level for findings."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


@dataclass
class SecurityFinding:
    """A single security finding (secret, vulnerability, bad practice)."""

    title: str
    description: str
    severity: Severity
    category: str           # e.g. "secret", "docker", "cors", "sql", "dependency"
    file_path: str = ""
    line_number: int = 0
    evidence: str = ""      # Redacted snippet showing the issue
    recommendation: str = ""

    @property
    def severity_icon(self) -> str:
        icons = {
            Severity.CRITICAL: "🔴",
            Severity.HIGH: "🟠",
            Severity.MEDIUM: "🟡",
            Severity.LOW: "🔵",
            Severity.INFO: "⚪",
        }
        return icons.get(self.severity, "⚪")

    @property
    def severity_color(self) -> str:
        colors = {
            Severity.CRITICAL: "bold red",
            Severity.HIGH: "red",
            Severity.MEDIUM: "yellow",
            Severity.LOW: "cyan",
            Severity.INFO: "dim",
        }
        return colors.get(self.severity, "white")


@dataclass
class SecurityReport:
    """Complete security analysis report."""

    findings: list[SecurityFinding] = field(default_factory=list)
    score: int = 100        # 0-100, starts at 100 with deductions
    grade: str = "A+"       # A+ to F

    # Boolean checks
    has_gitignore_env: bool = False
    has_security_policy: bool = False
    has_dependabot: bool = False
    has_secret_scanning: bool = False
    runs_as_root_docker: bool = False

    @property
    def critical_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == Severity.CRITICAL)

    @property
    def high_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == Severity.HIGH)

    @property
    def medium_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == Severity.MEDIUM)

    @property
    def low_count(self) -> int:
        return sum(1 for f in self.findings if f.severity == Severity.LOW)

    @property
    def total_findings(self) -> int:
        return len(self.findings)

    @property
    def score_color(self) -> str:
        if self.score >= 90:
            return "green"
        elif self.score >= 70:
            return "yellow"
        elif self.score >= 50:
            return "red"
        return "bold red"


# ── Architecture ───────────────────────────────────────

class ArchitecturePattern(str, Enum):
    """Detected architecture patterns."""

    MONOLITH = "Monolith"
    MICROSERVICE = "Microservice"
    MVC = "MVC"
    API_SERVER = "API Server"
    CLI_TOOL = "CLI Tool"
    LIBRARY = "Library / Package"
    FULL_STACK = "Full-Stack App"
    STATIC_SITE = "Static Site"
    DATA_PIPELINE = "Data Pipeline"
    ML_PROJECT = "ML / Data Science"
    SERVERLESS = "Serverless"
    UNKNOWN = "Unknown"


@dataclass
class FrameworkSignal:
    """A detected framework or technology."""

    name: str               # e.g. "FastAPI", "React", "Django"
    category: str           # e.g. "web", "test", "orm", "build"
    confidence: float = 1.0 # 0.0-1.0
    source_file: str = ""   # Where it was detected
    emoji: str = "🔧"


@dataclass
class ArchitectureReport:
    """Architecture analysis results."""

    pattern: ArchitecturePattern = ArchitecturePattern.UNKNOWN
    confidence: float = 0.0
    description: str = ""
    frameworks: list[FrameworkSignal] = field(default_factory=list)
    entry_points: list[str] = field(default_factory=list)
    has_tests: bool = False
    has_docs: bool = False
    has_ci: bool = False
    has_docker: bool = False
    has_api_spec: bool = False  # OpenAPI, GraphQL schema
    layer_summary: str = ""     # e.g. "Frontend + Backend + Database"


# ── Code Quality ───────────────────────────────────────

@dataclass
class QualitySignal:
    """A single code quality signal."""

    name: str
    present: bool
    description: str = ""
    impact: str = "neutral"  # "positive", "negative", "neutral"
    emoji: str = "📋"


@dataclass
class QualityReport:
    """Code quality heuristics report."""

    signals: list[QualitySignal] = field(default_factory=list)
    test_ratio: float = 0.0        # test files / total files
    doc_ratio: float = 0.0         # doc files / total files
    avg_file_size_lines: float = 0.0
    max_file_lines: int = 0
    max_file_path: str = ""
    has_type_checking: bool = False
    has_linter: bool = False
    has_formatter: bool = False
    has_pre_commit: bool = False

    @property
    def quality_score(self) -> int:
        """Compute a 0-100 quality score from signals."""
        score = 30  # base — must earn the rest
        for s in self.signals:
            if s.present and s.impact == "positive":
                score += 6
            elif s.present and s.impact == "neutral":
                score += 2
            elif not s.present and s.impact == "negative":
                score -= 4
        # Bonus for high test ratio
        if self.test_ratio >= 0.3:
            score += 5
        elif self.test_ratio >= 0.1:
            score += 2
        # Penalty for very large files (>1000 lines)
        if self.max_file_lines > 1500:
            score -= 3
        elif self.max_file_lines > 1000:
            score -= 1
        return max(0, min(100, score))


# ── Health Score ───────────────────────────────────────

@dataclass
class HealthScore:
    """Overall repository health score."""

    total: int = 0           # 0-100
    security: int = 0        # 0-100
    quality: int = 0         # 0-100
    maintenance: int = 0     # 0-100 (based on git activity)
    grade: str = "?"

    @property
    def grade_color(self) -> str:
        if self.total >= 90:
            return "bold green"
        elif self.total >= 80:
            return "green"
        elif self.total >= 70:
            return "yellow"
        elif self.total >= 50:
            return "red"
        return "bold red"

    @property
    def grade_emoji(self) -> str:
        if self.total >= 90:
            return "🏆"
        elif self.total >= 80:
            return "✅"
        elif self.total >= 70:
            return "⚠️"
        elif self.total >= 50:
            return "🔶"
        return "🔴"


# ── Unified Analysis Result ───────────────────────────

@dataclass
class AnalysisResult:
    """Complete analysis result from the Brain layer."""

    security: SecurityReport = field(default_factory=SecurityReport)
    architecture: ArchitectureReport = field(default_factory=ArchitectureReport)
    # ai_insights is set dynamically after LLM analysis (to avoid circular import)
    # Type: pinger.brain.llm.analyzer.AIInsights
    quality: QualityReport = field(default_factory=QualityReport)
    health: HealthScore = field(default_factory=HealthScore)
