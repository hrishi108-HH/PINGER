"""File tree walker and manifest builder.

Walks the cloned repository, catalogues every file, detects languages,
counts lines, computes sizes, and builds a complete FileManifest.
"""

from __future__ import annotations

import os
from collections import Counter, defaultdict
from pathlib import Path

from pinger.models.repo import (
    DirectoryNode,
    FileManifest,
    FileNode,
    LanguageStats,
)
from pinger.utils.constants import (
    BINARY_EXTENSIONS,
    EXTENSION_LANGUAGE_MAP,
    FILENAME_LANGUAGE_MAP,
    GENERATED_PATTERNS,
    IGNORE_DIRS,
    LANGUAGE_COLORS,
    MAX_FILE_SIZE_BYTES,
    MAX_FILES_TO_SCAN,
    MAX_LINE_COUNT_FILE,
)


def detect_language(file_path: Path) -> str:
    """Detect the programming language of a file.

    Checks filename first (for special names like Makefile, Dockerfile),
    then falls back to extension-based detection.
    """
    name = file_path.name

    # Check special filenames
    if name in FILENAME_LANGUAGE_MAP:
        return FILENAME_LANGUAGE_MAP[name]

    # Check extension
    ext = file_path.suffix.lower()
    if ext in EXTENSION_LANGUAGE_MAP:
        return EXTENSION_LANGUAGE_MAP[ext]

    return "Other"


def is_binary(file_path: Path) -> bool:
    """Check if a file is binary based on extension."""
    return file_path.suffix.lower() in BINARY_EXTENSIONS


def is_generated(file_path: Path) -> bool:
    """Check if a file is auto-generated (lockfiles, compiled, etc)."""
    return file_path.name in GENERATED_PATTERNS


def should_ignore_dir(dir_name: str) -> bool:
    """Check if a directory should be skipped."""
    return dir_name in IGNORE_DIRS or dir_name.startswith(".")


def count_lines(file_path: Path) -> int:
    """Count lines in a text file. Returns 0 for binary/unreadable files."""
    try:
        size = file_path.stat().st_size
        if size == 0:
            return 0
        if size > MAX_LINE_COUNT_FILE:
            # Estimate for very large files
            return size // 40  # ~40 bytes per line average

        with open(file_path, "rb") as f:
            # Read in binary and count newlines — fast and encoding-safe
            return sum(1 for _ in f)
    except (OSError, PermissionError):
        return 0


def walk_repository(repo_path: Path) -> FileManifest:
    """Walk the entire repository and build a complete FileManifest.

    Args:
        repo_path: Path to the root of the cloned repository.

    Returns:
        FileManifest with all files, directories, language stats.
    """
    files: list[FileNode] = []
    dir_map: dict[str, DirectoryNode] = {}
    lang_counter: Counter[str] = Counter()
    lang_lines: Counter[str] = Counter()
    lang_bytes: Counter[str] = Counter()
    lang_exts: dict[str, set[str]] = defaultdict(set)
    top_level_dirs: list[str] = []
    total_lines = 0
    total_size = 0
    file_count = 0

    for root, dirs, filenames in os.walk(repo_path):
        # Filter out ignored directories (in-place to prevent os.walk from descending)
        dirs[:] = [d for d in dirs if not should_ignore_dir(d)]
        dirs.sort()

        rel_root = os.path.relpath(root, repo_path)
        if rel_root == ".":
            rel_root = ""
            top_level_dirs = sorted(dirs)

        # Track directory
        if rel_root:
            dir_map[rel_root] = DirectoryNode(
                path=rel_root,
                name=os.path.basename(root),
                children_dirs=[os.path.join(rel_root, d) for d in dirs],
                children_files=[],
            )

        for fname in sorted(filenames):
            if file_count >= MAX_FILES_TO_SCAN:
                break

            file_path = Path(root) / fname
            rel_path = os.path.relpath(file_path, repo_path)

            # Skip files that start with dot (hidden)
            if fname.startswith(".") and fname not in FILENAME_LANGUAGE_MAP:
                # Allow known dotfiles like .gitignore
                if fname not in (".gitignore", ".gitattributes", ".editorconfig",
                                  ".prettierrc", ".eslintrc", ".babelrc",
                                  ".env.example", ".dockerignore", ".npmrc"):
                    continue

            try:
                stat = file_path.stat()
            except (OSError, PermissionError):
                continue

            # Skip very large files
            if stat.st_size > MAX_FILE_SIZE_BYTES:
                continue

            # Detect attributes
            ext = file_path.suffix.lower()
            is_bin = is_binary(file_path)
            is_gen = is_generated(file_path)
            language = detect_language(file_path)
            line_count = 0 if is_bin else count_lines(file_path)

            node = FileNode(
                path=rel_path,
                name=fname,
                extension=ext,
                language=language,
                size_bytes=stat.st_size,
                line_count=line_count,
                is_binary=is_bin,
                is_generated=is_gen,
            )
            files.append(node)
            file_count += 1

            # Accumulate stats (exclude binary and generated from language stats)
            total_size += stat.st_size
            total_lines += line_count

            if not is_bin and not is_gen and language != "Other":
                lang_counter[language] += 1
                lang_lines[language] += line_count
                lang_bytes[language] += stat.st_size
                if ext:
                    lang_exts[language].add(ext)

            # Track in parent directory
            if rel_root and rel_root in dir_map:
                dir_node = dir_map[rel_root]
                dir_node.children_files.append(rel_path)
                dir_node.file_count += 1
                dir_node.total_size_bytes += stat.st_size
                dir_node.total_lines += line_count

    # ── Build Language Stats ──────────────────────────
    total_code_lines = sum(lang_lines.values()) or 1  # avoid div by zero
    languages: list[LanguageStats] = []
    for lang, count in lang_counter.most_common():
        languages.append(
            LanguageStats(
                language=lang,
                file_count=count,
                line_count=lang_lines[lang],
                byte_count=lang_bytes[lang],
                percentage=round((lang_lines[lang] / total_code_lines) * 100, 1),
                extensions=sorted(lang_exts.get(lang, set())),
                color=LANGUAGE_COLORS.get(lang, "#888888"),
            )
        )

    # ── Build Manifest ────────────────────────────────
    return FileManifest(
        total_files=len(files),
        total_dirs=len(dir_map),
        total_lines=total_lines,
        total_size_bytes=total_size,
        files=files,
        directories=list(dir_map.values()),
        languages=languages,
        top_level_dirs=top_level_dirs,
    )
