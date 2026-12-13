import assert from "node:assert/strict";
import test from "node:test";
import { validateNewPassword } from "../src/lib/password.ts";

test("registration and recovery accept six characters of any mix", () => {
  for (const value of ["abcdef", "012345", "abc!23", "🏏".repeat(6)]) {
    assert.equal(validateNewPassword(value, value), "");
  }
  for (const value of ["abcde", "🏏".repeat(5)]) {
    assert.match(validateNewPassword(value, value), /at least 6 characters/);
  }
});

test("new passwords still require confirmation and fit the UTF-8 byte limit", () => {
  const limit = "🏏".repeat(18);
  assert.equal(validateNewPassword(limit, limit), "");
  assert.match(validateNewPassword(limit + "a", limit + "a"), /72 UTF-8 bytes/);
  assert.match(validateNewPassword("abcdef", "abcdefg"), /do not match/);
  assert.ok(validateNewPassword("abc\0def", "abc\0def"));
});
