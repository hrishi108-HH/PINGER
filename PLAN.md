# 🧠 PINGER — Codebase Intelligence Agent

> **Drop a repo URL. Get a full intelligence report.**
> Architecture, versions, security, visualizations, AI insights — in seconds.

---

## 📌 What is PINGER?

PINGER is a **CLI-first codebase intelligence agent** that clones/analyzes any GitHub, GitLab, or Bitbucket repository and generates a comprehensive intelligence report. It combines static analysis, version detection, dependency auditing, and LLM-powered insights into a single beautiful output.

**One command. Full intelligence.**

```bash
pinger scan https://github.com/fastapi/fastapi
```

---

## 🏗️ Architecture — The 3-Layer Design

```
┌─────────────────────────────────────────────────────────┐
│                    🖥️  CLI Interface                     │
│              (click + rich terminal UI)                  │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌──────────┐   ┌──────────┐   ┌──────────────────┐    │
│  │  👁️ EYES │ → │ 🧠 BRAIN │ → │  👄 MOUTH        │    │
│  │ Extract  │   │ Analyze  │   │ Report & Render  │    │
│  └──────────┘   └──────────┘   └──────────────────┘    │
│                                                         │
│  Layer 1:        Layer 2:        Layer 3:               │
│  - Clone repo    - Cerebras LLM  - CLI rich report     │
│  - Walk files    - Score engine   - HTML report         │
│  - Parse configs - Pattern match  - Markdown export     │
│  - Extract deps  - CVE lookup     - JSON data dump      │
│  - Detect vers.  - Architecture   - D3.js visuals       │
│  - Git history     detection      - Gource animation    │
│  - Auth/tokens                                          │
│                                                         │
├─────────────────────────────────────────────────────────┤
│              🔐 Auth & Token Manager                     │
│         (~/.pinger/credentials.json)                    │
└─────────────────────────────────────────────────────────┘
```

### Data Flow

```
User Input (repo URL)
    │
    ▼
┌─ EYES ──────────────────────────────────┐
│  1. Authenticate (if private repo)      │
│  2. Clone repo to temp dir              │
│  3. Walk file tree → file manifest      │
│  4. Parse package files → dependencies  │
│  5. Detect language versions            │
│  6. Extract git log → commit history    │
│  7. Scan for secrets/env patterns       │
└──────────────┬──────────────────────────┘
               │ Raw Data (JSON)
               ▼
┌─ BRAIN ─────────────────────────────────┐
│  1. Language distribution analysis      │
│  2. Architecture pattern detection      │
│  3. Version cross-referencing           │
│  4. Dependency health + CVE check       │
│  5. Security posture scoring            │
│  6. Code quality heuristics             │
│  7. Send context → Cerebras LLM        │
│  8. LLM returns AI insights            │
│  9. Compute overall health score        │
└──────────────┬──────────────────────────┘
               │ Intelligence Report (JSON)
               ▼
┌─ MOUTH ─────────────────────────────────┐
│  1. Rich CLI output (tables, colors)    │
│  2. HTML report (D3.js + Gource)        │
│  3. Markdown summary                    │
│  4. JSON data export                    │
└─────────────────────────────────────────┘
```

---

## 🛠️ Technology Stack

### Core Runtime

| Technology | Version | Purpose |
|-----------|---------|---------|
| **Python** | 3.11+ | Core language |
| **Click** | 8.x | CLI framework |
| **Rich** | 13.x | Terminal formatting (tables, progress bars, panels, trees) |

### Data Extraction

| Technology | Version | Purpose |
|-----------|---------|---------|
| **GitPython** | 3.x | Clone repos, parse git log, extract commit history |
| **httpx** | 0.27+ | Async HTTP client for GitHub/GitLab/Bitbucket APIs |
| **PyYAML** | 6.x | Parse YAML configs (CI workflows, docker-compose) |
| **toml** | 0.10+ | Parse pyproject.toml, Cargo.toml |

### Intelligence & LLM

| Technology | Version | Purpose |
|-----------|---------|---------|
| **Cerebras Cloud SDK** | latest | LLM inference (ultra-fast, OpenAI-compatible) |
| **Cerebras Model** | `llama-4-scout-17b-16e-instruct` | AI analysis, insights, architecture detection |

### Security & Auth

| Technology | Version | Purpose |
|-----------|---------|---------|
| **cryptography** | 41.x | Encrypt stored tokens at rest |
| **keyring** (optional) | 25.x | OS keychain integration |

