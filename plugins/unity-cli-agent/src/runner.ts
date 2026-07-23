import { spawn } from "node:child_process";
import { resolve } from "node:path";

export const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

export interface UnityRunOptions {
  cwd?: string;
  timeoutMs?: number;
  format?: "json" | "ndjson" | "human";
  nonInteractive?: boolean;
}

export interface UnityRunResult {
  ok: boolean;
  exitCode: number | null;
  exitMeaning: string;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  durationMs: number;
  executable: string;
  args: string[];
  cwd: string;
  data?: unknown;
  stdout: string;
  stderr: string;
  truncated: boolean;
}

export function unityExecutable(env: NodeJS.ProcessEnv = process.env): string {
  return env.UNITY_CLI_PATH?.trim() || "unity";
}

export function defaultWorkingDirectory(env: NodeJS.ProcessEnv = process.env): string {
  return resolve(env.UNITY_PROJECT_PATH?.trim() || process.cwd());
}

function exitMeaning(code: number | null, signal: NodeJS.Signals | null, timedOut: boolean): string {
  if (timedOut) return "timeout";
  if (signal) return `terminated by ${signal}`;
  if (code === 0) return "success";
  if (code === 1) return "general error";
  if (code === 6) return "Unity tests completed with failures";
  if (code === 130) return "cancelled";
  return code === null ? "process did not start" : `Unity CLI exit code ${code}`;
}

export function parseStructuredOutput(text: string): unknown | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  try {
    return JSON.parse(trimmed);
  } catch {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return undefined;
    try {
      return lines.map((line) => JSON.parse(line));
    } catch {
      return undefined;
    }
  }
}

function boundedAppend(current: string, chunk: Buffer, maxBytes: number): { value: string; truncated: boolean } {
  const remaining = Math.max(0, maxBytes - Buffer.byteLength(current));
  if (remaining === 0) return { value: current, truncated: true };
  const slice = chunk.subarray(0, remaining);
  return { value: current + slice.toString("utf8"), truncated: slice.length < chunk.length };
}

export async function runUnity(rawArgs: readonly string[], options: UnityRunOptions = {}): Promise<UnityRunResult> {
  const executable = unityExecutable();
  const cwd = resolve(options.cwd || defaultWorkingDirectory());
  const timeoutMs = Math.max(1, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const configuredMax = Number(process.env.UNITY_MCP_MAX_OUTPUT_BYTES || DEFAULT_MAX_OUTPUT_BYTES);
  const maxBytes = Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : DEFAULT_MAX_OUTPUT_BYTES;
  const prefix: string[] = [];

  if (options.format && options.format !== "human") prefix.push("--format", options.format);
  if (options.format === "human") prefix.push("--format", "human");
  prefix.push("--no-banner");
  if (options.nonInteractive !== false) prefix.push("--non-interactive");

  const args = [...prefix, ...rawArgs];
  const started = Date.now();
  let stdout = "";
  let stderr = "";
  let truncated = false;
  let timedOut = false;

  return await new Promise<UnityRunResult>((resolveResult) => {
    const child = spawn(executable, args, {
      cwd,
      env: process.env,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2_000).unref();
    }, timeoutMs);
    timeout.unref();

    child.stdout?.on("data", (chunk: Buffer) => {
      const next = boundedAppend(stdout, chunk, maxBytes);
      stdout = next.value;
      truncated ||= next.truncated;
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      const next = boundedAppend(stderr, chunk, maxBytes);
      stderr = next.value;
      truncated ||= next.truncated;
    });

    let spawnError: Error | undefined;
    child.on("error", (error) => {
      spawnError = error;
    });
    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      if (spawnError) {
        stderr = [stderr, spawnError.message, "Install Unity CLI or set UNITY_CLI_PATH to its absolute executable path."].filter(Boolean).join("\n");
      }
      const data = parseStructuredOutput(stdout);
      const result: UnityRunResult = {
        ok: code === 0 && !timedOut && !spawnError,
        exitCode: code,
        exitMeaning: exitMeaning(code, signal, timedOut),
        signal,
        timedOut,
        durationMs: Date.now() - started,
        executable,
        args,
        cwd,
        stdout,
        stderr,
        truncated
      };
      if (data !== undefined) result.data = data;
      resolveResult(result);
    });
  });
}
