/**
 * Scanner Bridge — spawns the Python PINGER CLI as a subprocess
 * and captures the JSON output.
 *
 * This is the critical link between the Bun web server and the
 * Python intelligence engine.
 */

import type { ScanRequest, ScanResult } from "./types";

// ── Config ────────────────────────────────────────────

const PINGER_BIN = process.env.PINGER_BIN || "pinger";
const SCAN_TIMEOUT_MS = Number(process.env.SCAN_TIMEOUT_MS) || 300_000; // 5 min
const VENV_PATH = process.env.PINGER_VENV || "";

/**
 * Resolve the pinger binary path.
 * If a venv path is provided, use the venv's bin/pinger.
 */
function resolveBin(): string {
  if (VENV_PATH) {
    return `${VENV_PATH}/bin/pinger`;
  }
  return PINGER_BIN;
}

// ── Scanner ───────────────────────────────────────────

export interface ScanOptions {
  /** Called with stderr lines for progress updates */
  onProgress?: (line: string) => void;
  /** Abort signal to cancel the scan */
  signal?: AbortSignal;
}

export class ScanError extends Error {
  constructor(
    message: string,
    public readonly exitCode: number | null = null,
    public readonly stderr: string = ""
  ) {
    super(message);
    this.name = "ScanError";
  }
}

/**
 * Run a PINGER scan and return the parsed ScanResult.
 *
 * Spawns: `pinger scan <url> --output json [--branch X] [--depth X] [--no-ai]`
 * Captures stdout (JSON) and stderr (progress).
 */
export async function runScan(
  request: ScanRequest,
  options: ScanOptions = {}
): Promise<ScanResult> {
  const bin = resolveBin();

  // Build args
  const args: string[] = ["scan", request.url, "--output", "json"];

  if (request.branch) {
    args.push("--branch", request.branch);
  }
  if (request.depth === "shallow") {
    args.push("--depth", "shallow");
  }
  if (request.no_ai) {
    args.push("--no-ai");
  }

  console.log(`[scanner] ${bin} ${args.join(" ")}`);

  // Spawn subprocess
  const proc = Bun.spawn([bin, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    env: {
      ...process.env,
      // Ensure Python doesn't buffer output
      PYTHONUNBUFFERED: "1",
    },
  });

  // Collect stderr for progress (stream line by line)
  const stderrChunks: string[] = [];
  const stderrReader = (async () => {
    const reader = proc.stderr.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) {
          stderrChunks.push(trimmed);
          options.onProgress?.(trimmed);
        }
      }
    }

    // Flush remaining
    if (buffer.trim()) {
      stderrChunks.push(buffer.trim());
      options.onProgress?.(buffer.trim());
    }
  })();

  // Set timeout
  const timeoutId = setTimeout(() => {
    proc.kill();
  }, SCAN_TIMEOUT_MS);

  // Wait for completion
  const [exitCode] = await Promise.all([proc.exited, stderrReader]);
  clearTimeout(timeoutId);

  // Read stdout
  const stdoutText = await new Response(proc.stdout).text();

  if (exitCode !== 0) {
    throw new ScanError(
      `pinger exited with code ${exitCode}`,
      exitCode,
      stderrChunks.join("\n")
    );
  }

  // Parse JSON from stdout
  if (!stdoutText.trim()) {
    throw new ScanError(
      "pinger produced no output",
      exitCode,
      stderrChunks.join("\n")
    );
  }

  try {
    const result: ScanResult = JSON.parse(stdoutText);
    return result;
  } catch (e) {
    throw new ScanError(
      `Failed to parse pinger JSON output: ${e}`,
      exitCode,
      stdoutText.slice(0, 500)
    );
  }
}

// ── Healthcheck ───────────────────────────────────────

/**
 * Check if the pinger CLI is available and working.
 */
export async function checkPinger(): Promise<{
  available: boolean;
  version: string;
  error?: string;
}> {
  try {
    const bin = resolveBin();
    const proc = Bun.spawn([bin, "--version"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const exitCode = await proc.exited;
    const output = await new Response(proc.stdout).text();

    if (exitCode === 0) {
      return {
        available: true,
        version: output.trim().replace(/^pinger,?\s*version\s*/i, ""),
      };
    }
    return { available: false, version: "", error: `Exit code ${exitCode}` };
  } catch (e) {
    return {
      available: false,
      version: "",
      error: `${e}`,
    };
  }
}
