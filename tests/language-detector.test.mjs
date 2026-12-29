import assert from "node:assert/strict";
import { test } from "node:test";
import { detectLanguage } from "../src/lib/language-detector.ts";

test("detects common languages", () => {
  assert.equal(detectLanguage("package main\nfunc main() {}\n"), "go");
  assert.equal(detectLanguage("def a(b):\n  return None\n"), "python");
  assert.equal(detectLanguage("anything", "app.rs"), "rust");
});

test("detects JSON longer than the sample", () => {
  assert.equal(detectLanguage(JSON.stringify(Array(5000).fill(1))), "json");
});

test("stays fast on long repetitive text", () => {
  for (const part of ["[", "<A ", "def a(", "if [ ", ".a{b"]) {
    const startedAt = performance.now();
    detectLanguage(`x ${part.repeat(200_000)}`);
    assert.ok(performance.now() - startedAt < 1000, part);
  }
});
