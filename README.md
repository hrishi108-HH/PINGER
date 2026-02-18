<div align="center">

# 🧠 PINGER

### **Codebase Intelligence Agent**

> **Scan any GitHub, GitLab, or Bitbucket repo — get a full intelligence report in seconds.**

Architecture • Versions • Security • Visualizations • AI Insights

[![MIT License](https://img.shields.io/badge/License-MIT-ee6018.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776ab.svg)](https://python.org)
[![Bun](https://img.shields.io/badge/Bun-1.0%2B-fbf0df.svg)](https://bun.sh)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-3178c6.svg)](https://www.typescriptlang.org/)

</div>

---

<div align="center">

![PINGER Dashboard — Real-time scan results for expressjs/express](imgs/dashboard-hero.png)

*Live scan of [expressjs/express](https://github.com/expressjs/express) — Health Score 84/100, 204 files, 25K lines, 44 dependencies*

</div>

---

## 🎯 What Is PINGER?

**PINGER** is a codebase intelligence agent that performs deep, multi-dimensional analysis on any public Git repository. Drop a URL — get a comprehensive intelligence report covering architecture patterns, technology stack, version health, security posture, code quality, dependency analysis, AI-powered insights, and stunning visualizations.

Built as a **dual-engine system** — a Python CLI core for deep static analysis and a Bun/Hono web dashboard for real-time visualization — PINGER goes far beyond simple linting or scanning tools. It understands your codebase the way a senior engineer would review it.

### ⚡ One Command, Full Intelligence

```bash
pip install pinger-agent
pinger scan https://github.com/fastapi/fastapi
```

Or launch the **web dashboard** for a visual experience:

```bash
cd web && bun install && bun run dev
# Open http://localhost:3000
```

---

## 📸 Dashboard Tour

<table>
<tr>
<td width="50%">

### 🏠 Overview Tab
**Tech Stack** • **Version Matrix** • **Stack Intelligence** • **Architecture** • **Dependencies**

![Overview Tab](imgs/overview-tab.png)

</td>
<td width="50%">

### 🔒 Security & Quality
**Security Posture (0–100)** • **Code Quality Score** • **Security Findings**

![Security & Quality](imgs/security-quality-tab.png)

</td>
</tr>
<tr>
<td width="50%">

### 🕰️ Git History
**Gource Visualization (LIVE)** • **Commit Intelligence** • **Contributor Timeline**

![Git History](imgs/git-history-tab.png)

</td>
<td width="50%">

### 📊 Visualizations
**File Data Table** • **File Explorer** • **Language Breakdown**

![Visualizations](imgs/visualizations-tab.png)

</td>
</tr>
</table>

---

## 🏗️ System Architecture

PINGER is a **two-tier architecture** — a Python analysis core and a TypeScript web layer — connected through a JSON bridge:

```mermaid
graph TB
    subgraph CLIENT["🌐 Browser Client"]
        UI[Web Dashboard<br/>HTML + CSS + JS]
        WS[WebSocket Client]
        GOURCE_UI[Gource Viewer<br/>Canvas Renderer]
    end

    subgraph WEB["⚡ Web Layer — Bun/Hono"]
        SERVER[server.ts<br/>REST API + WebSocket]
        SCANNER[scanner.ts<br/>Python Bridge]
        SA[stack-analyser.ts<br/>700+ Tech Rules]
        GOURCE[gource.ts<br/>Visualization Engine]
    end

    subgraph PYTHON["🐍 Python Core — Click CLI"]
        CLI[cli.py<br/>Entry Point]

        subgraph EYES["👁️ Eyes — Data Collection"]
            WALKER[walker.py<br/>File Manifest Builder]
            CLONER[cloner.py<br/>Git Clone Manager]
            GIT[git_history.py<br/>Commit Parser]
            VERSIONS[versions.py<br/>Version Orchestrator]
            DEPS[deps.py<br/>Dependency Collector]
            PARSERS[6 Language Parsers<br/>Python · JS · Go · Rust · Docker · CI]
        end

        subgraph BRAIN["🧠 Brain — Analysis Engine"]
            ARCH[architecture.py<br/>Pattern Detector]
            SEC[security.py<br/>Vulnerability Scanner]
            QUAL[quality.py<br/>Quality Heuristics]
            SCORER[scorer.py<br/>Health Scorer]
            LLM[llm/<br/>AI Insights Engine]
        end

        subgraph MOUTH["👄 Mouth — Output"]
            CLI_REPORT[cli_report.py<br/>Rich Terminal Report]
            JSON_EXPORT[json_export.py<br/>JSON Serializer]
        end
    end

    UI <-->|HTTP/WS| SERVER
    WS <-->|Real-time Progress| SERVER
    GOURCE_UI <-->|WebSocket Stream| GOURCE
    SERVER --> SCANNER
    SERVER --> SA
    SERVER --> GOURCE
    SCANNER -->|Spawns Process| CLI
    CLI --> CLONER --> WALKER
    WALKER --> GIT
    WALKER --> VERSIONS --> PARSERS
    WALKER --> DEPS --> PARSERS
    WALKER --> ARCH
    WALKER --> SEC
    WALKER --> QUAL
    ARCH --> SCORER
    SEC --> SCORER
    QUAL --> SCORER
    CLI --> LLM
    CLI --> CLI_REPORT
    CLI --> JSON_EXPORT
    JSON_EXPORT -->|stdout JSON| SCANNER

    style CLIENT fill:#1a1a1a,stroke:#ee6018,stroke-width:2px,color:#fff
    style WEB fill:#0d1117,stroke:#ee6018,stroke-width:2px,color:#fff
    style PYTHON fill:#0d1117,stroke:#3776ab,stroke-width:2px,color:#fff
    style EYES fill:#1a1a2e,stroke:#00b894,stroke-width:1px,color:#fff
    style BRAIN fill:#1a1a2e,stroke:#ee6018,stroke-width:1px,color:#fff
    style MOUTH fill:#1a1a2e,stroke:#6c5ce7,stroke-width:1px,color:#fff
```

---

## 🔄 Scan Data Flow

When you click **"Scan Repo"**, here's exactly what happens — every step, every module, every data transformation:

```mermaid
sequenceDiagram
    participant U as 🌐 Browser
    participant S as ⚡ Server (Bun/Hono)
    participant P as 🐍 Python CLI
    participant SA as 📦 Stack Analyser
    participant AI as 🤖 Cerebras LLM

    U->>S: POST /api/scan or WS connect
    Note over S: Rate limit check (3 concurrent max)
    S->>P: Spawn: pinger scan <url> --output json

    rect rgb(26, 26, 46)
        Note over P: Phase 1 — Data Collection (Eyes)
        P->>P: Clone repo (shallow/full)
        P->>P: Walk file tree → FileManifest
        P->>P: Parse git history → 500 commits max
        P->>P: Detect versions → 6 parsers
        P->>P: Extract dependencies → all ecosystems
    end

    rect rgb(46, 26, 26)
        Note over P: Phase 2 — Analysis (Brain)
        P->>P: Detect architecture pattern
        P->>P: Identify 40+ frameworks
        P->>P: Security scan (15+ secret patterns)
        P->>P: Quality analysis (8 heuristics)
        P->>P: Health score (Security 40% + Quality 35% + Maintenance 25%)
    end

    rect rgb(26, 46, 26)
        Note over P: Phase 3 — AI Insights
        P->>AI: Send compressed context
        AI->>P: Executive summary + recommendations
    end

    P->>S: stdout → JSON result
    Note over S: Parse JSON, validate

    rect rgb(26, 26, 60)
        Note over S: Phase 4 — Stack Analysis
        S->>SA: Clone repo independently
        SA->>SA: Run 700+ detection rules
        SA->>S: StackAnalysisResult
        Note over S: Merge into result.stack_analysis
    end

    S->>U: WebSocket: {type: "result", data: {...}}

    rect rgb(40, 26, 60)
        Note over U: Phase 5 — Rendering
        U->>U: Render Overview (Tech + Versions + Stack Intelligence)
        U->>U: Render Security & Quality
        U->>U: Render Git History + Gource
        U->>U: Render Visualizations
        U->>U: Render AI Insights
    end
```

---

## 🔬 Analysis Modules Deep Dive

### 👁️ Eyes — Data Collection Layer

The **Eyes** modules are responsible for parsing, walking, and extracting raw data from repositories.

| Module | Purpose | What It Produces |
|--------|---------|-----------------|
| `walker.py` | Walks entire file tree, counts lines, detects languages, catalogs every file | `FileManifest` — files, dirs, language stats, sizes |
| `cloner.py` | Clones repos (shallow/full), handles auth, manages temp dirs | Cloned repo path |
| `git_history.py` | Parses git log — commits, authors, timeline, diff stats | `GitHistory` — 500 commits, contributors, monthly activity |
| `versions.py` | Orchestrates version detection across all parsers | `VersionReport` — detected versions with sources |
| `deps.py` | Aggregates dependencies from all ecosystem parsers | Dependency list with scopes + pinning status |

#### 🔌 Language Parsers (6 Ecosystems)

| Parser | Config Files Scanned | What It Detects |
|--------|---------------------|-----------------|
| **Python** | `.python-version`, `pyproject.toml`, `setup.py`, `setup.cfg`, `Pipfile`, `tox.ini`, `runtime.txt` | Python version, pip/poetry/pipenv deps |
| **JavaScript** | `package.json`, `.nvmrc`, `.node-version`, `tsconfig.json`, `.npmrc` | Node.js version, npm/yarn/pnpm deps, TS target |
| **Go** | `go.mod`, `go.work` | Go version, module dependencies |
| **Rust** | `Cargo.toml`, `rust-toolchain.toml` | Rust edition, cargo dependencies |
| **Docker** | `Dockerfile`, `docker-compose.yml` | Base image versions, service definitions |
| **CI** | `.github/workflows/*.yml`, `.gitlab-ci.yml`, `.circleci/*.yml` | Runtime versions used in CI pipelines |

---

### 🧠 Brain — Analysis Engine

The **Brain** modules perform intelligent analysis on the collected data.

#### Architecture Detection (`architecture.py`)

Detects **40+ frameworks** across 6 categories using file-pattern and content-regex rules:

```
Python Web:    FastAPI · Django · Flask · Starlette · Litestar
JS Web:        React · Next.js · Vue · Nuxt · Angular · Svelte · Express · Hono · Fastify · Remix
Go Web:        Gin · Echo · Fiber · Chi
Rust Web:      Actix · Axum · Rocket
Testing:       pytest · Jest · Vitest · Mocha · Go testing
Build:         Webpack · Vite · Turbopack · esbuild
DevOps:        Docker · Kubernetes · Terraform
CLI:           Click · Typer · Cobra · Clap · Commander
```

Classifies repos into architecture patterns:

| Pattern | Confidence | Signals Used |
|---------|-----------|--------------|
| Monolith (MVC) | 50–95% | Web framework + templates + ORM |
| API Server | 60–90% | REST/GraphQL framework + no templates |
| Library / Package | 70–95% | setup.py/pyproject.toml + src layout |
| CLI Tool | 65–90% | CLI framework + entry point |
| Microservices | 55–85% | Docker Compose + multiple services |
| Static Site | 70–90% | SSG framework + content dirs |
| Full-Stack App | 60–85% | Frontend + backend + database |

#### Security Scanner (`security.py`)

Deep security analysis with **15+ secret detection patterns**:

```
🔴 CRITICAL    AWS Access Keys (AKIA...), Private Keys, GitHub Tokens
🟠 HIGH        Hardcoded passwords, JWT secrets, Stripe keys, Twilio tokens
🟡 MEDIUM      Generic API keys, database URLs, webhook secrets
```

**Additional Checks:**
- `.env` file exposure (not in `.gitignore`)
- Docker security (running as root, `latest` tags, `--privileged`)
- SQL injection patterns (f-strings, `.format()`, string concat in queries)
- CORS misconfiguration (`Access-Control-Allow-Origin: *`)
- CI/CD security (unpinned actions, secret exposure in logs)

**Scoring Formula:**
```
Security Score = 100 - Σ(severity_penalties)
                 + bonus(gitignore_env, security_policy, dependabot, secret_scanning)
                 - penalty(runs_as_root)
```

#### Code Quality Analyzer (`quality.py`)

**8 Quality Heuristics:**

| Signal | What It Checks | Weight |
|--------|---------------|--------|
| Test Presence | `tests/`, `*_test.*`, `*.spec.*` | ⬆️ High |
| Test Ratio | Test files / total files | ⬆️ High |
| Linter Config | ESLint, Ruff, Pylint, Biome, etc. | Medium |
| Formatter | Prettier, Black, rustfmt, gofmt | Medium |
| Type Checking | mypy, pyright, TypeScript strict | Medium |
| Documentation | README, docs/, docstrings | Medium |
| Pre-commit Hooks | `.pre-commit-config.yaml`, Husky | Low |
| Contributing Guide | `CONTRIBUTING.md`, Code of Conduct | Low |

#### Health Scorer (`scorer.py`)

Combines all signals into a single **0–100 health score** with letter grades:

```
Health Score = Security × 0.40 + Quality × 0.35 + Maintenance × 0.25

Maintenance Score factors:
  • Recency: Last commit within 7 days (+25), 30 days (+20), 90 days (+10)
  • Contributors: 10+ (+15), 5+ (+10), 2+ (+5), solo (-5)
  • Commit volume: 500+ (+10), 100+ (+5)

Grades: A+ (95+) → A (90+) → B+ (80+) → C (60+) → D (50+) → F (<40)
```

#### AI Insights Engine (`llm/`)

Powered by **Cerebras** (blazing-fast inference), the LLM module generates:

- **Executive Summary** — What the repo is, what it does, how it's built
- **Architecture Analysis** — Patterns, strengths, weaknesses
- **Recommendations** — Prioritized improvements with rationale
- **Tech Debt Assessment** — What to fix first and why

---

### 📦 Stack Intelligence — Powered by `@specfy/stack-analyser`

Beyond our Python parsers, the web layer runs **[@specfy/stack-analyser](https://github.com/specfy/stack-analyser)** — detecting **700+ technologies** across 40 categories:

```
🖥️  Languages          ⚡  Runtimes           🔧  Frameworks & Libraries
🎨  UI Frameworks       🗄️  Databases          📊  ORMs & Data
☁️  Cloud & Infra       🌐  Hosting            🏗️  Infrastructure as Code
🔄  CI/CD              🧪  Testing            📝  Linters & Formatters
🔨  Build Tools        📦  Package Managers    📈  Monitoring
🔐  Security           🔑  Authentication     💳  Payments
🤖  AI & ML            📨  Messaging          💾  Storage
```

Each technology is enriched with:
- **Version** (from dependency manifests)
- **Ecosystem badge** (npm, pip, docker, cargo, etc.)
- **Source file** (where it was detected)

---

## 🖥️ Web Dashboard Features

### Real-Time Scanning
- **WebSocket-powered** progress updates — see each analysis phase as it completes
- **Concurrent scan limiting** (max 3 simultaneous scans)
- Scan timeout protection (configurable via `SCAN_TIMEOUT_MS`)

### Overview Tab
| Card | Content |
|------|---------|
| **Health Score** | 0–100 score with letter grade, visual gauge |
| **Total Files** | File count with directory/size breakdown |
| **Lines of Code** | Total lines with primary language percentage |
| **Dependencies** | Total deps with pinning percentage |
| **Tech Stack** | Detected frameworks with confidence indicators |
| **Version Matrix** | Per-language version detection vs. latest stable (scrollable) |
| **Stack Intelligence** | 700+ tech detection grouped by category (collapsible) |
| **Architecture** | Pattern classification, entry points, layers |
| **Dependencies** | Full dependency table with scope, pinning, ecosystem |

### Visualizations Tab
| Feature | Description |
|---------|-------------|
| **Language Breakdown** | Interactive D3 treemap with percentages |
| **File Data Table** | Sortable, filterable, paginated file list |
| **File Explorer** | Interactive file tree with syntax-aware icons |
| **Contribution Heatmap** | GitHub-style monthly activity grid |
| **Dependency Graph** | Force-directed graph of package relationships |

### Git History Tab
| Feature | Description |
|---------|-------------|
| **Gource Visualization** | 🔴 **LIVE** — Real-time Gource rendering streamed via WebSocket |
| **Commit Intelligence** | Filterable commit timeline with author, message, diff stats |
| **Contributor Stats** | Ranked contributor list with add/delete counts |

### Security & Quality Tab
| Feature | Description |
|---------|-------------|
| **Security Posture** | Radial gauge (0–100) with severity breakdown |
| **Code Quality** | Progress bars for test ratio, documentation, formatting |
| **Security Findings** | Expandable list with severity, description, file location, fix suggestion |

### AI Insights Tab
| Feature | Description |
|---------|-------------|
| **AI Summary** | LLM-generated executive summary of the codebase |
| **Recommendations** | Prioritized list of improvements |
| **Markdown Rendering** | Full markdown support with syntax highlighting |

---

## 📁 Project Structure

```
PINGER/
├── src/pinger/                    # 🐍 Python Core
│   ├── cli.py                     # CLI entry point (Click)
│   ├── eyes/                      # 👁️ Data Collection
│   │   ├── walker.py              #    File tree walker + manifest builder
│   │   ├── cloner.py              #    Git clone manager
│   │   ├── git_history.py         #    Commit/contributor parser
│   │   ├── versions.py            #    Version detection orchestrator
│   │   ├── deps.py                #    Dependency aggregator
│   │   └── parsers/               #    Language-specific parsers
│   │       ├── python.py          #      Python ecosystem
│   │       ├── javascript.py      #      JavaScript/Node.js ecosystem
│   │       ├── go.py              #      Go ecosystem
│   │       ├── rust.py            #      Rust ecosystem
│   │       ├── docker.py          #      Docker ecosystem
│   │       └── ci.py              #      CI/CD pipeline parser
│   ├── brain/                     # 🧠 Analysis Engine
│   │   ├── architecture.py        #    Architecture pattern detector (40+ frameworks)
│   │   ├── security.py            #    Security vulnerability scanner
│   │   ├── quality.py             #    Code quality heuristics
│   │   ├── scorer.py              #    Health score calculator
│   │   └── llm/                   #    AI Insights Engine
│   │       ├── client.py          #      Cerebras API client
│   │       ├── analyzer.py        #      Context builder + response parser
│   │       └── prompts.py         #      System + analysis prompts
│   ├── models/                    # 📐 Data Models
│   │   ├── repo.py                #    FileManifest, GitHistory, LanguageStats
│   │   ├── analysis.py            #    SecurityReport, QualityReport, HealthScore
│   │   ├── version.py             #    VersionSource, VersionReport
│   │   └── dependency.py          #    Dependency, DependencyScope, Ecosystem
│   ├── mouth/                     # 👄 Output Formatters
│   │   ├── cli_report.py          #    Rich terminal report (tables, panels, colors)
│   │   └── json_export.py         #    JSON serializer for web consumption
│   └── utils/                     # 🔧 Utilities
│       ├── config.py              #    Configuration management
│       ├── constants.py           #    Language maps, colors, limits
│       └── helpers.py             #    Shared helper functions
│
├── web/                           # ⚡ Web Dashboard
│   ├── src/
│   │   ├── server.ts              #    Bun/Hono server (REST + WebSocket)
│   │   └── lib/
│   │       ├── scanner.ts         #    Python CLI bridge
│   │       ├── gource.ts          #    Gource visualization engine
│   │       ├── stack-analyser.ts   #    @specfy/stack-analyser wrapper (700+ techs)
│   │       └── types.ts           #    TypeScript type definitions
│   └── src/public/
│       ├── index.html             #    Dashboard HTML
│       ├── app.js                 #    Main application logic (~3500 lines)
│       ├── styles.css             #    Premium dark theme (~5100 lines)
│       ├── charts.js              #    D3/Chart.js visualizations
│       └── gource.js              #    Gource WebSocket client + renderer
│
├── pyproject.toml                 # Python package configuration
└── imgs/                          # Screenshots for documentation
```

---

## 🧬 Data Model

The core data structures that flow through the system:

```mermaid
erDiagram
    ScanResult ||--|| FileManifest : contains
    ScanResult ||--|| GitHistory : contains
    ScanResult ||--|| VersionReport : contains
    ScanResult ||--|| ArchitectureAnalysis : contains
    ScanResult ||--|| SecurityReport : contains
    ScanResult ||--|| QualityReport : contains
    ScanResult ||--|| HealthScore : contains
    ScanResult ||--o| StackAnalysis : contains
    ScanResult ||--o| AIInsights : contains

    FileManifest ||--o{ FileNode : has
    FileManifest ||--o{ DirectoryNode : has
    FileManifest ||--o{ LanguageStats : has

    GitHistory ||--o{ GitCommit : has
    GitHistory ||--o{ ContributorStats : has

    VersionReport ||--o{ VersionSource : has
    VersionReport ||--o{ VersionConflict : has

    ArchitectureAnalysis ||--o{ FrameworkSignal : has

    SecurityReport ||--o{ SecurityFinding : has

    QualityReport ||--o{ QualitySignal : has

    StackAnalysis ||--o{ TechItem : has
    StackAnalysis ||--o{ DepItem : has

    HealthScore {
        int total
        int security
        int quality
        int maintenance
        string grade
    }

    SecurityFinding {
        string name
        string severity
        string file_path
        string description
        string recommendation
    }

    TechItem {
        string key
        string name
        string type
        string version
        string source
    }
```

---

## ⚙️ Installation & Setup

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| **Python** | 3.11+ | Core analysis engine |
| **Bun** | 1.0+ | Web server runtime |
| **Git** | 2.0+ | Repository cloning |
| **Gource** | 0.54+ | Evolution visualization (optional) |

### Quick Start

```bash
# Clone PINGER
git clone https://github.com/your-username/PINGER.git
cd PINGER

# Set up Python environment
python -m venv .venv
source .venv/bin/activate
pip install -e .

# Verify CLI
pinger scan https://github.com/expressjs/express

# Launch Web Dashboard
cd web
bun install
PINGER_VENV=../.venv bun run dev

# Open http://localhost:3000
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PINGER_VENV` | `.venv` | Path to Python virtual environment |
| `SCAN_TIMEOUT_MS` | `120000` | Maximum scan duration (ms) |
| `CEREBRAS_API_KEY` | — | API key for AI insights (optional) |

---

## 🧪 CLI Usage

```bash
# Basic scan
pinger scan https://github.com/pallets/flask

# Full scan with AI insights
pinger scan https://github.com/fastapi/fastapi --ai

# JSON output (for scripting)
pinger scan https://github.com/denoland/deno --output json

# Scan a local repository
pinger scan /path/to/local/repo

# Private repo (with token)
pinger scan https://github.com/org/private-repo --token ghp_xxxxx

# Shallow clone (faster, less git history)
pinger scan https://github.com/torvalds/linux --depth shallow
```

### CLI Output

The terminal report uses **Rich** for beautiful formatted output:

```
╔══════════════════════════════════════════════════════════════╗
║  🧠 PINGER — Codebase Intelligence Report                   ║
║  Repository: fastapi/fastapi                                 ║
║  Health: 92/100 (A)  •  Files: 847  •  Lines: 156,234       ║
╚══════════════════════════════════════════════════════════════╝

┌─ 🔒 Security ──────────────────────────────────────────────┐
│  Score: 95/100 (A)                                          │
│  Findings: 0 Critical • 0 High • 1 Medium • 2 Low          │
│  ✅ .env in .gitignore • ✅ Security Policy • ✅ Dependabot  │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔐 Security Analysis Details

### Secret Detection Patterns

| Pattern | Regex | Severity |
|---------|-------|----------|
| AWS Access Key | `AKIA[0-9A-Z]{16}` | 🔴 Critical |
| GitHub Token | `gh[ps]_[A-Za-z0-9_]{36,}` | 🔴 Critical |
| Private Key | `-----BEGIN.*PRIVATE KEY-----` | 🔴 Critical |
| JWT Secret | `jwt[_-]?secret\s*[=:]` | 🟠 High |
| Stripe Key | `sk_live_[A-Za-z0-9]{24,}` | 🟠 High |
| Database URL | `(?:mysql\|postgres\|mongodb)://[^\s]+` | 🟠 High |
| Generic API Key | `api[_-]?key\s*[=:]\s*["'][^"']{20,}` | 🟡 Medium |

### Docker Security Checks

- Running as root user → `USER` directive missing
- Using `latest` tags → Unpinned base images
- `--privileged` flag → Excessive permissions
- Exposed ports without documentation

### CI/CD Pipeline Checks

- Unpinned GitHub Actions (`uses: actions/checkout@main` → pin to SHA)
- Secrets in environment variables without masking
- Missing permissions boundaries

---

## 📊 Health Score Algorithm

```mermaid
graph LR
    subgraph INPUTS["📥 Inputs"]
        SEC["🔒 Security Score<br/>0–100"]
        QUAL["📊 Quality Score<br/>0–100"]
        MAINT["🔧 Maintenance Score<br/>0–100"]
    end

    subgraph WEIGHTS["⚖️ Weights"]
        W1["× 0.40"]
        W2["× 0.35"]
        W3["× 0.25"]
    end

    subgraph OUTPUT["📤 Output"]
        HEALTH["🏥 Health Score<br/>0–100"]
        GRADE["📊 Grade<br/>A+ → F"]
    end

    SEC --> W1 --> HEALTH
    QUAL --> W2 --> HEALTH
    MAINT --> W3 --> HEALTH
    HEALTH --> GRADE

    style SEC fill:#e74c3c,stroke:#fff,color:#fff
    style QUAL fill:#2ecc71,stroke:#fff,color:#fff
    style MAINT fill:#3498db,stroke:#fff,color:#fff
    style HEALTH fill:#ee6018,stroke:#fff,color:#fff
    style GRADE fill:#ee6018,stroke:#fff,color:#fff
```

| Component | What Feeds Into It |
|-----------|-------------------|
| **Security (40%)** | Secret scan, env exposure, Docker hardening, SQL injection, CORS, CI security |
| **Quality (35%)** | Test presence, test ratio, linter, formatter, type checker, docs, pre-commit, contributing guide |
| **Maintenance (25%)** | Last commit recency, contributor count, commit volume, bus factor |

---

## 🌐 API Reference

### REST Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Dashboard HTML |
| `GET` | `/api/health` | Server health check |
| `POST` | `/api/scan` | Start scan (JSON body: `{url, token?, depth?}`) |
| `GET` | `/api/scan/ws` | WebSocket endpoint for real-time scanning |
| `GET` | `/api/gource/ws` | WebSocket endpoint for Gource visualization |

### WebSocket Messages

**Client → Server:**
```json
{ "url": "https://github.com/user/repo", "token": "optional" }
```

**Server → Client (Progress):**
```json
{ "type": "progress", "step": 5, "total": 12, "message": "Detecting architecture..." }
```

**Server → Client (Result):**
```json
{
  "type": "result",
  "data": {
    "manifest": { "total_files": 204, "languages": [...] },
    "version_report": { "sources": [...] },
    "analysis": { "architecture": {...}, "frameworks": [...] },
    "security": { "score": 95, "findings": [...] },
    "quality": { "quality_score": 80, "signals": [...] },
    "health_score": { "total": 84, "grade": "B+" },
    "stack_analysis": { "techs": [...], "dependencies": [...] },
    "ai_summary": "..."
  }
}
```

---

## 🎨 Design System

The dashboard uses a custom **Factory Orange** dark theme:

| Token | Value | Usage |
|-------|-------|-------|
| `--bg-primary` | `#000000` | Page background |
| `--bg-card` | `#0a0a0a` | Card backgrounds |
| `--accent` | `#ee6018` | Primary accent (Factory Orange) |
| `--accent-green` | `#00b894` | Success states |
| `--accent-yellow` | `#fdcb6e` | Warning states |
| `--accent-red` | `#d63031` | Error/critical states |
| `--font-main` | `Inter` | UI typography |
| `--font-mono` | `JetBrains Mono` | Code typography |

---

## 🛣️ Roadmap

- [ ] **More Language Parsers** — Java, Ruby, PHP, C#, Swift, Dart, Kotlin, Scala, Elixir
- [ ] **Dependency Vulnerability Check** — Integration with OSV/NVD databases
- [ ] **Historical Trend Tracking** — Track health score over time
- [ ] **GitHub App / Bot** — Automatic PR analysis and commenting
- [ ] **Export Formats** — PDF report, SARIF, SBOM (CycloneDX)
- [ ] **Plugin System** — User-defined analysis rules
- [ ] **Multi-repo Comparison** — Compare health scores across repos
- [ ] **Self-hosted Deployment** — Docker image for enterprise use

---

## 🤝 Contributing

Contributions are welcome! PINGER's modular architecture makes it easy to:

1. **Add a new language parser** — Create a file in `src/pinger/eyes/parsers/`, implement `detect_versions()` and `extract_dependencies()`, register in `__init__.py`
2. **Add framework detection** — Add a rule tuple to `FRAMEWORK_RULES` in `architecture.py`
3. **Add a security pattern** — Add to `SECRET_PATTERNS` in `security.py`
4. **Improve the dashboard** — Edit `app.js`, `styles.css`, `charts.js` in `web/src/public/`

```bash
# Development setup
git clone https://github.com/your-username/PINGER.git
cd PINGER
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"

# Run tests
pytest

# Lint
ruff check src/
mypy src/

# Web development
cd web && bun install && bun run dev
```

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

**Built with 🧠 by [Hrishikesh KR](https://github.com/hrishikeshkr)**

*"Intelligence is the ability to adapt to change."* — Stephen Hawking

**⭐ Star this repo if you found it useful!**

</div>
