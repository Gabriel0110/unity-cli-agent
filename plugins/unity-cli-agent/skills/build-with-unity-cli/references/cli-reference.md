# Unity CLI agent reference

This reference reflects Unity CLI `1.0.0-beta.2`, inspected on 2026-07-22, plus Unity's official CLI and Pipeline documentation. The CLI is experimental. Run `unity --help` and `unity <command> --help` for the installed truth.

## Automation contract

- Use `--format json` for finite structured output and `--format ndjson` for long-running progress.
- Current JSON responses use an envelope with `success`, `command`, `data`, `errors`, and `warnings`.
- Errors and diagnostics go to `stderr`; result data goes to `stdout`.
- Common exits: `0` success, `1` general error, `6` tests completed with failures, `130` cancellation. New releases define additional command-specific exits.
- Add `--no-banner --non-interactive` in agent and CI calls. Avoid parsing human progress.
- Service accounts use `UNITY_SERVICE_ACCOUNT_ID` and `UNITY_SERVICE_ACCOUNT_SECRET` in the host environment. Do not send them as tool arguments.

## Current command families

| Area | Commands and purpose |
| --- | --- |
| CLI | `upgrade`, `changelog`, `self-uninstall`, `completion`, `analytics`, `config` |
| Diagnostics | `doctor`, `diagnose`, `env`, `logs`, `bug` |
| Auth/licensing | `auth`, `license`, `cloud` |
| Editors | `releases`, `editors`, `editor`, `install`, `uninstall`, `install-modules`, `modules`, `install-path`, `hub` |
| Projects | `projects list/add/remove/info/create/new/clone/link/unlink/open/pin/unpin/require/upgrade/export/import` |
| Templates | `templates list/info/create/edit/delete/location` |
| Automation | `run`, `build`, `test` |
| Live Editor | `pipeline`, `status`, `list`, `command`, `mcp` |

Use `unity_cli_run` for a family not represented by a typed MCP tool. It executes argv directly without a shell, but intentionally blocks persistent server/watch modes, sensitive flags, and unapproved destructive commands.

## Editors and modules

- Resolve versions with exact versions or aliases such as `latest`, `lts`, `default`, and major/minor streams.
- Preview installation with `unity install <version> --dry-run` before installing.
- Discover module IDs with `unity modules list <version>` or `unity install-modules -e <version> --list`.
- Child modules are explicit (`--childModules`); EULA acceptance is explicit (`--accept-eula`).
- `unity projects require [project]` checks the project's required Editor and can install after confirmation.
- Adding modules is supported for Hub/CLI-managed Editors and registered local Editors where module discovery succeeds.

## Projects and templates

- `projects new` is non-interactive: name, parent `--path`, `--editor-version`, and optional `--template`.
- `projects create` additionally supports cloud/VCS linking. Keep PATs out of arguments; use `--git-token-stdin` or host environment integration outside MCP.
- `projects upgrade --to <version>` changes project compatibility and can trigger serialization/import changes. Back up/commit and obtain approval first.
- Inspect templates with `templates list` and `templates info` rather than guessing IDs.

## Batch execution, tests, and builds

- `unity run [project] -- <Editor args>` starts the chosen Editor in batch mode.
- `unity test [project]` supports `--mode EditMode|PlayMode`, `--filter`, NUnit `--output`, Editor overrides, install permission, and timeout.
- `unity build [project]` requires both `--target` and `--execute-method`. The project method owns `BuildPipeline.BuildPlayer` and must honor the configured output convention.
- Build version strategies are `semantic`, `tag`, `custom`, or `none`. Dirty trees are rejected for versioned builds unless explicitly allowed.
- Android export types are `apk`, `aab`, and `android-studio-project`. Do not put keystore data/passwords in agent arguments.

## Primary sources

- https://docs.unity.com/en-us/unity-cli
- https://docs.unity.com/en-us/unity-cli/unity-cli-reference
- https://docs.unity.com/en-us/unity-cli/release-notes
- https://docs.unity.com/en-us/unity-production-pipeline/local-tools-cli/unity-pipeline-package
- https://unity.com/blog/meet-the-unity-cli
