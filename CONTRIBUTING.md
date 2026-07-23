# Contributing

Thanks for helping make Unity CLI Agent more useful and reliable.

## Before opening a pull request

1. Search existing issues and pull requests for related work.
2. Keep changes focused. Unity CLI and Pipeline are experimental, so include the exact CLI and Editor versions when reporting compatibility changes.
3. Do not commit credentials, Unity license material, Android signing data, access tokens, generated Unity `Library` folders, or proprietary project assets.
4. Add or update tests for server, parser, or safety behavior.
5. Update the agent skill or references when a workflow or CLI contract changes.

## Local setup

```bash
git clone https://github.com/Gabriel0110/unity-cli-agent.git
cd unity-cli-agent/plugins/unity-cli-agent
npm ci
npm run check
```

Useful individual commands:

```bash
npm run typecheck
npm test
npm run build
npm pack --dry-run
```

## Pull requests

Describe:

- what changed and why;
- which Unity CLI, Pipeline package, Editor, and operating-system versions were tested;
- the exact validation commands and results;
- any new state-changing or security-sensitive behavior.

Avoid broad formatting changes mixed with functional work. Preserve backwards compatibility where practical and prefer installed `unity <command> --help` evidence over assumptions.

## Testing against a real Editor

Use a disposable Unity 6 project without proprietary assets. Install Pipeline, wait for compilation, and verify both a read-only command and the behavior under change. Never expose Pipeline or eval in a production Player.
