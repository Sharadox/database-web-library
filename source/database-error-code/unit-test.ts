import { expect, test } from "vitest";
import { databaseErrorCode } from "@sharadox/database-web-library/database-error-code";

test("reads a database error's SQLSTATE code", () => {
  expect(databaseErrorCode(Object.assign(new Error("duplicate"), { code: "23505" }))).toBe("23505");
  expect(databaseErrorCode({ code: "23P01" })).toBe("23P01");
});

test("reads nothing from anything else thrown", () => {
  expect(databaseErrorCode(Object.assign(new Error("system"), { code: 5 }))).toBeUndefined();
  expect(databaseErrorCode({ code: 23505 })).toBeUndefined();
  expect(databaseErrorCode(new Error("plain"))).toBeUndefined();
  expect(databaseErrorCode(null)).toBeUndefined();
  expect(databaseErrorCode(undefined)).toBeUndefined();
  expect(databaseErrorCode("text")).toBeUndefined();
});
