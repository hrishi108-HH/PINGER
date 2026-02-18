/**
 * PINGER — Real Gource Streaming
 *
 * Runs the actual Gource binary headlessly (via xvfb-run),
 * encodes to fragmented MP4 via ffmpeg, and streams chunks
 * back through a callback for WebSocket delivery.
 */

import { spawn } from "child_process";
import { mkdtempSync, rmSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

// ── Dependency Check ──────────────────────────────────

interface DepCheck {
    available: boolean;
    missing: string[];
}

export function checkGourceDeps(): DepCheck {
    const deps = ["gource", "ffmpeg", "xvfb-run"];
    const missing: string[] = [];

    for (const dep of deps) {
        try {
            Bun.spawnSync({ cmd: ["which", dep], stdout: "pipe", stderr: "pipe" });
            const result = Bun.spawnSync({ cmd: ["which", dep], stdout: "pipe" });
            if (result.exitCode !== 0) missing.push(dep);
        } catch {
            missing.push(dep);
        }
    }

    return { available: missing.length === 0, missing };
}

// ── Gource Config ─────────────────────────────────────

export interface GourceConfig {
    repoUrl: string;
    resolution?: string;       // e.g. "1280x720"
    secondsPerDay?: number;    // default 0.3
    autoSkipSeconds?: number;  // default 0.5
    maxFiles?: number;         // default 300
    framerate?: number;        // default 30
    background?: string;       // hex without #, default "07070d"
    title?: string;            // overlay title
}

// ── Clone Repo ────────────────────────────────────────

async function cloneRepo(url: string): Promise<string> {
    const tmpDir = mkdtempSync(join(tmpdir(), "pinger-gource-"));

    const proc = Bun.spawn({
        cmd: ["git", "clone", "--single-branch", url, tmpDir],
        stdout: "pipe",
        stderr: "pipe",
    });

    const exitCode = await proc.exited;
    if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        rmSync(tmpDir, { recursive: true, force: true });
        throw new Error(`Git clone failed: ${stderr.slice(0, 200)}`);
    }

    return tmpDir;
}

// ── Stream Gource ─────────────────────────────────────

export interface GourceSession {
    kill: () => void;
    repoDir: string;
}

export async function streamGource(
    config: GourceConfig,
    onChunk: (data: Buffer) => void,
    onStatus: (msg: string) => void,
    onDone: () => void,
    onError: (err: string) => void,
): Promise<GourceSession> {
    const {
        resolution = "1280x720",
        secondsPerDay = 0.3,
        autoSkipSeconds = 0.5,
        maxFiles = 300,
        framerate = 30,
        background = "07070d",
        title,
    } = config;

    const [width, height] = resolution.split("x").map(Number);

    // 1. Clone the repo
    onStatus("Cloning repository...");
    let repoDir: string;
    try {
        repoDir = await cloneRepo(config.repoUrl);
    } catch (err: any) {
        onError(`Clone failed: ${err.message}`);
        return { kill: () => { }, repoDir: "" };
    }

    onStatus("Starting Gource render...");

    // 2. Build gource args
    const gourceArgs = [
        "--auto-servernum",
        "--server-args", `-screen 0 ${width}x${height}x24`,
        "gource",
        repoDir,
        "--seconds-per-day", String(secondsPerDay),
        "--auto-skip-seconds", String(autoSkipSeconds),
        "--max-files", String(maxFiles),
        "--hide", "filenames,mouse,progress",
        "--font-size", "14",
        "--background-colour", background,
        "--output-framerate", String(framerate),
        "--viewport", `${width}x${height}`,
        "-o", "-",  // output PPM to stdout
    ];

    if (title) {
        gourceArgs.push("--title", title);
    }

    // 3. Build ffmpeg args for fragmented MP4
    const ffmpegArgs = [
        "-y",
        "-r", String(framerate),
        "-f", "image2pipe",
        "-vcodec", "ppm",
        "-i", "-",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-tune", "zerolatency",
        "-pix_fmt", "yuv420p",
        "-g", String(framerate),      // keyframe every second
        "-f", "mp4",
        "-movflags", "frag_keyframe+empty_moov+default_base_moof",
        "pipe:1",
    ];

    // 4. Spawn xvfb-run → gource (PPM out)
    const gource = spawn("xvfb-run", gourceArgs, {
        stdio: ["ignore", "pipe", "pipe"],
    });

    // 5. Spawn ffmpeg (PPM in → fMP4 out)
    const ffmpeg = spawn("ffmpeg", ffmpegArgs, {
        stdio: ["pipe", "pipe", "pipe"],
    });

    // Pipe gource stdout → ffmpeg stdin
    gource.stdout.pipe(ffmpeg.stdin);

    // Log gource stderr (progress info)
    let gourceStarted = false;
    gource.stderr.on("data", (data: Buffer) => {
        const msg = data.toString().trim();
        if (msg && !gourceStarted) {
            gourceStarted = true;
            onStatus("Gource rendering...");
        }
    });

    // Stream ffmpeg stdout → callback
    ffmpeg.stdout.on("data", (chunk: Buffer) => {
        onChunk(chunk);
    });

    ffmpeg.stderr.on("data", () => {
        // ffmpeg progress — ignore
    });

    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        try { gource.kill("SIGTERM"); } catch { }
        try { ffmpeg.kill("SIGTERM"); } catch { }
        // Clean up cloned repo
        setTimeout(() => {
            try { rmSync(repoDir, { recursive: true, force: true }); } catch { }
        }, 2000);
    };

    // Handle completion
    ffmpeg.on("close", (code) => {
        if (code === 0 || code === null) {
            onDone();
        } else {
            onError(`ffmpeg exited with code ${code}`);
        }
        cleanup();
    });

    gource.on("error", (err) => {
        onError(`Gource error: ${err.message}`);
        cleanup();
    });

    ffmpeg.on("error", (err) => {
        onError(`ffmpeg error: ${err.message}`);
        cleanup();
    });

    gource.on("close", (code) => {
        // When gource finishes, close ffmpeg stdin to signal end
        try { ffmpeg.stdin.end(); } catch { }
    });

    return { kill: cleanup, repoDir };
}
