import assert from "node:assert/strict";
import test from "node:test";
import { parseStructuredOutput, runUnity, unityExecutable } from "../src/runner.js";

test("parses the standardized Unity JSON envelope", () => {
  const value = parseStructuredOutput('{"success":true,"command":"editors","data":[],"errors":[],"warnings":[]}');
  assert.deepEqual(value, { success: true, command: "editors", data: [], errors: [], warnings: [] });
});

test("parses NDJSON progress", () => {
  assert.deepEqual(parseStructuredOutput('{"phase":"download"}\n{"phase":"install"}'), [
    { phase: "download" },
    { phase: "install" }
  ]);
});

test("leaves human output unparsed", () => {
  assert.equal(parseStructuredOutput("Unity CLI v1"), undefined);
});

test("uses UNITY_CLI_PATH override", () => {
  assert.equal(unityExecutable({ UNITY_CLI_PATH: "/opt/unity/bin/unity" }), "/opt/unity/bin/unity");
  assert.equal(unityExecutable({}), "unity");
});

test("reports a missing Unity CLI with an actionable error", async () => {
  const previous = process.env.UNITY_CLI_PATH;
  process.env.UNITY_CLI_PATH = "/definitely/missing/unity-cli";
  try {
    const result = await runUnity(["--version"], { format: "human", timeoutMs: 1_000 });
    assert.equal(result.ok, false);
    assert.match(result.stderr, /set UNITY_CLI_PATH/);
  } finally {
    if (previous === undefined) delete process.env.UNITY_CLI_PATH;
    else process.env.UNITY_CLI_PATH = previous;
  }
});