### Report Generation

| Technology | Version | Purpose |
|-----------|---------|---------|
| **Jinja2** | 3.x | HTML report templating |
| **D3.js** | 7.x | Interactive visualizations (bundled in HTML) |
| **Canvas 2D** | native | Gource-like git history animation |

### Development & Testing

| Technology | Version | Purpose |
|-----------|---------|---------|
| **pytest** | 8.x | Unit & integration tests |
| **pytest-asyncio** | 0.23+ | Async test support |
| **ruff** | latest | Linting & formatting |
| **mypy** | 1.8+ | Type checking |
| **hatchling** | latest | Build system |

---

## 📂 Project Structure

```
PINGER/
│
├── pyproject.toml              # Project config, deps, build system
├── README.md                   # Project overview & usage
├── PLAN.md                     # This file
├── LICENSE                     # MIT License
├── .gitignore
│
├── demo/                       # Interactive demo (what you saw!)
│   └── index.html              # Standalone demo with D3.js + Gource
│
├── src/
│   └── pinger/
│       ├── __init__.py          # Package init, version
│       ├── __main__.py          # `python -m pinger` entry
│       ├── cli.py               # Click CLI — all commands
│       │
│       ├── auth/                # 🔐 Authentication Layer
│       │   ├── __init__.py
│       │   ├── manager.py       # Token CRUD, encryption, storage
│       │   └── providers.py     # GitHub, GitLab, Bitbucket API auth
│       │
│       ├── eyes/                # 👁️ Layer 1 — Extraction
│       │   ├── __init__.py
│       │   ├── cloner.py        # Git clone + temp dir management
│       │   ├── walker.py        # File tree traversal + manifest
│       │   ├── parsers/         # Config file parsers
│       │   │   ├── __init__.py
│       │   │   ├── python.py    # pyproject.toml, setup.py, requirements.txt
│       │   │   ├── javascript.py # package.json, tsconfig.json
│       │   │   ├── go.py        # go.mod, go.sum
│       │   │   ├── rust.py      # Cargo.toml
│       │   │   ├── docker.py    # Dockerfile, docker-compose.yml
│       │   │   └── ci.py        # GitHub Actions, GitLab CI, etc.
│       │   ├── versions.py      # Version detection & cross-referencing
│       │   ├── deps.py          # Dependency extraction
│       │   └── git_history.py   # Commit log, contributors, timeline
│       │
│       ├── brain/               # 🧠 Layer 2 — Analysis
│       │   ├── __init__.py
│       │   ├── analyzer.py      # Main analysis orchestrator
│       │   ├── architecture.py  # Architecture pattern detection
│       │   ├── security.py      # Security scanning + scoring
│       │   ├── quality.py       # Code quality heuristics
│       │   ├── scorer.py        # Health score computation
│       │   └── llm/
│       │       ├── __init__.py
│       │       ├── client.py    # Cerebras SDK wrapper
│       │       └── prompts.py   # LLM prompt templates
│       │
│       ├── mouth/               # 👄 Layer 3 — Output
│       │   ├── __init__.py
│       │   ├── cli_report.py    # Rich terminal output
│       │   ├── html_report.py   # Jinja2 HTML generation
│       │   ├── md_report.py     # Markdown export
│       │   ├── json_export.py   # Raw JSON data dump
│       │   └── templates/
│       │       ├── report.html.j2   # Main HTML template
│       │       ├── components/      # Jinja2 partial components
│       │       │   ├── header.html.j2
│       │       │   ├── scores.html.j2
│       │       │   ├── tech_stack.html.j2
│       │       │   ├── architecture.html.j2
│       │       │   ├── security.html.j2
│       │       │   ├── insights.html.j2
│       │       │   └── visualizations.html.j2
│       │       └── assets/
│       │           ├── charts.js    # D3.js chart renderers
│       │           ├── gource.js    # Gource canvas animation
│       │           └── style.css    # Report styles
│       │
│       ├── models/              # 📦 Data Models
│       │   ├── __init__.py
│       │   ├── repo.py          # RepoInfo, FileManifest
│       │   ├── analysis.py      # AnalysisResult, Score
│       │   ├── version.py       # VersionDetection, VersionConflict
│       │   ├── dependency.py    # Dependency, VulnerabilityInfo
│       │   └── report.py        # IntelligenceReport (final output)
│       │
│       └── utils/               # 🔧 Shared Utilities
│           ├── __init__.py
│           ├── config.py        # App config, paths (~/.pinger/)
│           ├── constants.py     # Language colors, file extensions map
│           └── helpers.py       # Common helpers
│
└── tests/
    ├── conftest.py
    ├── test_cli.py
    ├── test_auth/
    │   └── test_manager.py
    ├── test_eyes/
    │   ├── test_walker.py
    │   ├── test_versions.py
    │   └── test_parsers.py
    ├── test_brain/
    │   ├── test_analyzer.py
    │   ├── test_security.py
    │   └── test_llm.py
    └── test_mouth/
        ├── test_cli_report.py
        └── test_html_report.py
```

