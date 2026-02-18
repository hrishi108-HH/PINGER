"""Security scanner.

Scans repository files for security issues:
    - Hardcoded secrets (API keys, tokens, passwords)
    - .env file exposure
    - Docker security (root user, latest tags)
    - SQL injection patterns
    - CORS misconfiguration
    - Dependency security signals
    - CI/CD security issues
"""

from __future__ import annotations

import re
from pathlib import Path

from pinger.models.analysis import SecurityFinding, SecurityReport, Severity
from pinger.models.repo import FileManifest


# ── Secret patterns ────────────────────────────────────
# Each tuple: (name, regex, severity, recommendation)
SECRET_PATTERNS: list[tuple[str, str, Severity, str]] = [
    (
        "AWS Access Key",
        r'(?:AKIA|ABIA|ACCA|ASIA)[0-9A-Z]{16}',
        Severity.CRITICAL,
        "Rotate this key immediately and use environment variables or AWS IAM roles",
    ),
    (
        "AWS Secret Key",
        r'(?i)aws[_\-]?secret[_\-]?access[_\-]?key\s*[=:]\s*["\']?([A-Za-z0-9/+=]{40})',
        Severity.CRITICAL,
        "Rotate this key immediately. Use AWS Secrets Manager or env variables",
    ),
    (
        "GitHub Token",
        r'gh[pousr]_[A-Za-z0-9_]{36,}',
        Severity.CRITICAL,
        "Revoke this token at github.com/settings/tokens and use env variables",
    ),
    (
        "GitLab Token",
        r'glpat-[A-Za-z0-9\-_]{20,}',
        Severity.CRITICAL,
        "Revoke this token in GitLab settings and use CI/CD variables",
    ),
    (
        "Slack Token",
        r'xox[baprs]-[0-9a-zA-Z\-]{10,}',
        Severity.CRITICAL,
        "Revoke this Slack token and use environment variables",
    ),
    (
        "Generic API Key assignment",
        r'(?i)(?:api[_\-]?key|apikey|api_secret)\s*[=:]\s*["\']([a-zA-Z0-9_\-]{20,})["\']',
        Severity.HIGH,
        "Move API keys to environment variables or a secrets manager",
    ),
    (
        "Private Key",
        r'-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----',
        Severity.CRITICAL,
        "Remove private key from source. Use a key management system",
    ),
    (
        "Hardcoded password",
        r'(?i)(?:password|passwd|pwd)\s*[=:]\s*["\'](?![\s\*])[^"\']{8,}["\']',
        Severity.HIGH,
        "Never hardcode passwords. Use environment variables or a vault",
    ),
    (
        "Database connection string",
        r'(?:mongodb|postgres|mysql|redis|amqp)://[^\s"\']+:[^\s"\']+@',
        Severity.HIGH,
        "Use environment variables for database connection strings",
    ),
    (
        "JWT Secret / Signing Key",
        r'(?i)(?:jwt[_\-]?secret|signing[_\-]?key|secret[_\-]?key)\s*[=:]\s*["\']([a-zA-Z0-9_\-]{16,})["\']',
        Severity.HIGH,
        "Move JWT secrets to environment variables",
    ),
    (
        "Google API Key",
        r'AIza[0-9A-Za-z\-_]{35}',
        Severity.HIGH,
        "Restrict this API key in Google Cloud Console and use env variables",
    ),
    (
        "Stripe Key",
        r'(?:sk|pk)_(?:test|live)_[0-9a-zA-Z]{24,}',
        Severity.CRITICAL,
        "Rotate Stripe keys at dashboard.stripe.com and use env variables",
    ),
    (
        "SendGrid API Key",
        r'SG\.[a-zA-Z0-9_\-]{22}\.[a-zA-Z0-9_\-]{43}',
        Severity.HIGH,
        "Revoke and rotate this SendGrid API key",
    ),
    (
        "Twilio Auth Token",
        r'(?i)twilio[_\-]?auth[_\-]?token\s*[=:]\s*["\']([a-f0-9]{32})["\']',
        Severity.HIGH,
        "Rotate Twilio auth token and use environment variables",
    ),
    (
        "Heroku API Key",
        r'(?i)heroku[_\-]?api[_\-]?key\s*[=:]\s*["\']([a-f0-9\-]{36,})["\']',
        Severity.HIGH,
        "Rotate the Heroku API key and store securely",
    ),
]

