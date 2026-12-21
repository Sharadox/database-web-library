import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";
import { migrate } from "@sharadox/database-web-library/migration";
import type { Migration } from "@sharadox/database-web-library/migration/type";
import { auditMigration } from "@sharadox/database-web-library/audit-migration";

let memory: MemoryDatabase<unknown>;
let applied: Migration[];
beforeEach(async () => {
  applied = [];
  memory = await createMemoryDatabase();
  await sql`
    create schema people;
    create table people.member (id uuid primary key default uuidv7());
    create schema shop;
    set search_path = shop, public;
  `.execute(memory.database);
});
afterEach(() => memory.close());

/** Applies SQL text built by the helpers, as a migration does. */
const run = (text: string) => {
  applied.push({ name: `000${applied.length + 1}-test`, sql: text });
  return migrate(memory.database, [...applied]);
};

const member = async () =>
  (await sql<{ id: string }>`insert into people.member default values returning id`.execute(memory.database)).rows[0]!
    .id;

const row = async () =>
  (
    await sql<{
      created_at: Date;
      created_by: string | null;
      last_updated_at: Date | null;
      last_updated_by: string | null;
    }>`select created_at, created_by, last_updated_at, last_updated_by from shop.product`.execute(memory.database)
  ).rows[0]!;

test("creates audit_row and audit_columns in the schema, pinned to it", async () => {
  await run(auditMigration({ schema: "shop", actorTable: "people.member" }));
  const { rows } = await sql<{ name: string; configuration: string[] }>`
    select proname as name, proconfig as configuration from pg_proc
    where pronamespace = 'shop'::regnamespace order by proname`.execute(memory.database);
  expect(rows).toEqual([
    { name: "audit_columns", configuration: ["search_path=shop"] },
    { name: "audit_row", configuration: ["search_path=shop"] },
  ]);
});

test("audit_columns gives a table the four audit columns and the trigger; the actor setting names who acts", async () => {
  await run(auditMigration({ schema: "shop", actorTable: "people.member" }));
  await run(`create table product (id uuid primary key default uuidv7(), name text not null);
    select audit_columns('product');`);
  const actor = await member();
  await memory.database.transaction().execute(async (transaction) => {
    await sql`select set_config('shop.actor', ${actor}, true)`.execute(transaction);
    await sql`insert into shop.product (name) values ('Chair')`.execute(transaction);
  });
  const made = await row();
  expect(made.created_by).toBe(actor);
  expect(made.created_at).toBeInstanceOf(Date);
  expect(made.last_updated_at).toBeNull();
  expect(made.last_updated_by).toBeNull();

  // An update by nobody (a system job): the creation stays, the last change is now and nobody.
  await sql`update shop.product set name = 'Sofa', created_at = now() - interval '1 day'`.execute(memory.database);
  const changed = await row();
  expect(changed.created_at).toEqual(made.created_at);
  expect(changed.created_by).toBe(actor);
  expect(changed.last_updated_at).toBeInstanceOf(Date);
  expect(changed.last_updated_by).toBeNull();

  // The actor going is no change of the row: its columns become null, nothing else moves.
  await sql`delete from people.member`.execute(memory.database);
  const after = await row();
  expect(after.created_by).toBeNull();
  expect(after.last_updated_at).toEqual(changed.last_updated_at);
});

test("an existing table keeps its own created_at, filled from its ids; another setting can name the actor", async () => {
  await run(auditMigration({ schema: "shop", actorTable: "people.member", actorSetting: "people.actor" }));
  await run(`create table product (id uuid primary key default uuidv7(), name text not null);
    insert into product (id, name) values ('019b0000-0000-7000-8000-000000000000', 'Old');
    select audit_columns('product');`);
  expect((await row()).created_at.toISOString()).toBe("2025-12-08T22:05:58.656Z");
  const actor = await member();
  await memory.database.transaction().execute(async (transaction) => {
    await sql`select set_config('people.actor', ${actor}, true)`.execute(transaction);
    await sql`update shop.product set name = 'New'`.execute(transaction);
  });
  expect((await row()).last_updated_by).toBe(actor);
});

test("produces the account system's audit functions, word for word, for its schema and actor table", () => {
  const text = auditMigration({ schema: "account", actorTable: "application_account" });
  expect(text).toContain(
    "create or replace function account.audit_row() returns trigger\n      language plpgsql set search_path = account as $$\n      declare actor uuid := nullif(current_setting('account.actor', true), '')::uuid;",
  );
  expect(text).toContain(
    "add column created_by uuid constraint %I references application_account (id) on delete set null,",
  );
});

test("refuses names that aren't plain identifiers", () => {
  expect(() => auditMigration({ schema: "shop; drop", actorTable: "member" })).toThrow("not a plain schema name");
  expect(() => auditMigration({ schema: "shop", actorTable: "member (id)" })).toThrow("not a plain table name");
  expect(() => auditMigration({ schema: "shop", actorTable: "member", actorSetting: "actor" })).toThrow(
    "not a plain setting name",
  );
});
