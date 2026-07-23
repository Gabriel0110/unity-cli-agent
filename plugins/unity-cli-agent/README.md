# Unity CLI Agent

Unity CLI Agent is a Codex plugin and local stdio MCP server for agent-driven Unity development. It combines:

- a structured system MCP for Unity CLI diagnostics, Editor/module installation, project creation, Pipeline setup, live commands/eval, builds, tests, and batch runs;
- Unity CLI's native `unity mcp` server, which turns connected project `[CliCommand]` methods into discoverable MCP tools;
- an agent skill for safe inspect-act-verify Unity workflows.

The implementation was researched against Unity CLI `1.0.0-beta.2` and the official documentation on 2026-07-22. Unity CLI and `com.unity.pipeline` are experimental, so the server includes `unity_cli_help` and a guarded `unity_cli_run` escape hatch for forward compatibility.

## Requirements

- Node.js 20 or newer.
- Unity CLI on `PATH`, or `UNITY_CLI_PATH` set to its absolute binary path.
- Unity Editor 6.0+ and `com.unity.pipeline` for Live Editor/Player commands.

Install Unity CLI using Unity's current official instructions. At the time of research, macOS/Linux beta installation is:

```bash
curl -fsSL https://public-cdn.cloud.unity3d.com/hub/prod/cli/install.sh | UNITY_CLI_CHANNEL=beta bash
```

Then build this plugin once:

```bash
npm install
npm run check
```

The checked/bundled `dist/server.mjs` is self-contained. The plugin manifest loads both MCP servers from `.mcp.json`.

For another MCP host, configure the system server with:

```json
{
  "command": "node",
  "args": ["/absolute/path/to/unity-cli-agent/plugins/unity-cli-agent/dist/server.mjs"],
  "env": {
    "UNITY_PROJECT_PATH": "/absolute/path/to/MyUnityProject"
  }
}
```

Unity's native runtime MCP can be configured directly with `unity mcp configure <client> --dry-run`, then without `--dry-run` after reviewing the target. The plugin's `scripts/native-unity-mcp.mjs` provides the same server while honoring `UNITY_CLI_PATH` and `UNITY_PROJECT_PATH`.

## MCP tools

- `unity_cli_status`, `unity_cli_help`, `unity_cli_run`
- `unity_editor_install`, `unity_modules_install`
- `unity_project_info`, `unity_project_create`
- `unity_pipeline`, `unity_live_status`, `unity_live_command`, `unity_eval`
- `unity_build`, `unity_test`, `unity_run`

All child processes use argv arrays with `shell: false`. JSON/NDJSON is parsed into structured MCP content; stdout/stderr are bounded; timeouts terminate stuck processes. Secret-bearing flags, persistent modes, and unapproved destructive generic commands are blocked.

## Environment

| Variable | Purpose |
| --- | --- |
| `UNITY_CLI_PATH` | Absolute Unity CLI binary override |
| `UNITY_PROJECT_PATH` | Default project/cwd and native MCP target |
| `UNITY_MCP_MAX_OUTPUT_BYTES` | Capture limit per stdout/stderr stream; default 2 MiB |

Unity's own global settings such as `UNITY_FORMAT`, `UNITY_NON_INTERACTIVE`, service-account variables, architecture, and proxy configuration remain supported by the child CLI. Keep all secret values outside agent tool arguments.

## Development and validation

```bash
npm run typecheck
npm test
npm run build
python3 /path/to/plugin-creator/scripts/validate_plugin.py .
```

The tests exercise structured output parsing and the command safety boundary. An end-to-end protocol smoke test should initialize `dist/server.mjs`, list tools, and call `unity_cli_status` with a real or fixture Unity executable.

## Primary Unity sources

- [Unity CLI documentation](https://docs.unity.com/en-us/unity-cli)
- [Unity CLI reference](https://docs.unity.com/en-us/unity-cli/unity-cli-reference)
- [Unity CLI release notes](https://docs.unity.com/en-us/unity-cli/release-notes)
- [Unity Pipeline package](https://docs.unity.com/en-us/unity-production-pipeline/local-tools-cli/unity-pipeline-package)
- [Meet the Unity CLI](https://unity.com/blog/meet-the-unity-cli)