**Total: ~40 files** (lean but complete)

---

## 🎯 CLI Commands

```bash
# ===== MAIN COMMANDS =====

# Scan a public repo
pinger scan https://github.com/fastapi/fastapi

# Scan a private repo (uses stored token)
pinger scan https://github.com/company/private-repo

# Scan with specific output format
pinger scan <url> --output html          # Generate HTML report
pinger scan <url> --output md            # Markdown summary
pinger scan <url> --output json          # Raw JSON data
pinger scan <url> --output all           # Everything

# Scan with custom options
pinger scan <url> --depth shallow        # Skip git history deep dive
pinger scan <url> --no-ai               # Skip LLM analysis
pinger scan <url> --branch develop       # Specific branch
pinger scan <url> --open                # Auto-open HTML report

# ===== AUTH COMMANDS =====

# Store a GitHub token
pinger auth add github --token ghp_xxxxxxxxxxxx

# Store GitLab token
pinger auth add gitlab --token glpat-xxxxxxxxxxxx

# Store Bitbucket token
pinger auth add bitbucket --token xxxxxxxxxxxx

# List stored credentials
pinger auth list

# Remove a credential
pinger auth remove github

# Test authentication
pinger auth test github

# ===== CONFIG COMMANDS =====

# Set Cerebras API key
pinger config set cerebras-key csk-xxxxxxxxxxxx

# Set default output format
pinger config set output html

# View current config
pinger config show

# ===== UTILITY COMMANDS =====

# Show version
pinger --version

# Health check (verify all systems)
pinger doctor
```

---

## 🔐 Authentication System

### Token Storage

```
~/.pinger/
├── credentials.json     # Encrypted tokens
├── config.json          # User preferences
└── cache/               # Cached scan results
    └── <repo-hash>/
        ├── manifest.json
        └── report.json
```

### credentials.json (encrypted at rest)

```json
{
    "version": 1,
    "tokens": {
        "github": {
            "token": "<encrypted>",
            "added_at": "2026-02-10T17:00:00Z",
            "scopes": ["repo", "read:org"],
            "username": "hrishikeshkr"
        },
        "gitlab": {
            "token": "<encrypted>",
            "added_at": "2026-02-10T17:00:00Z",
            "scopes": ["read_api", "read_repository"]
        }
    }
}
```

### Auth Flow

```
1. User runs: pinger auth add github --token ghp_xxx
2. PINGER validates token via GitHub API (/user endpoint)
3. Token encrypted with machine-specific key (cryptography.Fernet)
4. Stored in ~/.pinger/credentials.json
5. On `pinger scan <private-repo>`:
   a. Detect provider from URL (github.com → github)
   b. Load token from credentials.json
   c. Decrypt token
   d. Clone with: https://<token>@github.com/user/repo.git
   e. API calls use: Authorization: Bearer <token>
```

---

## 🔍 Version Detection Engine

### Sources Scanned (per language)

| Language | Sources |
|----------|---------|
| **Python** | `.python-version`, `pyproject.toml [requires-python]`, `setup.py`, `setup.cfg`, `Pipfile`, `runtime.txt`, `Dockerfile FROM python:`, CI `setup-python` action, `.tool-versions`, `tox.ini` |
| **Node.js** | `.nvmrc`, `.node-version`, `package.json [engines]`, `Dockerfile FROM node:`, CI `setup-node` action, `.tool-versions` |
| **TypeScript** | `tsconfig.json [compilerOptions.target]`, `package.json [devDependencies.typescript]` |
| **Go** | `go.mod [go directive]`, `Dockerfile FROM golang:`, CI `setup-go` action |
| **Rust** | `rust-toolchain.toml`, `Cargo.toml [edition]`, `Dockerfile FROM rust:` |
| **Java** | `pom.xml`, `build.gradle`, `.java-version`, CI `setup-java` action |
| **Ruby** | `.ruby-version`, `Gemfile`, `Dockerfile FROM ruby:` |