# Files to skip during secret scanning
_SKIP_EXTENSIONS = {".lock", ".sum", ".min.js", ".min.css", ".map", ".woff", ".woff2",
                    ".ttf", ".ico", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp",
                    ".mp3", ".mp4", ".zip", ".tar", ".gz", ".pdf", ".exe", ".bin"}
_SKIP_FILENAMES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml",
                   "Cargo.lock", "go.sum", "poetry.lock", "Pipfile.lock",
                   "composer.lock", "Gemfile.lock"}

# Directories with test/example/doc data (lower confidence for secrets)
_TEST_DIRS = {"test", "tests", "spec", "specs", "__tests__", "testdata",
              "fixtures", "mock", "mocks", "example", "examples", "demo", "sample"}
_DOC_DIRS = {"docs", "doc", "documentation", "wiki", "guide", "guides",
             "tutorial", "tutorials", "man", "manual"}
# File extensions where "secrets" are almost always examples
_DOC_EXTENSIONS = {".rst", ".md", ".mdx", ".adoc", ".txt", ".html", ".htm"}

# ── SQL injection patterns ─────────────────────────────
SQL_INJECTION_PATTERNS: list[tuple[str, str]] = [
    (
        "String-concatenated SQL query",
        r'(?:execute|cursor\.execute|query|raw)\s*\(\s*["\'](?:SELECT|INSERT|UPDATE|DELETE|DROP)\s.*?\%s',
    ),
    (
        "f-string SQL query",
        r'(?:execute|cursor\.execute|query|raw)\s*\(\s*f["\'](?:SELECT|INSERT|UPDATE|DELETE)',
    ),
    (
        "String format SQL",
        r'(?:execute|cursor\.execute|query|raw)\s*\(\s*["\'](?:SELECT|INSERT|UPDATE|DELETE).*?\.format\s*\(',
    ),
]


def scan_security(repo_path: Path, manifest: FileManifest) -> SecurityReport:
    """Run all security checks on the repository.

    Args:
        repo_path: Path to the cloned repository root.
        manifest: Pre-built file manifest with file list.

    Returns:
        SecurityReport with all findings and computed score.
    """
    findings: list[SecurityFinding] = []

    # ── 1. Secret scanning ─────────────────────────
    findings.extend(_scan_secrets(repo_path, manifest))

    # ── 2. .env exposure check ─────────────────────
    env_findings, has_gitignore_env = _check_env_exposure(repo_path)
    findings.extend(env_findings)

    # ── 3. Docker security ─────────────────────────
    docker_findings, runs_as_root = _check_docker_security(repo_path)
    findings.extend(docker_findings)

    # ── 4. SQL injection patterns ──────────────────
    findings.extend(_scan_sql_injection(repo_path, manifest))

    # ── 5. CORS check ─────────────────────────────
    findings.extend(_check_cors(repo_path, manifest))

    # ── 6. CI/CD security ─────────────────────────
    findings.extend(_check_ci_security(repo_path))

    # ── 7. Positive signals ───────────────────────
    has_security_policy = (repo_path / "SECURITY.md").exists() or (repo_path / ".github" / "SECURITY.md").exists()
    has_dependabot = (repo_path / ".github" / "dependabot.yml").exists() or (repo_path / ".github" / "dependabot.yaml").exists() or (repo_path / "renovate.json").exists() or (repo_path / ".github" / "renovate.json").exists()
    has_secret_scanning = any(
        "secret" in (f.path.lower())
        for f in manifest.files
        if ".github" in f.path and f.path.endswith((".yml", ".yaml"))
    )

    # ── Compute score ─────────────────────────────
    score = _compute_score(
        findings,
        has_gitignore_env=has_gitignore_env,
        has_security_policy=has_security_policy,
        has_dependabot=has_dependabot,
        has_secret_scanning=has_secret_scanning,
        runs_as_root=runs_as_root,
    )

    grade = _score_to_grade(score)

    return SecurityReport(
        findings=findings,
        score=score,
        grade=grade,
        has_gitignore_env=has_gitignore_env,
        has_security_policy=has_security_policy,
        has_dependabot=has_dependabot,
        has_secret_scanning=has_secret_scanning,
        runs_as_root_docker=runs_as_root,
    )


