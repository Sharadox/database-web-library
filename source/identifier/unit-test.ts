import { expect, test } from "vitest";
import { IDENTIFIER, checkIdentifier } from "@sharadox/database-web-library/identifier";

test("a plain identifier is lowercase letters, digits and underscores, starting with a letter or underscore, at most 63", () => {
  expect(IDENTIFIER.test("account_language")).toBe(true);
  expect(IDENTIFIER.test("_private")).toBe(true);
  expect(IDENTIFIER.test("a".repeat(63))).toBe(true);
  expect(IDENTIFIER.test("a".repeat(64))).toBe(false);
  expect(IDENTIFIER.test("1table")).toBe(false);
  expect(IDENTIFIER.test("Table")).toBe(false);
  expect(IDENTIFIER.test("a-b")).toBe(false);
});

test("checkIdentifier returns a plain identifier and refuses anything else, naming what it is", () => {
  expect(checkIdentifier("platform", "schema")).toBe("platform");
  expect(() => checkIdentifier("platform; drop table x", "schema")).toThrow(
    '"platform; drop table x" is not a plain schema name',
  );
  expect(() => checkIdentifier("account.access", "table")).toThrow('"account.access" is not a plain table name');
});

test("a qualified identifier may name its schema too", () => {
  expect(checkIdentifier("account.application_account", "table", { qualified: true })).toBe(
    "account.application_account",
  );
  expect(checkIdentifier("access", "table", { qualified: true })).toBe("access");
  expect(() => checkIdentifier("a.b.c", "table", { qualified: true })).toThrow('"a.b.c" is not a plain table name');
  expect(() => checkIdentifier("a.", "table", { qualified: true })).toThrow();
});
