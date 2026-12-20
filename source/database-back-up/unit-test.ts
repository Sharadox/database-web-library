import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { decryptBackup } from "@sharadox/database-web-library/backup-encrypt";
import { backUpDatabase, tableCounts } from "@sharadox/database-web-library/database-back-up";
import { createMemoryBackupStorage as memoryStorage } from "@sharadox/database-web-library/memory-backup-storage";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";

const key = "a-backup-key-of-at-least-thirty-two-characters";
let memory: MemoryDatabase<unknown>;
beforeEach(async () => (memory = await createMemoryDatabase()));
afterEach(() => memory.close());

test("counts the rows of every table in every schema of the database, each named <schema>.<table>", async () => {
  await sql`create schema "index"; create table "index".note (id int); insert into "index".note values (1), (2);
    create table "index".empty (id int); create schema account; create table account.account (id int);
    insert into account.account values (1); create table public.other (id int); insert into public.other values (1);`.execute(
    memory.database,
  );
  expect(await tableCounts(memory.database)).toEqual({
    "account.account": 1,
    "index.empty": 0,
    "index.note": 2,
    "public.other": 1,
  });
});

test("stores the dump compressed and encrypted, with a manifest of its tables, both named by one UUIDv7 of its time", async () => {
  const storage = memoryStorage();
  const dump = await readFile(new URL("../restore-drill/test-fixture/dump.sql", import.meta.url));
  const result = await backUpDatabase({
    dump: async () => new Uint8Array(dump),
    counts: async () => ({ note: 2, tag: 1 }),
    storage,
    key,
    now: Date.UTC(2026, 10, 25, 3, 17, 5),
  });
  const identifier = result.file.slice(0, 36);
  expect(result.file).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.sql\.gz\.enc$/);
  expect(parseInt(identifier.replaceAll("-", "").slice(0, 12), 16)).toBe(Date.UTC(2026, 10, 25, 3, 17, 5));
  expect(result.manifest).toBe(`${identifier}.json`);
  expect([...storage.files.keys()]).toEqual([result.file, result.manifest]);
  const sealed = storage.files.get(result.file)!;
  expect(gunzipSync(decryptBackup(sealed, key)).toString()).toBe(dump.toString());
  const manifest = JSON.parse(new TextDecoder().decode(storage.files.get(result.manifest)));
  expect(manifest).toEqual({
    createdAt: "2026-11-25T03:17:05.000Z",
    file: result.file,
    bytes: sealed.length,
    sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    tables: { note: 2, tag: 1 },
  });
  expect(result.tables).toEqual({ note: 2, tag: 1 });
});

test("uses the current time by default", async () => {
  const storage = memoryStorage();
  const result = await backUpDatabase({ dump: async () => new Uint8Array(), counts: async () => ({}), storage, key });
  const time = parseInt(result.file.replaceAll("-", "").slice(0, 12), 16);
  expect(Math.abs(time - Date.now())).toBeLessThan(60_000);
});
