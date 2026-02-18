"""Constants — file extension maps, language colors, ignore patterns."""

from __future__ import annotations

# ── File Extension → Language Mapping ──────────────────
# Comprehensive mapping used by the file walker
EXTENSION_LANGUAGE_MAP: dict[str, str] = {
    # Python
    ".py": "Python",
    ".pyi": "Python",
    ".pyx": "Python",
    ".pxd": "Python",
    # JavaScript
    ".js": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".jsx": "JavaScript",
    # TypeScript
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".mts": "TypeScript",
    ".cts": "TypeScript",
    # Web
    ".html": "HTML",
    ".htm": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".sass": "Sass",
    ".less": "Less",
    ".vue": "Vue",
    ".svelte": "Svelte",
    # Go
    ".go": "Go",
    # Rust
    ".rs": "Rust",
    # Java / JVM
    ".java": "Java",
    ".kt": "Kotlin",
    ".kts": "Kotlin",
    ".scala": "Scala",
    ".groovy": "Groovy",
    ".gradle": "Gradle",
    # C / C++
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".cxx": "C++",
    ".cc": "C++",
    ".hpp": "C++",
    # C#
    ".cs": "C#",
    # Swift
    ".swift": "Swift",
    # Ruby
    ".rb": "Ruby",
    ".erb": "Ruby",
    ".rake": "Ruby",
    # PHP
    ".php": "PHP",
    # Shell
    ".sh": "Shell",
    ".bash": "Shell",
    ".zsh": "Shell",
    ".fish": "Shell",
    # Lua
    ".lua": "Lua",
    # Perl
    ".pl": "Perl",
    ".pm": "Perl",
    # R
    ".r": "R",
    ".R": "R",
    # Dart
    ".dart": "Dart",
    # Elixir
    ".ex": "Elixir",
    ".exs": "Elixir",
    # Haskell
    ".hs": "Haskell",
    # Zig
    ".zig": "Zig",
    # Config / Data
    ".json": "JSON",
    ".yaml": "YAML",
    ".yml": "YAML",
    ".toml": "TOML",
    ".xml": "XML",
    ".csv": "CSV",
    ".ini": "INI",
    ".cfg": "INI",
    ".conf": "Config",
    ".env": "Env",
    ".properties": "Properties",
    # Markup / Docs
    ".md": "Markdown",
    ".mdx": "Markdown",
    ".rst": "reStructuredText",
    ".txt": "Text",
    ".adoc": "AsciiDoc",
    # Docker
    ".dockerfile": "Dockerfile",
    # SQL
    ".sql": "SQL",
    # GraphQL
    ".graphql": "GraphQL",
    ".gql": "GraphQL",
    # Protobuf
    ".proto": "Protobuf",
    # Terraform
    ".tf": "Terraform",
    ".tfvars": "Terraform",
    # Nix
    ".nix": "Nix",
}

# Special filenames that don't rely on extensions
FILENAME_LANGUAGE_MAP: dict[str, str] = {
    "Dockerfile": "Dockerfile",
    "Containerfile": "Dockerfile",
    "Makefile": "Makefile",
    "CMakeLists.txt": "CMake",
    "Vagrantfile": "Ruby",
    "Gemfile": "Ruby",
    "Rakefile": "Ruby",
    "Procfile": "Procfile",
    "Brewfile": "Ruby",
    "Justfile": "Just",
    "Taskfile.yml": "Taskfile",
    "docker-compose.yml": "Docker Compose",
    "docker-compose.yaml": "Docker Compose",
    ".gitignore": "Git Config",
    ".gitattributes": "Git Config",
    ".editorconfig": "EditorConfig",
    ".prettierrc": "Prettier",
    ".eslintrc": "ESLint",
    ".babelrc": "Babel",
}

# ── Language Colors (for charts / reports) ─────────────
LANGUAGE_COLORS: dict[str, str] = {
    "Python": "#3776AB",
    "JavaScript": "#F7DF1E",
    "TypeScript": "#3178C6",
    "Go": "#00ADD8",
    "Rust": "#DEA584",
    "Java": "#ED8B00",
    "Kotlin": "#7F52FF",
    "C": "#A8B9CC",
    "C++": "#00599C",
    "C#": "#239120",
    "Swift": "#FA7343",
    "Ruby": "#CC342D",
    "PHP": "#777BB4",
    "Shell": "#89E051",
    "HTML": "#E34C26",
    "CSS": "#1572B6",
    "SCSS": "#CC6699",
    "Vue": "#4FC08D",
    "Svelte": "#FF3E00",
    "Dart": "#0175C2",
    "Elixir": "#6E4A7E",
    "Haskell": "#5E5086",
    "Lua": "#000080",
    "Scala": "#DC322F",
    "R": "#276DC3",
    "SQL": "#E38C00",
    "Dockerfile": "#2496ED",
    "Docker Compose": "#2496ED",
    "YAML": "#CB171E",
    "JSON": "#292929",
    "TOML": "#9C4121",
    "Markdown": "#083FA1",
    "Makefile": "#427819",
    "Terraform": "#7B42BC",
    "GraphQL": "#E10098",
    "Protobuf": "#4285F4",
    "Zig": "#F7A41D",
    "Nix": "#5277C3",
}

# ── Directories / Files to Ignore ──────────────────────
IGNORE_DIRS: set[str] = {
    ".git",
    ".svn",
    ".hg",
    "__pycache__",
    "node_modules",
    ".tox",
    ".nox",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".coverage",
    "htmlcov",
    ".eggs",
    "*.egg-info",
    "dist",
    "build",
    ".next",
    ".nuxt",
    ".output",
    ".vercel",
    ".turbo",
    "target",  # Rust/Java build
    "vendor",  # Go/PHP vendor
    ".venv",
    "venv",
    "env",
    ".env",
    ".idea",
    ".vscode",
    ".DS_Store",
    "coverage",
    ".angular",
    ".cache",
    ".parcel-cache",
    "tmp",
    ".tmp",
}

# File extensions treated as binary (don't count lines)
BINARY_EXTENSIONS: set[str] = {
    ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".svg", ".webp",
    ".mp3", ".mp4", ".wav", ".ogg", ".webm", ".avi", ".mov",
    ".zip", ".tar", ".gz", ".bz2", ".xz", ".7z", ".rar",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".exe", ".dll", ".so", ".dylib", ".bin",
    ".woff", ".woff2", ".ttf", ".eot", ".otf",
    ".pyc", ".pyo", ".class", ".o", ".obj",
    ".db", ".sqlite", ".sqlite3",
    ".lock",  # lockfiles (count but mark as generated)
}

# Files typically auto-generated
GENERATED_PATTERNS: set[str] = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "Pipfile.lock",
    "poetry.lock",
    "Cargo.lock",
    "go.sum",
    "Gemfile.lock",
    "composer.lock",
    ".terraform.lock.hcl",
}
# ── Max limits ─────────────────────────────────────────
MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024  # 2MB — skip larger files
MAX_FILES_TO_SCAN = 10_000  # Safety cap
MAX_LINE_COUNT_FILE = 50_000  # Skip line counting for huge files
