import assert from "node:assert/strict";
import test from "node:test";
import { commandName, requireConfirmation, validateGenericCommand } from "../src/safety.js";

test("allows finite read commands", () => {
  assert.doesNotThrow(() => validateGenericCommand(["projects", "list"]));
});

test("blocks persistent processes", () => {
  assert.throws(() => validateGenericCommand(["mcp"]), /persistent/);
  assert.throws(() => validateGenericCommand(["logs", "--follow"]), /unbounded/);
});

test("blocks secret-bearing flags", () => {
  assert.throws(() => validateGenericCommand(["auth", "login", "--client-secret", "secret"]), /Sensitive flag/);
  assert.throws(() => validateGenericCommand(["projects", "clone", "--git-token-stdin"]), /Sensitive flag/);
});

test("requires explicit destructive permission", () => {
  assert.throws(() => validateGenericCommand(["uninstall", "6000.0.1f1"]), /destructive/);
  assert.doesNotThrow(() => validateGenericCommand(["uninstall", "6000.0.1f1"], true));
  assert.throws(() => validateGenericCommand(["command", "eval", "return 1;"]), /destructive/);
});

test("validates Pipeline command names and confirmations", () => {
  assert.equal(commandName("tools.capture-frame"), "tools.capture-frame");
  assert.throws(() => commandName("--help"));
  assert.throws(() => requireConfirmation(false, "Eval"), /changes local state/);
});