### Cross-Reference Logic

```
For each language detected:
    1. Collect version from ALL sources
    2. Normalize versions (e.g., "3.11-slim" → "3.11")
    3. Compare across sources
    4. Flag MISMATCH if:
       - CI version ≠ project version
       - Docker version ≠ local version
       - Lockfile version ≠ config version
    5. Recommend latest stable version
```

### Output Example

```
╭─ Version Detection Matrix ─────────────────────────────────╮
│ Source            │ Language  │ Version  │ Status            │
├───────────────────┼───────────┼──────────┼───────────────────┤
│ .python-version   │ Python    │ 3.11.4   │ ✓ consistent      │
│ pyproject.toml    │ Python    │ >=3.8    │ ✓ compatible       │
│ Dockerfile        │ Python    │ 3.11-slim│ ✓ consistent      │
│ CI workflow       │ Python    │ 3.10     │ ⚠ MISMATCH         │
│ .nvmrc            │ Node.js   │ 20.11.0  │ ✓ consistent      │
│ package.json      │ TypeScript│ 5.3.3    │ ✓ latest          │
╰─────────────────────────────────────────────────────────────╯
```

---

## 🧠 Cerebras LLM Integration

### Why Cerebras?

- **~2000 tokens/sec** inference speed (fastest available)
- OpenAI-compatible SDK (easy integration)
- Cost-effective for high-throughput analysis

### Model

```
Model: llama-4-scout-17b-16e-instruct (or latest available)
Max Context: 128K tokens
Temperature: 0.3 (analytical, low creativity)
```

### Prompt Strategy

We send **structured context** to the LLM, not raw code:

```python
ANALYSIS_PROMPT = """
You are PINGER, a codebase intelligence agent. Analyze this repository data
and provide insights.

## Repository: {repo_name}

## File Structure:
{file_tree}                    # truncated tree (top 100 files)

## Tech Stack:
{tech_stack}                   # detected languages + versions

## Dependencies:
{dependencies}                 # name, version, latest, vulnerable?

## Architecture Signals:
{architecture_signals}         # directory patterns, entry points, frameworks

## Security Signals:
{security_signals}             # .env handling, secrets patterns, auth methods

## Sample Code (key files):
{key_file_samples}             # first 50 lines of main entry points

---

Provide your analysis as JSON with these sections:
1. "architecture": detected pattern, diagram description
2. "insights": array of {severity, title, description, file, line}
3. "summary": 3-sentence executive summary
4. "tech_debt_hours": estimated hours to resolve issues
5. "recommendations": top 5 actionable items
"""
```

### Token Budget

| Section | ~Tokens |
|---------|---------|
| File tree (top 100) | ~800 |
| Tech stack | ~200 |
| Dependencies | ~500 |
| Architecture signals | ~300 |
| Security signals | ~200 |
| Key file samples | ~2000 |
| **Total input** | **~4,000** |
| **Output** | **~1,500** |
| **Total per scan** | **~5,500 tokens** |

At Cerebras speeds, this takes **~2-3 seconds**.

---

## 📊 Visualizations (HTML Report)

### D3.js Charts (6 total)

| Chart | Type | Data Source |
|-------|------|-------------|
| **Language Breakdown** | Donut chart | File extension analysis |
| **Codebase Treemap** | Treemap | File sizes by directory |
| **Dependency Galaxy** | Force-directed graph | Dependency relationships |
| **Directory Sunburst** | Sunburst | Hierarchical file structure |
| **Commit Timeline** | Bar + Line combo | Git log aggregation |
| **Contributor Bubbles** | Bubble chart | Git shortlog |

### Gource-Style Animation

- Custom **Canvas 2D** renderer (no external deps)
- Files appear as glowing nodes when "created"
- Authors shown as colored dots firing "commit beams"
- Particle effects on each commit
- Nearby files connected with subtle lines
- Replay button for re-watching

All visualizations are **embedded in the HTML report** — zero external dependencies at runtime (D3.js bundled inline).

---

## 🔒 Security Analysis

### What We Scan

