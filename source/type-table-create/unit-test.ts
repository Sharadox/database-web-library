import { expect, test } from "vitest";
import { createTypeTable } from "@sharadox/database-web-library/type-table-create";

test("a table of one type: its UUIDv7 id, the thing it types (unique, gone with it), and the audit columns", () => {
  expect(createTypeTable("access_human", "access")).toBe(`
      create table access_human (
        id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7),
        access_id uuid not null unique references access (id) on delete cascade
      );
      select audit_columns('access_human');`);
});

test("the column can be named; a thing in another schema needs it named", () => {
  expect(createTypeTable("inactivity_warning_one_month", "account", { column: "warned_account_id" })).toContain(
    "warned_account_id uuid not null unique references account (id) on delete cascade",
  );
  expect(createTypeTable("party_client", "account.account", { column: "account_id" })).toContain(
    "account_id uuid not null unique references account.account (id) on delete cascade",
  );
  expect(() => createTypeTable("party_client", "account.account")).toThrow(
    "a thing in another schema needs its column named",
  );
});

test("refuses names that aren't plain identifiers", () => {
  expect(() => createTypeTable("access-human", "access")).toThrow("not a plain table name");
  expect(() => createTypeTable("access_human", "access (id)")).toThrow("not a plain table name");
  expect(() => createTypeTable("access_human", "access", { column: "1d" })).toThrow("not a plain column name");
});
