/**
 * PINGER Web — TypeScript type definitions
 *
 * These mirror the Python dataclasses in src/pinger/models/
 * and src/pinger/brain/llm/analyzer.py exactly.
 *
 * Generated for Phase 5A — the API bridge.
 */

// ── Enums ─────────────────────────────────────────────

export type RepoProvider = "github" | "gitlab" | "bitbucket" | "unknown";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type VersionStatus =
  | "consistent"
  | "compatible"
  | "mismatch"
  | "outdated"
  | "unknown";

export type DependencyScope =
  | "runtime"
  | "dev"
  | "build"
  | "test"
  | "optional"
  | "peer";

export type DependencyEcosystem =
  | "pypi"
  | "npm"
  | "go"
  | "cargo"
  | "docker"
  | "unknown";

export type ArchitecturePattern =
  | "Monolith"
  | "Microservice"
  | "MVC"
  | "API Server"
  | "CLI Tool"
  | "Library / Package"
  | "Full-Stack App"
  | "Static Site"
  | "Data Pipeline"
  | "ML / Data Science"
  | "Serverless"
  | "Unknown";

// ── Repository ────────────────────────────────────────

export interface RepoInfo {
  url: string;
  name: string;
  owner: string;
  full_name: string;
  provider: RepoProvider;
  provider_name: string; // computed
  branch: string;
  local_path: string | null;
  is_private: boolean;
  clone_time_ms: number;
}

// ── File Manifest ─────────────────────────────────────

export interface FileNode {
  path: string;
  name: string;
  extension: string;
  language: string;
  size_bytes: number;
  line_count: number;
  is_binary: boolean;
  is_generated: boolean;
  // computed
  directory: string;
  size_kb: number;
}

export interface DirectoryNode {
  path: string;
  name: string;
  file_count: number;
  total_size_bytes: number;
  total_lines: number;
  children_dirs: string[];
  children_files: string[];
}

export interface LanguageStats {
  language: string;
  file_count: number;
  line_count: number;
  byte_count: number;
  percentage: number;
  extensions: string[];
  color: string;
}

export interface GitCommit {
  hash: string;
  short_hash: string;
  author_name: string;
  author_email: string;
  timestamp: string; // ISO 8601
  message: string;
  files_changed: number;
  insertions: number;
  deletions: number;
  changed_files: string[];
}

export interface ContributorStats {
  name: string;
  email: string;
  commit_count: number;
  first_commit: string | null;
  last_commit: string | null;
  lines_added: number;
  lines_deleted: number;
}

export interface GitHistory {
  total_commits: number;
  total_contributors: number;
  first_commit_date: string | null;
  last_commit_date: string | null;
  commits: GitCommit[];
  contributors: ContributorStats[];
  commits_by_month: Record<string, number>;
}

export interface FileManifest {
  total_files: number;
  total_dirs: number;
  total_lines: number;
  total_size_bytes: number;
  files: FileNode[];
  directories: DirectoryNode[];
  languages: LanguageStats[];
  top_level_dirs: string[];
  git_history: GitHistory;
  // computed
  total_size_mb: number;
  primary_language: string;
}

// ── Version Detection ─────────────────────────────────

export interface VersionSource {
  source_file: string;
  language: string;
  raw_value: string;
  normalized: string;
  is_range: boolean;
  status: VersionStatus;
  emoji: string;
  // computed
  major_minor: string;
}

export interface VersionConflict {
  language: string;
  sources: VersionSource[];
  description: string;
  severity: string;
}

export interface VersionReport {
  sources: VersionSource[];
  conflicts: VersionConflict[];
  languages_detected: string[];
  // computed
  total_sources: number;
  total_conflicts: number;
  has_conflicts: boolean;
}

// ── Dependencies ──────────────────────────────────────

export interface Dependency {
  name: string;
  version_spec: string;
  scope: DependencyScope;
  ecosystem: DependencyEcosystem;
  source_file: string;
  is_pinned: boolean;
  extras: string[];
  // computed
  display_version: string;
  ecosystem_icon: string;
}

