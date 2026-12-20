import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { sql, type Kysely } from "kysely";
import { encryptBackup } from "@sharadox/database-web-library/backup-encrypt";
import type { BackupManifest, BackupOptions, BackupResult } from "@sharadox/database-web-library/database-back-up/type";
import { v7 } from "uuid";

/**
 * Rows per table in every schema of the database (a domain's applications each keep theirs: `index`, `account`…),
 * named `<schema>.<table>`, for the backup's manifest and the restore drill's check. Postgres's own schemas are left
 * out. Names come from the catalog and are quoted as identifiers.
 *
 * @example
 * await tableCounts(database); // { "account.account": 12, "account.contact": 14, … }
 */
export async function tableCounts<Schema>(database: Kysely<Schema>): Promise<Record<string, number>> {
  const tables = await sql<{ schema: string; name: string }>`select schemaname as schema, tablename as name
    from pg_tables where schemaname <> 'information_schema' and schemaname not like 'pg\\_%'
    order by schemaname, tablename`.execute(database);
  const counts: Record<string, number> = {};
  for (const { schema, name } of tables.rows) {
    // Schema-qualified: a replayed dump leaves the session with an empty search path.
    const { rows } = await sql<{ count: string }>`select count(*) as count from ${sql.id(schema, name)}`.execute(
      database,
    );
    counts[`${schema}.${name}`] = Number(rows[0]!.count);
  }
  return counts;
}

/**
 * Makes one backup: the dump, compressed (gzip) and encrypted (AES-256-GCM), stored as
 * `<UUIDv7>.sql.gz.enc` with a manifest beside it (`<UUIDv7>.json`: when, size, SHA-256 and rows per table); the
 * UUIDv7 carries the time, so names sort in time order. The storage locks both, unchangeable, for its retention.
 *
 * @example
 * await backUpDatabase({ dump: () => dumpDatabase(url), counts: () => tableCounts(database), storage, key });
 */
export async function backUpDatabase({
  dump,
  counts,
  storage,
  key,
  now = Date.now(),
}: BackupOptions): Promise<BackupResult> {
  const created = new Date(now);
  const tables = await counts();
  const sealed = encryptBackup(gzipSync(await dump()), key);
  const name = v7({ msecs: now });
  const file = `${name}.sql.gz.enc`;
  const manifest: BackupManifest = {
    createdAt: created.toISOString(),
    file,
    bytes: sealed.length,
    sha256: createHash("sha256").update(sealed).digest("hex"),
    tables,
  };
  await storage.put(file, sealed, "application/octet-stream");
  await storage.put(`${name}.json`, new TextEncoder().encode(JSON.stringify(manifest, null, 2)), "application/json");
  return { file, manifest: `${name}.json`, tables };
}
