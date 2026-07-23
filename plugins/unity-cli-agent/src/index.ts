import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as z from "zod/v4";
import { runUnity, type UnityRunResult } from "./runner.js";
import { commandName, requireConfirmation, validateGenericCommand, validateTokens } from "./safety.js";

const VERSION = "0.1.0";
const architecture = z.enum(["x86_64", "arm64"]);
const target = z.object({
  projectPath: z.string().optional().describe("Unity project path used for CLI discovery or Editor targeting."),
  runtime: z.string().optional().describe("Development Player process name."),
  runtimePath: z.string().optional().describe("Directory or file location used to discover a Player port descriptor.")
});

function textResult(result: UnityRunResult) {
  const structuredContent = { result };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
    isError: !result.ok
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

async function call(args: string[], cwd?: string, timeoutSeconds?: number, format: "json" | "ndjson" | "human" = "json") {
  return textResult(await runUnity(args, {
    ...(cwd ? { cwd } : {}),
    ...(timeoutSeconds ? { timeoutMs: timeoutSeconds * 1_000 } : {}),
    format
  }));
}

function targetArgs(input: z.infer<typeof target>): string[] {
  const args: string[] = [];
  if (input.projectPath) args.push("--project-path", input.projectPath);
  if (input.runtime) args.push("--runtime", input.runtime);
  if (input.runtimePath) args.push("--runtime-path", input.runtimePath);
  return args;
}

const server = new McpServer(
  { name: "unity-cli-agent", version: VERSION },
  {
    instructions: [
      "Use unity_cli_status first when Unity CLI availability is unknown.",
      "Use unity_live_status before unity_live_command or unity_eval, and target projectPath when multiple Editors are open.",
      "Prefer the typed workflow tools. Use unity_cli_run only for CLI capabilities not yet represented by a typed tool.",
      "Never place credentials, serials, keystores, or passwords in MCP arguments. Treat unity_eval as arbitrary local code execution."
    ].join(" ")
  }
);

server.registerTool("unity_cli_status", {
  title: "Inspect Unity CLI",
  description: "Check the Unity CLI version and optionally run its structured doctor diagnostics. Start here on an unfamiliar machine.",
  inputSchema: z.object({
    doctor: z.boolean().default(false),
    cwd: z.string().optional(),
    timeoutSeconds: z.number().int().min(1).max(300).default(60)
  }),
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
}, async ({ doctor, cwd, timeoutSeconds }) => {
  try {
    return await call(doctor ? ["doctor"] : ["--version"], cwd, timeoutSeconds, doctor ? "json" : "human");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_cli_help", {
  title: "Read Unity CLI Help",
  description: "Read authoritative help from the installed experimental Unity CLI. Pass command segments such as ['projects','clone']; omit them for top-level help.",
  inputSchema: z.object({ command: z.array(z.string()).max(4).default([]), cwd: z.string().optional() }),
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
}, async ({ command, cwd }) => {
  try {
    for (const segment of command) commandName(segment);
    return await call([...command, "--help"], cwd, 30, "human");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_cli_run", {
  title: "Run a Unity CLI Command",
  description: "Forward-compatible, non-shell escape hatch for finite Unity CLI commands not covered by another tool. Adds JSON, no-banner, and non-interactive flags. Blocks server/watch modes and secret-bearing flags.",
  inputSchema: z.object({
    args: z.array(z.string()).min(1).max(128),
    cwd: z.string().optional(),
    timeoutSeconds: z.number().int().min(1).max(3600).default(120),
    format: z.enum(["json", "ndjson", "human"]).default("json"),
    allowDestructive: z.boolean().default(false).describe("Set only after user approval for the exact destructive command.")
  }),
  annotations: { destructiveHint: true, openWorldHint: true }
}, async ({ args, cwd, timeoutSeconds, format, allowDestructive }) => {
  try {
    validateGenericCommand(args, allowDestructive);
    return await call(args, cwd, timeoutSeconds, format);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_editor_install", {
  title: "Install a Unity Editor",
  description: "Preview or install a Unity Editor and optional modules. State-changing installs require confirmed=true; prefer dryRun first.",
  inputSchema: z.object({
    version: z.string().default("lts"),
    modules: z.array(z.string()).max(32).default([]),
    architecture: architecture.optional(),
    changeset: z.string().optional(),
    childModules: z.boolean().default(false),
    acceptEula: z.boolean().default(false),
    force: z.boolean().default(false),
    resume: z.boolean().default(false),
    dryRun: z.boolean().default(true),
    confirmed: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(14_400).default(7200)
  }),
  annotations: { destructiveHint: true, openWorldHint: true }
}, async (input) => {
  try {
    if (!input.dryRun) requireConfirmation(input.confirmed, `Installing Unity Editor ${input.version}`);
    const args = ["install", input.version];
    if (input.modules.length) args.push("--module", ...input.modules);
    if (input.architecture) args.push("--architecture", input.architecture);
    if (input.changeset) args.push("--changeset", input.changeset);
    if (input.childModules) args.push("--childModules");
    if (input.acceptEula) args.push("--accept-eula");
    if (input.force) args.push("--force");
    if (input.resume) args.push("--resume");
    if (input.dryRun) args.push("--dry-run");
    args.push("--yes");
    return await call(args, undefined, input.timeoutSeconds, input.dryRun ? "json" : "ndjson");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_modules_install", {
  title: "Install Unity Modules",
  description: "List, preview, or install platform modules for an existing Editor. Installs require confirmed=true and explicit EULA acceptance when applicable.",
  inputSchema: z.object({
    editorVersion: z.string(),
    modules: z.array(z.string()).max(32).default([]),
    listOnly: z.boolean().default(false),
    all: z.boolean().default(false),
    childModules: z.boolean().default(false),
    acceptEula: z.boolean().default(false),
    dryRun: z.boolean().default(true),
    confirmed: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(14_400).default(7200)
  }),
  annotations: { destructiveHint: true, openWorldHint: true }
}, async (input) => {
  try {
    if (!input.listOnly && !input.dryRun) requireConfirmation(input.confirmed, `Installing modules for ${input.editorVersion}`);
    const args = ["install-modules", "--editor-version", input.editorVersion];
    if (input.listOnly) args.push("--list");
    else if (input.all) args.push("--all");
    else if (input.modules.length) args.push("--module", ...input.modules);
    else throw new Error("Provide modules, set all=true, or set listOnly=true.");
    if (input.childModules) args.push("--childModules");
    if (input.acceptEula) args.push("--accept-eula");
    if (input.dryRun && !input.listOnly) args.push("--dry-run");
    args.push("--yes");
    return await call(args, undefined, input.timeoutSeconds, input.listOnly || input.dryRun ? "json" : "ndjson");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_project_info", {
  title: "Inspect Unity Projects",
  description: "List Hub-registered Unity projects or inspect one project, including its required Editor and module information.",
  inputSchema: z.object({ project: z.string().optional(), pattern: z.string().optional(), cwd: z.string().optional() }),
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
}, async ({ project, pattern, cwd }) => {
  try {
    const args = project ? ["projects", "info", project] : ["projects", "list", ...(pattern ? [pattern] : [])];
    return await call(args, cwd, 60);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_project_create", {
  title: "Create a Unity Project",
  description: "Create a new non-interactive Unity project from a template. Requires confirmed=true because it creates files and may install an Editor.",
  inputSchema: z.object({
    name: z.string().min(1),
    destination: z.string().optional(),
    template: z.string(),
    editorVersion: z.string(),
    architecture: architecture.optional(),
    openAfterCreate: z.boolean().default(false),
    confirmed: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(14_400).default(3600)
  }),
  annotations: { destructiveHint: true, openWorldHint: true }
}, async (input) => {
  try {
    requireConfirmation(input.confirmed, `Creating Unity project '${input.name}'`);
    const args = ["projects", "new", input.name, "--template", input.template, "--editor-version", input.editorVersion];
    if (input.destination) args.push("--path", input.destination);
    if (input.architecture) args.push("--architecture", input.architecture);
    if (input.openAfterCreate) args.push("--open");
    return await call(args, input.destination, input.timeoutSeconds, "ndjson");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_pipeline", {
  title: "Manage Unity Pipeline",
  description: "List Editor Pipeline state/versions or install/upgrade com.unity.pipeline for a project. Install and upgrade require confirmed=true.",
  inputSchema: z.object({
    action: z.enum(["list", "list-versions", "install", "upgrade"]),
    projectPath: z.string().optional(),
    packageVersion: z.string().optional(),
    force: z.boolean().default(false),
    confirmed: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(1800).default(300)
  }),
  annotations: { destructiveHint: true, openWorldHint: true }
}, async (input) => {
  try {
    if (input.action === "install" || input.action === "upgrade") requireConfirmation(input.confirmed, `Pipeline ${input.action}`);
    const args = ["pipeline", input.action];
    if (input.projectPath && (input.action === "install" || input.action === "upgrade")) args.push("--project-path", input.projectPath);
    if (input.packageVersion && input.action === "install") args.push("--package-version", input.packageVersion);
    if (input.force && input.action === "install") args.push("--force");
    return await call(args, input.projectPath, input.timeoutSeconds);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_live_status", {
  title: "Inspect Connected Unity Editors",
  description: "Show live Editor connections and Pipeline-registered commands before targeting a live operation.",
  inputSchema: target.extend({ includeCommands: z.boolean().default(true), timeoutSeconds: z.number().int().min(1).max(120).default(30) }),
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false }
}, async (input) => {
  try {
    const args = input.includeCommands ? ["list", ...targetArgs(input)] : ["status", ...(input.projectPath ? ["--project", input.projectPath] : [])];
    return await call(args, input.projectPath, input.timeoutSeconds);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_live_command", {
  title: "Call a Unity Pipeline Command",
  description: "Execute a named [CliCommand] exposed by a connected Editor or development Player. Discover commands with unity_live_status first.",
  inputSchema: target.extend({
    command: z.string(),
    args: z.array(z.string()).max(128).default([]),
    timeoutSeconds: z.number().int().min(1).max(3600).default(30)
  }),
  annotations: { destructiveHint: true, openWorldHint: false }
}, async (input) => {
  try {
    commandName(input.command);
    if (input.args.length) validateTokens(input.args);
    return await call(["command", ...targetArgs(input), "--timeout", String(input.timeoutSeconds), input.command, ...input.args], input.projectPath, input.timeoutSeconds + 5);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_eval", {
  title: "Evaluate C# in Unity",
  description: "Evaluate C# on the Unity main thread through Pipeline eval/eval_file. This has the full authority of the Editor/Player process; require acknowledgeRisk=true and prefer small inspect-act-verify calls.",
  inputSchema: target.extend({
    code: z.string().optional(),
    filePath: z.string().optional(),
    jsonResult: z.boolean().default(true),
    acknowledgeRisk: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(3600).default(30)
  }).refine((value) => Boolean(value.code) !== Boolean(value.filePath), "Provide exactly one of code or filePath."),
  annotations: { destructiveHint: true, openWorldHint: false }
}, async (input) => {
  try {
    requireConfirmation(input.acknowledgeRisk, "Live C# evaluation");
    const command = input.filePath ? "eval_file" : "eval";
    const payload = input.filePath || input.code!;
    const args = ["command", ...targetArgs(input), "--timeout", String(input.timeoutSeconds), command, payload];
    if (input.jsonResult) args.push("--json");
    return await call(args, input.projectPath, input.timeoutSeconds + 5);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_build", {
  title: "Build a Unity Project",
  description: "Run Unity CLI build with a project-owned static execute method. Android secret-bearing signing flags are intentionally excluded; configure credentials outside MCP.",
  inputSchema: z.object({
    project: z.string().optional(),
    target: z.string(),
    executeMethod: z.string(),
    outputPath: z.string().optional(),
    logFile: z.string().optional(),
    editorVersion: z.string().optional(),
    editorPath: z.string().optional(),
    architecture: architecture.optional(),
    allowInstall: z.boolean().default(false),
    noTail: z.boolean().default(false),
    versioningStrategy: z.enum(["semantic", "tag", "custom", "none"]).default("none"),
    buildVersion: z.string().optional(),
    allowDirtyBuild: z.boolean().default(false),
    androidExportType: z.enum(["apk", "aab", "android-studio-project"]).optional(),
    timeoutSeconds: z.number().int().min(1).max(28_800).default(7200)
  }),
  annotations: { destructiveHint: false, openWorldHint: false }
}, async (input) => {
  try {
    const args = ["build", ...(input.project ? [input.project] : []), "--target", input.target, "--execute-method", input.executeMethod];
    if (input.outputPath) args.push("--output-path", input.outputPath);
    if (input.logFile) args.push("--log-file", input.logFile);
    if (input.editorVersion) args.push("--editor-version", input.editorVersion);
    if (input.editorPath) args.push("--editor-path", input.editorPath);
    if (input.architecture) args.push("--architecture", input.architecture);
    if (input.allowInstall) args.push("--allow-install");
    if (input.noTail) args.push("--no-tail");
    args.push("--versioning-strategy", input.versioningStrategy);
    if (input.buildVersion) args.push("--build-version", input.buildVersion);
    if (input.allowDirtyBuild) args.push("--allow-dirty-build");
    if (input.androidExportType) args.push("--android-export-type", input.androidExportType);
    return await call(args, undefined, input.timeoutSeconds, "ndjson");
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_test", {
  title: "Run Unity Tests",
  description: "Run EditMode or PlayMode tests through the Unity CLI and return the structured result. Exit code 6 means tests ran but at least one failed.",
  inputSchema: z.object({
    project: z.string().optional(),
    mode: z.enum(["EditMode", "PlayMode"]).optional(),
    filter: z.string().optional(),
    output: z.string().default("test-results.xml"),
    editorVersion: z.string().optional(),
    editorPath: z.string().optional(),
    architecture: architecture.optional(),
    allowInstall: z.boolean().default(false),
    editorArgs: z.array(z.string()).max(64).default([]),
    timeoutSeconds: z.number().int().min(1).max(14_400).default(1800)
  }),
  annotations: { destructiveHint: false, openWorldHint: false }
}, async (input) => {
  try {
    const args = ["test", ...(input.project ? [input.project] : [])];
    if (input.mode) args.push("--mode", input.mode);
    if (input.filter) args.push("--filter", input.filter);
    args.push("--output", input.output);
    if (input.editorVersion) args.push("--editor-version", input.editorVersion);
    if (input.editorPath) args.push("--editor-path", input.editorPath);
    if (input.architecture) args.push("--architecture", input.architecture);
    if (input.allowInstall) args.push("--allow-install");
    args.push("--timeout", String(input.timeoutSeconds));
    if (input.editorArgs.length) { validateTokens(input.editorArgs); args.push("--", ...input.editorArgs); }
    return await call(args, undefined, input.timeoutSeconds + 30);
  } catch (error) { return errorResult(error); }
});

server.registerTool("unity_run", {
  title: "Run Unity in Batch Mode",
  description: "Run a Unity project in batch mode with explicit Editor arguments. Because executeMethod and other arguments can mutate a project, require acknowledgeRisk=true.",
  inputSchema: z.object({
    project: z.string().optional(),
    editorVersion: z.string().optional(),
    editorPath: z.string().optional(),
    architecture: architecture.optional(),
    allowInstall: z.boolean().default(false),
    editorArgs: z.array(z.string()).max(128).default([]),
    acknowledgeRisk: z.boolean().default(false),
    timeoutSeconds: z.number().int().min(1).max(14_400).default(1800)
  }),
  annotations: { destructiveHint: true, openWorldHint: false }
}, async (input) => {
  try {
    requireConfirmation(input.acknowledgeRisk, "Batch-mode Unity execution");
    const args = ["run", ...(input.project ? [input.project] : [])];
    if (input.editorVersion) args.push("--editor-version", input.editorVersion);
    if (input.editorPath) args.push("--editor-path", input.editorPath);
    if (input.architecture) args.push("--architecture", input.architecture);
    if (input.allowInstall) args.push("--allow-install");
    args.push("--timeout", String(input.timeoutSeconds));
    if (input.editorArgs.length) { validateTokens(input.editorArgs); args.push("--", ...input.editorArgs); }
    return await call(args, undefined, input.timeoutSeconds + 30);
  } catch (error) { return errorResult(error); }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`unity-cli-agent MCP ${VERSION} running on stdio`);
}

main().catch((error) => {
  console.error("Fatal Unity CLI MCP error:", error);
  process.exit(1);
});