# ── Scanning Implementations ──────────────────────────

def _scan_secrets(repo_path: Path, manifest: FileManifest) -> list[SecurityFinding]:
    """Scan source files for hardcoded secrets."""
    findings: list[SecurityFinding] = []

    for file_node in manifest.files:
        if file_node.is_binary or file_node.is_generated:
            continue
        if file_node.extension in _SKIP_EXTENSIONS:
            continue
        if file_node.name in _SKIP_FILENAMES:
            continue
        # Skip very large files
        if file_node.size_bytes > 500_000:
            continue

        file_path = repo_path / file_node.path
        if not file_path.exists():
            continue

        # Lower severity for test/example/doc directories
        path_parts = file_node.path.split("/")
        is_test_dir = any(part in _TEST_DIRS for part in path_parts)
        is_doc_dir = any(part in _DOC_DIRS for part in path_parts)
        is_doc_file = file_node.extension in _DOC_EXTENSIONS

        try:
            content = file_path.read_text(errors="ignore")
        except (OSError, PermissionError):
            continue

        for pattern_name, regex, base_severity, recommendation in SECRET_PATTERNS:
            for match in re.finditer(regex, content):
                # Find line number
                line_start = content.count("\n", 0, match.start()) + 1

                # Adjust severity: doc files/dirs get INFO (examples, not real secrets)
                severity = base_severity
                if (is_doc_dir or is_doc_file):
                    severity = Severity.INFO
                elif is_test_dir and severity == Severity.CRITICAL:
                    severity = Severity.MEDIUM
                elif is_test_dir and severity == Severity.HIGH:
                    severity = Severity.LOW

                # Redact the evidence
                evidence = _redact(match.group(0))

                findings.append(SecurityFinding(
                    title=f"{pattern_name} detected",
                    description=f"Potential {pattern_name.lower()} found in source code",
                    severity=severity,
                    category="secret",
                    file_path=file_node.path,
                    line_number=line_start,
                    evidence=evidence,
                    recommendation=recommendation,
                ))

        # Limit findings per file
        if len(findings) > 100:
            break

    return findings


def _check_env_exposure(repo_path: Path) -> tuple[list[SecurityFinding], bool]:
    """Check if .env files are properly gitignored."""
    findings: list[SecurityFinding] = []
    has_gitignore_env = False

    # Check .gitignore for .env patterns
    gitignore = repo_path / ".gitignore"
    if gitignore.exists():
        try:
            content = gitignore.read_text()
            env_patterns = [".env", "*.env", ".env.*", ".env.local"]
            has_gitignore_env = any(p in content for p in env_patterns)
        except OSError:
            pass

    if not has_gitignore_env:
        findings.append(SecurityFinding(
            title=".env not in .gitignore",
            description=".env file is not listed in .gitignore — environment secrets may be committed",
            severity=Severity.MEDIUM,
            category="env",
            file_path=".gitignore",
            recommendation="Add .env and .env.* to .gitignore",
        ))

    # Check if actual .env files exist in repo
    for env_file in repo_path.glob(".env*"):
        if env_file.is_file() and env_file.name != ".env.example" and env_file.name != ".env.template":
            findings.append(SecurityFinding(
                title=f"Environment file committed: {env_file.name}",
                description=f"The file {env_file.name} is present in the repository and may contain secrets",
                severity=Severity.HIGH,
                category="env",
                file_path=env_file.name,
                recommendation=f"Remove {env_file.name} from version control and add to .gitignore",
            ))

    return findings, has_gitignore_env


