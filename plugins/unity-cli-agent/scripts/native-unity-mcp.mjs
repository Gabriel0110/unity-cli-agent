#!/usr/bin/env node
import { spawn } from "node:child_process";

const executable = process.env.UNITY_CLI_PATH?.trim() || "unity";
const args = ["mcp"];
if (process.env.UNITY_PROJECT_PATH?.trim()) args.push("--project-path", process.env.UNITY_PROJECT_PATH.trim());

const child = spawn(executable, args, { stdio: "inherit", shell: false, windowsHide: true });
child.on("error", (error) => {
  console.error(`Unable to start Unity's native MCP server with '${executable}': ${error.message}`);
  console.error("Install Unity CLI or set UNITY_CLI_PATH to its absolute executable path.");
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  if (signal) console.error(`Unity native MCP exited after ${signal}.`);
  process.exit(code ?? 1);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
    setTimeout(() => process.exit(1), 2_000).unref();
  });
}
