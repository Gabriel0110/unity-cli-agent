---
name: build-with-unity-cli
description: Build, modify, inspect, test, debug, and package Unity projects with the Unity CLI, Unity Pipeline, connected Editor or development Player commands, and live C# eval. Use for Unity project setup, Editor/module installation, scene and asset automation, runtime diagnosis, EditMode/PlayMode testing, batch builds, custom CliCommand authoring, or any agent-driven Unity game development workflow.
---

# Build with Unity CLI

Use the typed `unity_*` MCP tools for system and workflow operations. Use tools exposed by `unity-live-editor` when a connected Editor publishes project-specific `[CliCommand]` methods. Keep source control and ordinary filesystem edits outside live eval; reserve eval for fast observation, small Editor actions, and verification.

## Start every task

1. Inspect `ProjectSettings/ProjectVersion.txt`, `Packages/manifest.json`, repository status, and existing build/test scripts.
2. Call `unity_cli_status`. If behavior or flags differ from this skill, call `unity_cli_help`; the installed experimental CLI is authoritative.
3. Call `unity_project_info` for the target project. Do not upgrade its Editor version implicitly.
4. Call `unity_live_status` before live work. Always pass `projectPath` when multiple Editors may be open.
5. If Pipeline is missing, explain that `com.unity.pipeline` is experimental, obtain approval, then call `unity_pipeline` with `action: install`. Wait for the Editor recompile before retrying status.

Read [CLI reference](references/cli-reference.md) when choosing a system command. Read [Live Editor workflows](references/live-editor.md) before eval, runtime Player work, or authoring custom commands. Read [Safety](references/safety.md) before destructive, credentialed, or production-adjacent operations.

## Choose the execution surface

- Use typed `unity_*` tools for installs, project discovery/creation, Pipeline setup, tests, builds, and batch execution.
- Use native `unity-live-editor` tools when the connected project exposes a purpose-built command. These have the clearest intent and argument schema.
- Use `unity_live_command` when a project command exists but was not mirrored as a native MCP tool.
- Use `unity_eval` only when no registered command fits or when a one-off observation is faster than adding code.
- Use `unity_cli_run` only for a finite CLI feature not yet covered by a typed tool. Read its help first.

## Implement with a tight feedback loop

1. Observe the current state with a read-only command or eval.
2. Make the smallest coherent source/asset change. Prefer serialized assets, Editor scripts, and project code that remain reviewable in version control.
3. Wait for import/compilation to settle. Re-check `unity_live_status` and console/compiler state.
4. Run focused EditMode tests, then relevant PlayMode tests with `unity_test`.
5. Exercise the behavior in Play Mode or a development Player through a registered command or minimal eval.
6. Re-observe the exact invariant that motivated the change.
7. Run the target build with `unity_build` when the task affects packaging, platform APIs, stripping, scenes, or build settings.

Do not claim visual or gameplay success from compilation alone. Verify live state, a test assertion, a captured artifact, or a deterministic project command.

## Build projects

`unity build` requires a project-owned static C# execute method; it does not infer a build automatically. Reuse an existing build method when present. Otherwise copy [AgentCliBuild.cs](assets/Editor/AgentCliBuild.cs) into an `Assets/Editor` folder, review its target/output behavior, let Unity compile it, and call `unity_build` with `executeMethod: AgentCliBuild.PerformBuild`.

Never pass Android keystores, passwords, service-account secrets, serials, or personal access tokens through MCP arguments. Configure credentials in the host/CI environment and keep secret values out of model context.

## Handle failures

- Exit `6` from `unity test` means the runner completed and tests failed; parse the NUnit report and fix the failing test or implementation.
- Exit `130` means cancellation. Do not treat it as a Unity defect.
- If JSON parsing fails, inspect `stderr`, call `unity_cli_help`, and retry with human output only for diagnosis.
- If no Editor is connected, verify Unity 6.0+, Pipeline installation, completion of recompilation, and exact project targeting.
- If a command schema changed, follow installed help and use `unity_cli_run` while keeping secret/destructive safeguards.
- Preserve existing project changes. Do not delete `Library`, change Editor versions, install all modules, or perform clean builds unless the task requires it and the user approves the cost.