def _check_docker_security(repo_path: Path) -> tuple[list[SecurityFinding], bool]:
    """Check Docker files for security issues."""
    findings: list[SecurityFinding] = []
    runs_as_root = False

    for dockerfile_name in ("Dockerfile", "Containerfile"):
        df = repo_path / dockerfile_name
        if not df.exists():
            continue

        try:
            content = df.read_text()
            lines = content.splitlines()
        except OSError:
            continue

        has_user_directive = False
        for i, line in enumerate(lines, 1):
            stripped = line.strip()

            # Check for USER directive
            if stripped.upper().startswith("USER "):
                has_user_directive = True
                user_val = stripped[5:].strip()
                if user_val.lower() in ("root", "0"):
                    findings.append(SecurityFinding(
                        title="Docker container runs as root",
                        description="Container explicitly runs as root user",
                        severity=Severity.MEDIUM,
                        category="docker",
                        file_path=dockerfile_name,
                        line_number=i,
                        recommendation="Use a non-root user: USER appuser",
                    ))
                    runs_as_root = True

            # Check for :latest tag
            if stripped.upper().startswith("FROM "):
                image_ref = stripped[5:].strip().split()[0]
                if image_ref.endswith(":latest") or ":" not in image_ref:
                    if image_ref.lower() != "scratch":
                        findings.append(SecurityFinding(
                            title="Docker FROM uses :latest or no tag",
                            description=f"Using '{image_ref}' — unpinned image tags cause non-reproducible builds",
                            severity=Severity.LOW,
                            category="docker",
                            file_path=dockerfile_name,
                            line_number=i,
                            recommendation="Pin the image to a specific version tag",
                        ))

            # Check for secrets in ENV
            if stripped.upper().startswith("ENV "):
                if re.search(r'(?i)(password|secret|key|token)\s*=', stripped):
                    findings.append(SecurityFinding(
                        title="Potential secret in Dockerfile ENV",
                        description="Environment variable with sensitive name set in Dockerfile",
                        severity=Severity.MEDIUM,
                        category="docker",
                        file_path=dockerfile_name,
                        line_number=i,
                        evidence=_redact(stripped),
                        recommendation="Use Docker secrets or build args instead of ENV for sensitive values",
                    ))

        if not has_user_directive:
            findings.append(SecurityFinding(
                title="No USER directive in Dockerfile",
                description="Container will run as root by default (no USER directive found)",
                severity=Severity.LOW,
                category="docker",
                file_path=dockerfile_name,
                recommendation="Add 'USER nonroot' to run container as non-root",
            ))
            runs_as_root = True

    return findings, runs_as_root


def _scan_sql_injection(repo_path: Path, manifest: FileManifest) -> list[SecurityFinding]:
    """Scan for SQL injection patterns."""
    findings: list[SecurityFinding] = []

    code_extensions = {".py", ".js", ".ts", ".rb", ".php", ".java", ".go", ".rs"}

    for file_node in manifest.files:
        if file_node.is_binary or file_node.extension not in code_extensions:
            continue
        if file_node.size_bytes > 500_000:
            continue

        file_path = repo_path / file_node.path
        if not file_path.exists():
            continue

        try:
            content = file_path.read_text(errors="ignore")
        except OSError:
            continue

        for pattern_name, regex in SQL_INJECTION_PATTERNS:
            for match in re.finditer(regex, content, re.IGNORECASE):
                line_num = content.count("\n", 0, match.start()) + 1
                findings.append(SecurityFinding(
                    title="Potential SQL injection",
                    description=pattern_name,
                    severity=Severity.HIGH,
                    category="sql",
                    file_path=file_node.path,
                    line_number=line_num,
                    evidence=_redact(match.group(0)[:80]),
                    recommendation="Use parameterized queries instead of string concatenation/formatting",
                ))

    return findings


def _check_cors(repo_path: Path, manifest: FileManifest) -> list[SecurityFinding]:
    """Check for wildcard CORS configuration."""
    findings: list[SecurityFinding] = []

    cors_patterns = [
        (r'(?i)cors.*?\*', "Wildcard CORS (*)"),
        (r'(?i)Access-Control-Allow-Origin.*?\*', "Access-Control-Allow-Origin: *"),
        (r'allow_origins\s*=\s*\[.*?"\*"', "CORS allow_origins=['*']"),
    ]

    code_extensions = {".py", ".js", ".ts", ".rb", ".php", ".java", ".go",
                       ".yaml", ".yml", ".json", ".conf", ".toml"}

    for file_node in manifest.files:
        if file_node.is_binary or file_node.extension not in code_extensions:
            continue
        if file_node.size_bytes > 500_000:
            continue

        file_path = repo_path / file_node.path
        if not file_path.exists():
            continue

        try:
            content = file_path.read_text(errors="ignore")
        except OSError:
            continue

        for regex, description in cors_patterns:
            for match in re.finditer(regex, content):
                line_num = content.count("\n", 0, match.start()) + 1
                # Skip if in test files
                is_test = any(part in _TEST_DIRS for part in file_node.path.split("/"))
                if is_test:
                    continue

                findings.append(SecurityFinding(
                    title="Wildcard CORS detected",
                    description=description,
                    severity=Severity.MEDIUM,
                    category="cors",
                    file_path=file_node.path,
                    line_number=line_num,
                    recommendation="Restrict CORS to specific trusted origins instead of '*'",
                ))

    return findings


