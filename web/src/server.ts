/**
 * PINGER Web Server — Hono + Bun
 *
 * Phase 5C: Real-Time Progress + History + Export
 *
 * Routes:
 *   GET  /api/health    → Health check
 *   POST /api/scan      → Trigger a scan (returns JSON result)
 *   GET  /api/scan/ws   → WebSocket for real-time progress
 *   GET  /api/export    → Generate standalone HTML report
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import type {
  ApiResponse,
  HealthCheck,
  ScanRequest,
  ScanResult,
} from "./lib/types";
import { checkPinger, runScan, ScanError } from "./lib/scanner";
import { checkGourceDeps, streamGource, type GourceSession } from "./lib/gource";
import { analyzeStack } from "./lib/stack-analyser";

// ── App ───────────────────────────────────────────────

const app = new Hono();
const startTime = Date.now();

// Middleware
app.use("*", cors());
app.use("*", logger());

// ── Health Check ──────────────────────────────────────

app.get("/api/health", async (c) => {
  const pingerStatus = await checkPinger();

  const health: HealthCheck = {
    status: pingerStatus.available ? "ok" : "degraded",
    version: pingerStatus.version || "unknown",
    uptime_ms: Date.now() - startTime,
    python_available: true, // If we got here, node is up
    pinger_available: pingerStatus.available,
  };

  const response: ApiResponse<HealthCheck> = {
    ok: pingerStatus.available,
    data: health,
    timestamp: new Date().toISOString(),
  };

  if (!pingerStatus.available) {
    response.error = pingerStatus.error;
  }

  return c.json(response, pingerStatus.available ? 200 : 503);
});

// ── Scan Endpoint ─────────────────────────────────────

// Track active scans to prevent abuse
const activeScans = new Map<string, { startedAt: number }>();
const MAX_CONCURRENT_SCANS = 3;

app.post("/api/scan", async (c) => {
  // Parse request body
  let request: ScanRequest;
  try {
    request = await c.req.json<ScanRequest>();
  } catch {
    return c.json<ApiResponse>(
      {
        ok: false,
        error: "Invalid JSON body. Expected: { url: string, branch?: string, depth?: 'full'|'shallow', no_ai?: boolean }",
        timestamp: new Date().toISOString(),
      },
      400
    );
  }

  // Validate URL
  if (!request.url || typeof request.url !== "string") {
    return c.json<ApiResponse>(
      {
        ok: false,
        error: "Missing required field: url",
        timestamp: new Date().toISOString(),
      },
      400
    );
  }

  // Basic URL validation
  const urlPattern = /^https?:\/\/(github\.com|gitlab\.com|bitbucket\.org)\/.+\/.+/;
  if (!urlPattern.test(request.url)) {
    return c.json<ApiResponse>(
      {
        ok: false,
        error:
          "Invalid repository URL. Supported: GitHub, GitLab, Bitbucket URLs",
        timestamp: new Date().toISOString(),
      },
      400
    );
  }

  // Check concurrent limit
  if (activeScans.size >= MAX_CONCURRENT_SCANS) {
    return c.json<ApiResponse>(
      {
        ok: false,
        error: `Server busy: ${activeScans.size} scans running. Try again shortly.`,
        timestamp: new Date().toISOString(),
      },
      429
    );
  }

  // Track this scan
  const scanId = `${request.url}-${Date.now()}`;
  activeScans.set(scanId, { startedAt: Date.now() });

  console.log(
    `[scan] Starting: ${request.url} (branch: ${request.branch || "auto"}, depth: ${request.depth || "full"}, ai: ${!request.no_ai})`
  );

  try {
    const progressLines: string[] = []; // Run scan
    const result = await runScan(request, {
      onProgress: (line) => {
        progressLines.push(line);
        console.log(`[scan] ${line}`);
      },
    });

    // Run stack analysis (non-blocking — if it fails, scan still works)
    try {
      const stackResult = await analyzeStack(request.url);
      (result as any).stack_analysis = stackResult;
    } catch (e) {
      console.error("[stack-analyser] Failed:", e);
    }

    const elapsed = Date.now() - (activeScans.get(scanId)?.startedAt || Date.now());
    console.log(
      `[scan] Complete: ${request.url} — ${elapsed}ms, ${result.manifest?.total_files || 0} files`
    );

    return c.json<ApiResponse<ScanResult>>(
      {
        ok: true,
        data: result,
        timestamp: new Date().toISOString(),
      },
      200
    );
  } catch (err) {
    const elapsed = Date.now() - (activeScans.get(scanId)?.startedAt || Date.now());
    console.error(`[scan] Failed: ${request.url} — ${elapsed}ms`, err);

    if (err instanceof ScanError) {
      return c.json<ApiResponse>(
        {
          ok: false,
          error: err.message,
          timestamp: new Date().toISOString(),
        },
        500
      );
    }

    return c.json<ApiResponse>(
      {
        ok: false,
        error: `Unexpected error: ${err}`,
        timestamp: new Date().toISOString(),
      },
      500
    );
  } finally {
    activeScans.delete(scanId);
  }
});

// ── Info ───────────────────────────────────────────────

// ── WebSocket Scan (Real-Time Progress) ───────────────

// Store active WS connections for progress streaming
const wsClients = new Map<string, Set<any>>();

app.get("/api/scan/ws", async (c) => {
  // Upgrade handled by Bun.serve websocket handler below
  // This route is just a placeholder for Hono routing
  return c.text("WebSocket endpoint — upgrade required", 426);
});

// ── Static Files & Dashboard ──────────────────────────

const PUBLIC_DIR = new URL("./public/", import.meta.url).pathname;

// Dashboard SPA
app.get("/", async (c) => {
  const content = await Bun.file(PUBLIC_DIR + "index.html").text();
  return c.html(content);
});
app.get("/styles.css", async (c) => {
  const content = await Bun.file(PUBLIC_DIR + "styles.css").text();
  c.header("Content-Type", "text/css; charset=utf-8");
  return c.body(content);
});
app.get("/app.js", async (c) => {
  const content = await Bun.file(PUBLIC_DIR + "app.js").text();
  c.header("Content-Type", "text/javascript; charset=utf-8");
  return c.body(content);
});
app.get("/charts.js", async (c) => {
  const content = await Bun.file(PUBLIC_DIR + "charts.js").text();
  c.header("Content-Type", "text/javascript; charset=utf-8");
  return c.body(content);
});
app.get("/gource.js", async (c) => {
  const content = await Bun.file(PUBLIC_DIR + "gource.js").text();
  c.header("Content-Type", "text/javascript; charset=utf-8");
  return c.body(content);
});

// ── Start ─────────────────────────────────────────────

const PORT = Number(process.env.PORT) || 3000;

console.log(`
╔═════════════════════════════════════════════════════╗
║  🧠 PINGER Web — Phase 5D                           ║
║  Dashboard:  http://localhost:${PORT}               ║
║  API:        http://localhost:${PORT}/api/health    ║
║  WebSocket:  ws://localhost:${PORT}/api/scan/ws     ║
║  Press Ctrl+C to stop                               ║
╚═════════════════════════════════════════════════════╝
`);

// ── Bun Server with WebSocket Support ─────────────────

const server = Bun.serve({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);

    // WebSocket upgrade for /api/scan/ws
    if (url.pathname === "/api/scan/ws") {
      const scanUrl = url.searchParams.get("url");
      const branch = url.searchParams.get("branch") || "";
      const depth = url.searchParams.get("depth") || "full";
      const noAi = url.searchParams.get("no_ai") === "true";

      if (!scanUrl) {
        return new Response(JSON.stringify({ error: "Missing ?url= parameter" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const upgraded = server.upgrade(req, {
        data: { type: "scan", url: scanUrl, branch, depth, noAi },
      });

      if (upgraded) return undefined;
      return new Response("WebSocket upgrade failed", { status: 500 });
    }

    // WebSocket upgrade for /api/gource/ws
    if (url.pathname === "/api/gource/ws") {
      const repoUrl = url.searchParams.get("url");
      const resolution = url.searchParams.get("resolution") || "1280x720";
      const speed = url.searchParams.get("speed") || "0.3";
      const title = url.searchParams.get("title") || "";

      if (!repoUrl) {
        return new Response(JSON.stringify({ error: "Missing ?url= parameter" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      // Check deps before upgrading
      const deps = checkGourceDeps();
      if (!deps.available) {
        return new Response(JSON.stringify({ error: `Missing: ${deps.missing.join(", ")}` }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }

      const upgraded = server.upgrade(req, {
        data: { type: "gource", repoUrl, resolution, speed: parseFloat(speed), title },
      });

      if (upgraded) return undefined;
      return new Response("WebSocket upgrade failed", { status: 500 });
    }

    // All other routes handled by Hono
    return app.fetch(req, { ip: server.requestIP(req) });
  },

  websocket: {
    async open(ws: any) {
      const wsType = ws.data?.type;

      // ── Gource streaming ──────────────────────
      if (wsType === "gource") {
        const { repoUrl, resolution, speed, title } = ws.data;
        console.log(`[gource-ws] Starting stream: ${repoUrl}`);

        ws.send(JSON.stringify({ type: "status", message: "Initializing Gource..." }));

        const session = await streamGource(
          {
            repoUrl,
            resolution,
            secondsPerDay: speed,
            title: title || undefined,
          },
          // onChunk — send binary video data
          (chunk: Buffer) => {
            try {
              ws.sendBinary(chunk);
            } catch { }
          },
          // onStatus
          (msg: string) => {
            try {
              ws.send(JSON.stringify({ type: "status", message: msg }));
            } catch { }
          },
          // onDone
          () => {
            try {
              ws.send(JSON.stringify({ type: "done" }));
              console.log(`[gource-ws] Stream complete: ${repoUrl}`);
              ws.close();
            } catch { }
          },
          // onError
          (err: string) => {
            try {
              ws.send(JSON.stringify({ type: "error", message: err }));
              console.error(`[gource-ws] Error: ${err}`);
              ws.close();
            } catch { }
          },
        );

        // Store session for cleanup on disconnect
        (ws as any)._gourceSession = session;
        return;
      }

      // ── Scan streaming (existing) ─────────────
      const { url, branch, depth, noAi } = ws.data;
      const scanId = `ws-${Date.now()}`;

      console.log(`[ws] Connected: ${url}`);
      ws.send(JSON.stringify({ type: "status", step: 0, total: 11, message: "Connected to PINGER agent" }));

      // Check concurrent scans
      if (activeScans.size >= MAX_CONCURRENT_SCANS) {
        ws.send(JSON.stringify({ type: "error", message: "Server busy — too many scans running" }));
        ws.close();
        return;
      }

      activeScans.set(scanId, { startedAt: Date.now() });

      try {
        let stepCount = 0;

        const result = await runScan(
          { url, branch, depth: depth as any, no_ai: noAi },
          {
            onProgress: (line: string) => {
              // Parse Rich progress output into structured steps
              const stepMatch = line.match(/[✅⚠️❌✓✗]\s*(.*)/);
              if (stepMatch || line.includes("...")) {
                stepCount++;
                ws.send(JSON.stringify({
                  type: "progress",
                  step: Math.min(stepCount, 11),
                  total: 11,
                  message: line.replace(/\s+/g, " ").trim(),
                  raw: line,
                }));
              }
            },
          }
        );

        ws.send(JSON.stringify({ type: "progress", step: 11, total: 12, message: "Scan complete — running stack analysis..." }));

        // Run stack analysis (700+ tech detection)
        try {
          const stackResult = await analyzeStack(url, (msg) => {
            ws.send(JSON.stringify({ type: "progress", step: 11, total: 12, message: `🔍 ${msg}` }));
          });
          (result as any).stack_analysis = stackResult;
          ws.send(JSON.stringify({ type: "progress", step: 12, total: 12, message: "✅ Stack analysis complete" }));
        } catch (e: any) {
          console.error("[stack-analyser] Failed:", e?.message);
          ws.send(JSON.stringify({ type: "progress", step: 12, total: 12, message: "⚠️ Stack analysis skipped" }));
        }

        // Send the full result
        ws.send(JSON.stringify({ type: "result", data: result }));
        console.log(`[ws] Scan complete: ${url}`);

      } catch (err: any) {
        ws.send(JSON.stringify({
          type: "error",
          message: err.message || "Scan failed",
          stderr: err.stderr || "",
        }));
        console.error(`[ws] Scan failed: ${url}`, err.message);
      } finally {
        activeScans.delete(scanId);
        ws.close();
      }
    },

    message(ws: any, message: any) {
      // Client can send ping
      if (message === "ping") ws.send("pong");
    },

    close(ws: any) {
      // Kill gource session if client disconnects
      if ((ws as any)._gourceSession) {
        (ws as any)._gourceSession.kill();
        console.log("[gource-ws] Client disconnected, killed session");
      } else {
        console.log("[ws] Client disconnected");
      }
    },
  },
});