export interface DependencyReport {
  dependencies: Dependency[];
  source_files: string[];
  // computed
  total: number;
  pinned_count: number;
  pinned_ratio: number;
}

// ── Security ──────────────────────────────────────────

export interface SecurityFinding {
  title: string;
  description: string;
  severity: Severity;
  category: string;
  file_path: string;
  line_number: number;
  evidence: string;
  recommendation: string;
}

export interface SecurityReport {
  findings: SecurityFinding[];
  score: number;
  grade: string;
  has_gitignore_env: boolean;
  has_security_policy: boolean;
  has_dependabot: boolean;
  has_secret_scanning: boolean;
  runs_as_root_docker: boolean;
  // computed
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  total_findings: number;
  score_color: string;
}

// ── Architecture ──────────────────────────────────────

export interface FrameworkSignal {
  name: string;
  category: string;
  confidence: number;
  source_file: string;
  emoji: string;
}

export interface ArchitectureReport {
  pattern: ArchitecturePattern;
  confidence: number;
  description: string;
  frameworks: FrameworkSignal[];
  entry_points: string[];
  has_tests: boolean;
  has_docs: boolean;
  has_ci: boolean;
  has_docker: boolean;
  has_api_spec: boolean;
  layer_summary: string;
}

// ── Quality ───────────────────────────────────────────

export interface QualitySignal {
  name: string;
  present: boolean;
  description: string;
  impact: string;
  emoji: string;
}

export interface QualityReport {
  signals: QualitySignal[];
  test_ratio: number;
  doc_ratio: number;
  avg_file_size_lines: number;
  max_file_lines: number;
  max_file_path: string;
  has_type_checking: boolean;
  has_linter: boolean;
  has_formatter: boolean;
  has_pre_commit: boolean;
  // computed
  quality_score: number;
}

// ── Health Score ───────────────────────────────────────

export interface HealthScore {
  total: number;
  security: number;
  quality: number;
  maintenance: number;
  grade: string;
  // computed
  grade_color: string;
  grade_emoji: string;
}

// ── AI Insights ───────────────────────────────────────

export interface TokenUsageCall {
  model: string;
  purpose: string;
  prompt_tokens: number;
  completion_tokens: number;
  time_ms: number;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  total_calls: number;
  total_time_ms: number;
  errors: number;
  calls: TokenUsageCall[];
  // computed
  avg_time_ms: number;
}

export interface AIInsights {
  summary: string;
  architecture_narrative: string;
  risk_assessment: string;
  recommendations: string;
  roast: string;
  model_used: string;
  token_usage: TokenUsage;
  errors: string[];
  enabled: boolean;
  // computed
  has_content: boolean;
  success_count: number;
  total_sections: number;
}

// ── Analysis Result ───────────────────────────────────

export interface AnalysisResult {
  security: SecurityReport;
  architecture: ArchitectureReport;
  quality: QualityReport;
  health: HealthScore;
  ai_insights?: AIInsights;
}

// ── Scan Result (top-level) ───────────────────────────

export interface ScanResult {
  repo: RepoInfo;
  manifest: FileManifest;
  version_report: VersionReport;
  dependency_report: DependencyReport;
  analysis: AnalysisResult;
  scan_duration_ms: number;
  scanned_at: string; // ISO 8601
  pinger_version: string;
  errors: string[];
  // computed
  success: boolean;
}

// ── Scan Request ──────────────────────────────────────

export interface ScanRequest {
  url: string;
  branch?: string;
  depth?: "full" | "shallow";
  no_ai?: boolean;
}

// ── API Response Wrappers ─────────────────────────────

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface ScanProgress {
  step: number;
  total_steps: number;
  message: string;
  status: "running" | "done" | "error";
}

export interface HealthCheck {
  status: "ok" | "degraded" | "error";
  version: string;
  uptime_ms: number;
  python_available: boolean;
  pinger_available: boolean;
}