| Check | Method |
|-------|--------|
| **Secrets in code** | Regex patterns for API keys, tokens, passwords |
| **.env in .gitignore** | Check .gitignore for .env patterns |
| **Hardcoded credentials** | Pattern match in source files |
| **Dependency CVEs** | Cross-reference with OSV/GitHub Advisory DB |
| **Outdated dependencies** | Compare installed vs latest from registry |
| **Auth implementation** | Detect auth patterns (JWT, OAuth, session) |
| **SQL injection vectors** | Raw SQL string concatenation detection |
| **CORS configuration** | Check for wildcard CORS (*) |
| **Docker security** | Running as root, latest tag usage |
| **CI/CD security** | Secrets in workflows, permissions |

### Security Score Formula

```
Base Score: 100

Deductions:
  - Critical vulnerability found:     -15 each
  - High vulnerability found:         -10 each
  - Secrets in code:                  -20 each
  - No .gitignore for .env:          -10
  - Outdated critical dependency:     -5 each
  - Running Docker as root:           -5
  - Wildcard CORS:                    -8
  - SQL injection pattern:            -12 each

Bonuses:
  + Has security policy (SECURITY.md): +3
  + Has dependabot/renovate config:    +5
  + Uses secret scanning:              +3
  + Has branch protection indicators:  +2

Final Score = max(0, min(100, base + bonuses - deductions))
```

---

## 📋 Implementation Phases

### Phase 1: Foundation (Week 1)
> Get the skeleton running end-to-end

- [ ] Project scaffolding (`pyproject.toml`, package structure)
- [ ] CLI setup with Click (`pinger scan <url>`)
- [ ] Basic cloner (public repos only)
- [ ] File walker + manifest builder
- [ ] Rich CLI output (basic tables)
- [ ] `pinger doctor` command

**Milestone:** `pinger scan <public-repo>` shows file tree in terminal

---

### Phase 2: Eyes — Full Extraction (Week 2)
> Extract everything from the repo

- [ ] Python parser (pyproject.toml, requirements.txt, setup.py)
- [ ] JavaScript parser (package.json, tsconfig)
- [ ] Docker parser (Dockerfile, docker-compose)
- [ ] CI parser (GitHub Actions, GitLab CI)
- [ ] Go, Rust parsers
- [ ] Version detection engine + cross-referencing
- [ ] Dependency extractor
- [ ] Git history parser (commits, contributors, timeline)

**Milestone:** Full raw data extraction from any repo

---

### Phase 3: Auth + Private Repos (Week 2-3)
> Support private repositories

- [ ] Token manager (store, encrypt, retrieve)
- [ ] GitHub provider (token validation, authenticated clone)
- [ ] GitLab provider
- [ ] Bitbucket provider
- [ ] `pinger auth` commands (add, list, remove, test)
- [ ] Config system (`~/.pinger/config.json`)

**Milestone:** `pinger scan <private-repo>` works with stored tokens

---

### Phase 4: Brain — Analysis Engine (Week 3)
> Turn raw data into intelligence

- [ ] Language distribution analyzer
- [ ] Architecture pattern detector
- [ ] Security scanner + scorer
- [ ] Code quality heuristics
- [ ] Health score calculator
- [ ] Cerebras LLM client setup
- [ ] Prompt engineering for analysis
- [ ] AI insights generation

**Milestone:** Full analysis with scores and AI insights

---

### Phase 5: Mouth — Beautiful Reports (Week 4)
> Generate stunning output

- [ ] Enhanced Rich CLI report (panels, trees, progress)
- [ ] Jinja2 HTML template system
- [ ] Embed D3.js charts in HTML report
- [ ] Embed Gource canvas animation
- [ ] Markdown report generator
- [ ] JSON export
- [ ] `--open` flag to auto-launch browser

**Milestone:** `pinger scan <repo> --output html --open` generates and opens a beautiful report

---

### Phase 6: Polish & Ship (Week 5)
> Production-ready

