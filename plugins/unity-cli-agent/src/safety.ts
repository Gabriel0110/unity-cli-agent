const SENSITIVE_FLAGS = new Set([
  "--client-secret",
  "--secret-from-stdin",
  "--serial",
  "--password",
  "--git-token",
  "--git-token-stdin",
  "--proxy",
  "--android-keystore-base64",
  "--android-keystore-password",
  "--android-key-alias-password"
]);

const BLOCKED_LONG_RUNNING = new Set(["shell", "mcp"]);

const DESTRUCTIVE_PAIRS = new Set([
  "analytics opt-in",
  "analytics opt-out",
  "auth login",
  "auth logout",
  "cache clean",
  "command eval",
  "command eval_file",
  "editors add",
  "editors default",
  "hub install",
  "install",
  "install-modules",
  "license activate",
  "license return",
  "open",
  "pipeline install",
  "pipeline upgrade",
  "projects add",
  "projects clone",
  "projects create",
  "projects import",
  "projects link",
  "projects new",
  "projects open",
  "projects remove",
  "projects require",
  "projects unlink",
  "projects upgrade",
  "run",
  "self-uninstall",
  "templates create",
  "templates delete",
  "templates edit",
  "templates location",
  "uninstall"
]);

export function validateTokens(tokens: readonly string[]): void {
  if (tokens.length === 0) throw new Error("At least one Unity CLI argument is required.");
  if (tokens.length > 128) throw new Error("Too many Unity CLI arguments (maximum 128).");
  for (const token of tokens) {
    if (!token || token.includes("\0") || token.length > 16_384) {
      throw new Error("Unity CLI arguments must be non-empty, NUL-free strings no longer than 16 KiB.");
    }
  }
}

export function validateGenericCommand(tokens: readonly string[], allowDestructive = false): void {
  validateTokens(tokens);
  const command = tokens[0]!.toLowerCase();
  if (BLOCKED_LONG_RUNNING.has(command)) {
    throw new Error(`'unity ${command}' is a persistent interactive/server process and is not allowed through unity_cli_run.`);
  }
  if (tokens.includes("--watch") || tokens.includes("--follow") || tokens.includes("-f") && command === "logs") {
    throw new Error("Watch/follow modes are unbounded. Use a finite read command instead.");
  }
  for (const flag of SENSITIVE_FLAGS) {
    if (tokens.includes(flag) || tokens.some((token) => token.startsWith(`${flag}=`))) {
      throw new Error(`Sensitive flag '${flag}' is blocked because MCP arguments may be logged. Configure the credential outside the agent session.`);
    }
  }
  const pair = `${command} ${(tokens[1] || "").toLowerCase()}`.trim();
  if ((DESTRUCTIVE_PAIRS.has(command) || DESTRUCTIVE_PAIRS.has(pair)) && !allowDestructive) {
    throw new Error(`'unity ${pair}' is destructive. Re-run only after user approval with allowDestructive=true.`);
  }
}

export function requireConfirmation(confirmed: boolean | undefined, action: string): void {
  if (!confirmed) throw new Error(`${action} changes local state. Set confirmed=true only after the user has approved the exact action.`);
}

export function commandName(value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:/-]*$/.test(value) || value.startsWith("-")) {
    throw new Error("Editor command names may contain letters, numbers, dots, underscores, colons, slashes, and hyphens.");
  }
  return value;
}
