# Live Editor and Player workflows

## Prerequisites and connection

1. Use Unity Editor 6.0 or newer.
2. Sign in with `unity auth login` or configure a service account in the host environment.
3. Open the project, run `unity pipeline install --project-path <project>`, and wait for package import and recompilation.
4. Verify with `unity pipeline list`, then `unity status` and `unity list --project-path <project>`.
5. With multiple Editors, always target `--project-path`. For a development Player, target `--runtime <process-name>` or `--runtime-path <descriptor-location>`.

Pipeline uses a local API. Development Player exposure is localhost-only and off by default; use it for development/QA builds, never production.

## Registered commands

Prefer registered commands for repeatable operations. A static method becomes discoverable when annotated:

```csharp
using Unity.Pipeline.Commands;
using UnityEngine;

public static class AgentCommands
{
    [CliCommand("agent.greet", "Log a greeting and return its length")]
    public static int Greet(
        [CliArg("name", "Who to greet", Required = true)] string name)
    {
        Debug.Log($"Hello, {name}!");
        return name.Length;
    }
}
```

Pipeline discovers commands without a registration file. Run `unity list` or the native Unity MCP server to refresh available schemas after compilation.

Design project commands to be small, deterministic, serializable, and explicit about mutations. Separate inspect and mutate commands where practical. Return compact structured results rather than dumping logs.

## Eval

The CLI exposes eval as Pipeline commands:

```text
unity command eval "return Application.version;"
unity command eval "return UnityEditor.EditorApplication.isPlaying;"
unity command eval "var p = Application.dataPath; return p.Length;" --json
unity command eval_file path/to/script.cs
```

Eval compiles with Roslyn and runs on Unity's main thread, reaching available Editor/runtime and project APIs without a project recompile or domain reload. It is token-gated by Pipeline but still has the authority of the Unity process.

Use short, bounded code. Avoid loops, blocking I/O, package operations, process launches, broad asset rewrites, and reflection over secrets. For mutations, record the exact target, use Undo APIs when applicable, mark dirty/save intentionally, and immediately re-query the invariant.

## Native Unity MCP

`unity mcp` starts Unity's stdio MCP server. It discovers connected Pipeline commands and publishes them as MCP tools. Without a connected compatible Editor its tool list can be empty. `unity mcp configure <client>` supports Codex and other clients; `--project-path` pins a project, and `--dry-run` previews configuration changes.

This plugin starts that native server as `unity-live-editor` and also provides stable typed tools through `unity-cli-system`. Set `UNITY_PROJECT_PATH` when a default project target is necessary.
