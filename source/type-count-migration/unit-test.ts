import { sql } from "kysely";
import { expect, test } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import { migrate } from "@sharadox/database-web-library/migration";
import { typeCountMigration } from "@sharadox/database-web-library/type-count-migration";

test("creates type_count_check in the schema, pinned to it", async () => {
  const memory = await createMemoryDatabase();
  await sql`create schema shop`.execute(memory.database);
  await migrate(memory.database, [{ name: "0001-shop", sql: typeCountMigration("shop") }]);
  const { rows } = await sql<{ name: string; configuration: string[]; result: string }>`
    select proname as name, proconfig as configuration, prorettype::regtype::text as result from pg_proc
    where pronamespace = 'shop'::regnamespace`.execute(memory.database);
  expect(rows).toEqual([{ name: "type_count_check", configuration: ["search_path=shop"], result: "trigger" }]);
  await memory.close();
});

test("produces the account system's function, word for word, for its schema", () => {
  expect(typeCountMigration("account")).toContain(
    "create or replace function account.type_count_check() returns trigger\n      language plpgsql set search_path = account as $$\n      declare\n        rule text := tg_argv[0];",
  );
});

test("refuses a schema that isn't a plain identifier", () => {
  expect(() => typeCountMigration("Shop")).toThrow('"Shop" is not a plain schema name');
});