- [ ] Error handling & graceful failures
- [ ] Rate limiting for API calls
- [ ] Caching system (don't re-scan unchanged repos)
- [ ] Progress indicators during scan
- [ ] Test suite (80%+ coverage)
- [ ] CI/CD pipeline for PINGER itself
- [ ] PyPI packaging (`pip install pinger-agent`)
- [ ] README with GIFs and examples
- [ ] Documentation site

**Milestone:** Published on PyPI, anyone can `pip install pinger-agent`

---

## 📦 Dependencies Summary

### pyproject.toml

```toml
[project]
name = "pinger-agent"
version = "0.1.0"
description = "Codebase Intelligence Agent — scan any repo, get full intelligence"
requires-python = ">=3.11"
license = { text = "MIT" }

dependencies = [
    # CLI & Terminal
    "click>=8.1",
    "rich>=13.0",

    # Data Extraction
    "gitpython>=3.1",
    "httpx>=0.27",
    "pyyaml>=6.0",
    "toml>=0.10",

    # LLM
    "cerebras-cloud-sdk>=1.0",

    # Security
    "cryptography>=41.0",

    # Templating
    "jinja2>=3.1",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.0",
    "pytest-asyncio>=0.23",
    "ruff>=0.2",
    "mypy>=1.8",
]

[project.scripts]
pinger = "pinger.cli:main"
```

### Dependency Count

| Category | Count | Packages |
|----------|-------|----------|
| CLI | 2 | click, rich |
| Extraction | 4 | gitpython, httpx, pyyaml, toml |
| LLM | 1 | cerebras-cloud-sdk |
| Security | 1 | cryptography |
| Templating | 1 | jinja2 |
| **Total** | **9** | Lean and focused |

---

## ⚡ Performance Targets

| Metric | Target |
|--------|--------|
| Clone (medium repo) | < 15s |
| File scan (1000 files) | < 3s |
| Version detection | < 1s |
| Dependency extraction | < 2s |
| Security scan | < 3s |
| Cerebras LLM call | < 3s |
| HTML report generation | < 1s |
| **Total scan time** | **< 30s** |

---

## 🎨 Output Formats

### 1. CLI (default)
Rich terminal output with colored panels, tables, trees, and progress bars.

### 2. HTML Report
Self-contained single HTML file with:
- Embedded CSS (dark theme)
- Embedded D3.js v7
- 6 interactive charts
- Gource canvas animation
- Responsive design
- Zero external dependencies (works offline)

### 3. Markdown
Clean markdown summary suitable for:
- Pasting into GitHub issues
- Adding to project documentation
- Sharing in Slack/Discord

### 4. JSON
Raw structured data for:
- Programmatic consumption
- CI/CD pipeline integration
- Custom dashboards

---

## 🚀 Future Roadmap (Post v1)

| Feature | Description |
|---------|-------------|
| **Web UI** | Self-hosted dashboard for teams |
| **GitHub Action** | Auto-scan on PR and comment results |
| **Diff Mode** | Compare two scans (before/after) |
| **Monorepo Support** | Analyze sub-projects independently |
| **Custom Rules** | User-defined security/quality rules |
| **Team Scoring** | Track health score over time |
| **Slack/Discord Bot** | `/pinger scan <url>` in chat |
| **VS Code Extension** | Scan from your editor |
| **Multi-LLM** | Support OpenAI, Anthropic, Ollama |

---

## 🧪 Testing Strategy

```
tests/
├── Unit Tests          → Pure function testing (parsers, scorers, version detection)
├── Integration Tests   → End-to-end scan of sample repos
├── Snapshot Tests      → CLI output comparison
└── Mock Tests          → LLM calls, API calls (httpx mock)
```

**Target: 80%+ code coverage**

### Test Repos (for integration tests)
- A minimal Python project (5 files)
- A Node.js + TypeScript project
- A Go project with Docker
- A multi-language monorepo
- A project with known vulnerabilities

---

## 💡 Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Language | Python 3.11+ | Rich ecosystem, GitPython, Click |
| LLM | Cerebras | Fastest inference (~2000 tok/s) |
| CLI Framework | Click | Battle-tested, extensible |
| Terminal UI | Rich | Beautiful output with zero effort |
| HTTP Client | httpx | Async support, modern API |
| HTML Charts | D3.js v7 | Industry standard, no build step |
| Git Animation | Canvas 2D | No deps, embedded in HTML |
| Token Storage | Encrypted JSON | Simple, portable, secure |
| Build System | Hatchling | Modern PEP 621 standard |
| Package Name | `pinger-agent` | Available on PyPI ✓ |

---

## 📝 Naming Convention

```
Files:          snake_case.py
Classes:        PascalCase
Functions:      snake_case
Constants:      UPPER_SNAKE_CASE
CLI Commands:   kebab-case (pinger auth add)
Config Keys:    kebab-case (cerebras-key)
```

---

## 🔥 The One-Liner Vision

```bash
pip install pinger-agent && pinger scan https://github.com/your/repo --output html --open
```

**That's it. One install. One command. Full intelligence. Beautiful report. Done.** 🧠⚡

---

*Built with 🧠 by PINGER — Because understanding code shouldn't be hard.*
