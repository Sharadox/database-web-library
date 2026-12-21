import { sql } from "kysely";
import { expect, test } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import { migrate } from "@sharadox/database-web-library/migration";
import { afterCreatedMigration } from "@sharadox/database-web-library/after-created-migration";

test("creates after_created_check in the schema, pinned to it", async () => {
  const memory = await createMemoryDatabase();
  await sql`create schema shop`.execute(memory.database);
  await migrate(memory.database, [{ name: "0001-shop", sql: afterCreatedMigration("shop") }]);
  const { rows } = await sql<{ name: string; configuration: string[] }>`
    select proname as name, proconfig as configuration from pg_proc
    where pronamespace = 'shop'::regnamespace`.execute(memory.database);
  expect(rows).toEqual([{ name: "after_created_check", configuration: ["search_path=shop"] }]);
  await memory.close();
});

test("refuses a schema that isn't a plain identifier", () => {
  expect(() => afterCreatedMigration("shop'")).toThrow("not a plain schema name");
});
