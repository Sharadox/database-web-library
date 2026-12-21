import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";
import { migrate } from "@sharadox/database-web-library/migration";
import { afterCreatedMigration } from "@sharadox/database-web-library/after-created-migration";
import { createAfterCreatedCheck } from "@sharadox/database-web-library/after-created-check-create";

const QUOTATION = "019b0000-0000-7000-8000-000000000001";
const MEMBER = "019b0000-0000-7000-8000-000000000002";

let memory: MemoryDatabase<unknown>;
beforeEach(async () => {
  memory = await createMemoryDatabase();
  await sql`create schema people; create schema shop; set search_path = shop, public`.execute(memory.database);
  await migrate(memory.database, [
    {
      name: "0001-shop",
      sql: `
      create table people.member (id uuid primary key, created_at timestamptz not null default now());
      ${afterCreatedMigration("shop")}
      create table quotation (id uuid primary key, created_at timestamptz not null default now());
      create table quotation_expiry (
        id uuid primary key default uuidv7(),
        quotation_id uuid not null unique references quotation (id) on delete cascade,
        expires_at timestamptz not null
      );
      create table member_leave (
        id uuid primary key default uuidv7(),
        member_id uuid not null references people.member (id) on delete cascade,
        ends_at timestamptz not null
      );
      ${createAfterCreatedCheck({ table: "quotation_expiry", column: "quotation_id", parentTable: "quotation", timeColumn: "expires_at" })}
      ${createAfterCreatedCheck({ table: "member_leave", column: "member_id", parentTable: "people.member", timeColumn: "ends_at", message: "a member's leave ends after they join", name: "leave_ends_later" })}
`,
    },
  ]);
  await sql`insert into quotation (id, created_at) values (${QUOTATION}, '2027-01-10T00:00:00Z')`.execute(
    memory.database,
  );
  await sql`insert into people.member (id, created_at) values (${MEMBER}, '2027-01-10T00:00:00Z')`.execute(
    memory.database,
  );
});
afterEach(() => memory.close());

const failure = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    const { code, message } = error as { code: string; message: string };
    return `${code}: ${message}`;
  }
  return "none";
};

const expiry = (time: string) =>
  sql`insert into quotation_expiry (quotation_id, expires_at) values (${QUOTATION}, ${time})`.execute(memory.database);

test("a time must come after the creation of the row it hangs on, on insert and on update", async () => {
  expect(await failure(() => expiry("2027-01-10T00:00:00Z"))).toBe(
    "23514: expires_at comes after the quotation is created",
  );
  expect(await failure(() => expiry("2027-01-10T00:00:00.000001Z"))).toBe("none");
  expect(
    await failure(() => sql`update quotation_expiry set expires_at = '2027-01-09T00:00:00Z'`.execute(memory.database)),
  ).toBe("23514: expires_at comes after the quotation is created");
});

test("the row it hangs on may be in another schema; the message and the trigger's name can be given", async () => {
  expect(
    await failure(() =>
      sql`insert into member_leave (member_id, ends_at) values (${MEMBER}, '2027-01-01T00:00:00Z')`.execute(
        memory.database,
      ),
    ),
  ).toBe("23514: a member's leave ends after they join");
  const { rows } = await sql<{ name: string }>`
    select tgname as name from pg_trigger where not tgisinternal order by 1`.execute(memory.database);
  expect(rows.map(({ name }) => name)).toEqual(["leave_ends_later", "quotation_expiry_after_created"]);
});

test("refuses names that aren't plain identifiers", () => {
  const check = {
    table: "quotation_expiry",
    column: "quotation_id",
    parentTable: "quotation",
    timeColumn: "expires_at",
  };
  expect(() => createAfterCreatedCheck({ ...check, table: "a.b" })).toThrow("not a plain table name");
  expect(() => createAfterCreatedCheck({ ...check, column: "a b" })).toThrow("not a plain column name");
  expect(() => createAfterCreatedCheck({ ...check, parentTable: "a;" })).toThrow("not a plain table name");
  expect(() => createAfterCreatedCheck({ ...check, timeColumn: "" })).toThrow("not a plain column name");
  expect(() => createAfterCreatedCheck({ ...check, name: "X" })).toThrow("not a plain trigger name");
});
