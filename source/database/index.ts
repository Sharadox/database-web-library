import { Pool, type PoolClient } from "@neondatabase/serverless";
import { Kysely, PostgresDialect } from "kysely";
import type { DatabaseConfiguration } from "@sharadox/database-web-library/database-configuration/type";

/** A schema name `createDatabase` accepts: plain lowercase, so it is safe inside the quoted search path. */
const SCHEMA = /^[a-z_][a-z0-9_]{0,62}$/;

/**
 * The production database: Kysely, typed by the schema, over a Neon connection pool (Postgres over WebSockets, made
 * for serverless functions). Nothing connects until the first query. A domain's applications share one database,
 * each in its own schema: every connection looks for tables in the application's schema first (`schema`: `index`, the
 * main site's, by default; `account` for the account system), then `public` (where a new database's first migration
 * starts). Every value goes to Postgres as a bound parameter; see the `no-raw-sql` lint rule. Throws when `schema`
 * isn't a plain lowercase name.
 *
 * @example
 * import { createDatabase } from "@sharadox/database-web-library/database";
 * import { readDatabaseConfiguration } from "@sharadox/database-web-library/database-configuration";
 * const database = createDatabase<Schema>({ ...readDatabaseConfiguration(), schema: "account" });
 * const account = await database.selectFrom("account").selectAll().where("id", "=", id).executeTakeFirst();
 */
export function createDatabase<Schema>({ connectionString, schema = "index" }: DatabaseConfiguration): Kysely<Schema> {
  if (!SCHEMA.test(schema)) throw new Error(`"${schema}" is not a plain schema name`);
  const pool = new Pool({ connectionString });
  // Sent before the connection's first query; if it fails, the connection is broken and that query says so.
  pool.on("connect", (client: PoolClient) => {
    client.query("select set_config('search_path', $1, false)", [`"${schema}", "public"`]).catch(() => undefined);
  });
  return new Kysely<Schema>({ dialect: new PostgresDialect({ pool }) });
}
