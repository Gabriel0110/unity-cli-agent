# Safety boundaries

## Approval boundaries

Obtain explicit user approval before:

- installing, upgrading, force-reinstalling, or uninstalling Editors/modules;
- changing the default Editor/install path, project Editor version, template store, cache, licenses, or auth state;
- creating/removing project registrations, cloning/linking repositories, or opening browser/GUI flows;
- running arbitrary C# eval or batch `executeMethod` code that can mutate files/assets;
- deleting templates, cleaning caches, returning licenses, or self-uninstalling the CLI.

Use dry-run/list/info commands first whenever available. The MCP schemas require confirmation for the most consequential operations but cannot replace user judgment.

## Credentials

Never send these through MCP arguments or C# eval:

- Unity service-account secrets, serials, offline license material;
- GitHub/GitLab PATs;
- Android keystore contents/passwords or signing aliases/passwords;
- proxy credentials or bearer tokens.

Put secrets in the MCP host or CI environment, OS keyring, stdin workflow, or a preconfigured secret manager. Do not print environment dumps when secrets may be present.

## Eval and project integrity

Eval is arbitrary in-process C# execution. Treat it like a powerful local shell even though transport is localhost and token-gated.

- Inspect before mutating.
- Target the exact project/runtime.
- Prefer existing registered commands.
- Use Undo for Editor object changes where supported.
- Avoid asset-wide searches followed by broad writes unless explicitly required.
- Save scenes/assets deliberately; unsaved Editor state can be lost.
- Never use eval against a production Player.
- Verify compilation, tests, and live behavior after mutation.

## Output and resource bounds

The system MCP caps captured stdout/stderr (default 2 MiB) and timeouts. Avoid watch/follow/shell/server modes through finite tools. Use focused filters for tests, logs, projects, releases, and commands so results remain useful to the model.
