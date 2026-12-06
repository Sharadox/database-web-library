import { Pool, type PoolClient } from "@neondatabase/serverless";
import { Kysely, PostgresDialect } from "kysely";
import type { DatabaseConfiguration } from "@sharadox/database-web-library/database-configuration/type";

/**
 * The production database: Kysely, typed by the schema, over a Neon connection pool (Postgres over WebSockets, made
 * for serverless functions). Nothing connects until the first query. Every connection looks for tables in schema
 * `index` first (where every Sharadox database keeps them), then `public` (a new database before its first migration
 * moves everything into `index`). Every value goes to Postgres as a bound parameter; see the `no-raw-sql` lint rule.
 *
 * @example
 * import { createDatabase } from "@sharadox/database-web-library/database";
 * import { readDatabaseConfiguration } from "@sharadox/database-web-library/database-configuration";
 * const database = createDatabase<Schema>(readDatabaseConfiguration());
 * const account = await database.selectFrom("account").selectAll().where("id", "=", id).executeTakeFirst();
 */
export function createDatabase<Schema>({ connectionString }: DatabaseConfiguration): Kysely<Schema> {
  const pool = new Pool({ connectionString });
  // Sent before the connection's first query; if it fails, the connection is broken and that query says so.
  pool.on("connect", (client: PoolClient) => {
    client.query('set search_path to "index", "public"').catch(() => undefined);
  });
  return new Kysely<Schema>({ dialect: new PostgresDialect({ pool }) });
}