def _check_ci_security(repo_path: Path) -> list[SecurityFinding]:
    """Check CI/CD workflows for security issues."""
    findings: list[SecurityFinding] = []

    gha_dir = repo_path / ".github" / "workflows"
    if not gha_dir.is_dir():
        return findings

    for wf in sorted(gha_dir.glob("*.yml")) + sorted(gha_dir.glob("*.yaml")):
        try:
            content = wf.read_text()
            rel_path = f".github/workflows/{wf.name}"
        except OSError:
            continue

        # Check for overly permissive permissions
        if "permissions: write-all" in content:
            findings.append(SecurityFinding(
                title="Overly permissive CI permissions",
                description="Workflow uses 'permissions: write-all' — grants excessive access",
                severity=Severity.MEDIUM,
                category="ci",
                file_path=rel_path,
                recommendation="Use fine-grained permissions (contents: read, etc.)",
            ))

        # Check for unpinned third-party actions
        for m in re.finditer(r'uses:\s*(\S+)@(main|master|latest)', content):
            action = m.group(1)
            ref = m.group(2)
            if not action.startswith("actions/"):
                line_num = content.count("\n", 0, m.start()) + 1
                findings.append(SecurityFinding(
                    title="Unpinned third-party CI action",
                    description=f"Action '{action}@{ref}' is pinned to a branch, not a commit SHA",
                    severity=Severity.LOW,
                    category="ci",
                    file_path=rel_path,
                    line_number=line_num,
                    recommendation=f"Pin '{action}' to a specific commit SHA for supply chain security",
                ))

        # Check for secrets in workflow env
        for m in re.finditer(r'(?i)(?:password|secret|key|token)\s*:\s*["\']([^$][^"\']{8,})', content):
            line_num = content.count("\n", 0, m.start()) + 1
            findings.append(SecurityFinding(
                title="Potential hardcoded secret in CI workflow",
                description="A value that looks like a secret is hardcoded in the workflow file",
                severity=Severity.HIGH,
                category="ci",
                file_path=rel_path,
                line_number=line_num,
                evidence=_redact(m.group(0)),
                recommendation="Use GitHub Actions secrets (${{ secrets.SECRET_NAME }}) instead",
            ))

    return findings


# ── Score Computation ──────────────────────────────────

def _compute_score(
    findings: list[SecurityFinding],
    *,
    has_gitignore_env: bool,
    has_security_policy: bool,
    has_dependabot: bool,
    has_secret_scanning: bool,
    runs_as_root: bool,
) -> int:
    """Compute security score using the PLAN.md formula."""
    score = 100

    # Deductions per finding
    for f in findings:
        if f.severity == Severity.CRITICAL:
            score -= 15
        elif f.severity == Severity.HIGH:
            score -= 10
        elif f.severity == Severity.MEDIUM:
            score -= 5
        elif f.severity == Severity.LOW:
            score -= 2

    # Specific deductions
    if not has_gitignore_env:
        score -= 5
    if runs_as_root:
        score -= 3

    # Bonuses
    if has_security_policy:
        score += 3
    if has_dependabot:
        score += 5
    if has_secret_scanning:
        score += 3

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


def _redact(text: str, keep_start: int = 4, keep_end: int = 4) -> str:
    """Redact a secret string, keeping only start/end characters."""
    if len(text) <= keep_start + keep_end + 4:
        return "****"
    return f"{text[:keep_start]}{'*' * min(8, len(text) - keep_start - keep_end)}{text[-keep_end:]}"
