# Changelog

What changed in each version of `@sharadox/database-web-library`, newest first.

## 0.9.1

Documentation from its JSDoc: documentation.json, llms.txt and a short README, written by documentation-generate; a shorter agent guide.

## 0.9.0

Code migrations: a migration may be a function (`{ name, checksum, run(transaction, context) }`) run in migrate's own transaction, in order with the SQL ones, recorded as `code:<checksum>`, never run twice, refused when its checksum changes; `migrate` passes `options.context` to it. SQL migrations and their checksums are unchanged.

## 0.8.1

Uses web-library 0.12.1-development.75, so the Luis Pires Decor sites install one copy of it.

## 0.8.0

One database error reader for every library: `databaseErrorCode(error)` (`database-error-code`) answers the SQLSTATE code of a database error (`23505`, `23503`, `23P01`…), or undefined for anything else thrown.

## 0.7.0

One transaction helper for every library: `inTransaction(database, work)` (`transaction`) runs `work` in the transaction the database already is, or a new one, so a function is all or nothing and still joins its caller's.

## 0.6.0

Schema helpers: the database rules for any schema. `auditMigration` (the audit trigger and `audit_columns`, with the actor table and setting given), `typeCountMigration` and `createTypeCheck` (how many rows a thing has among its type tables, checked at commit), `createTypeTable`, `afterCreatedMigration` and `createAfterCreatedCheck` (a time after its row's creation), and `checkIdentifier` (plain names only, now also behind `createDatabase` and `migrate`). For the schema `account` they write the account system's own SQL, word for word.

## 0.5.0

One database per domain, one schema per application: `createDatabase` takes the application's `schema` (default `index`, the main site's; `account` for the account system) and gives every connection the search path `<schema>, public`; `dumpDatabase` dumps every schema, and `tableCounts` (with the restore drill) counts every table of every schema as `<schema>.<table>` (a manifest made before 0.5.0 names tables without their schema).

## 0.4.0

Actions named by their verb: `backup-encryption` → `backup-encrypt`, `database-backup` → `database-back-up` (with its types), `backupDatabase` → `backUpDatabase`. Nothing outside imported the old paths, so no aliases.

## 0.3.0

Tables live in Postgres schema `index`: `dumpDatabase` dumps it (and `restorableSql` keeps `CREATE SCHEMA "index"`), `tableCounts` and the restore drill count it, and `createDatabase` gives every connection the search path `index, public`.

## 0.2.0

Backups are named by UUIDv7 and lock themselves (compliance mode, 35 days) when stored, so they can live in the application's own bucket under index/database/backup/ (us-east-1); createBackupStorage takes retentionDays.

## 0.1.1

- Start @sharadox/database-web-library from the Sharadox library template

## 0.1.0

First version:

- `createDatabase`: Kysely over a Neon pool.
- `readDatabaseConfiguration`: reads `DATABASE_URL`.
- `migrate` and `readMigrations`: forward-only SQL migrations, for a database typed by any schema.
- `MigrationError`.
- `createMemoryDatabase` and `pglitePool`: Postgres in memory for tests.
- The `no-raw-sql` ESLint rule.
- Migration records have a UUIDv7 `id` primary key, added to record tables made before it.
- Backups and restore drills: `dumpDatabase`, `restorableSql`, `encryptBackup`, `decryptBackup`, `backupDatabase`,
  `tableCounts`, `restoreDrill`, `createBackupStorage`, `createMemoryBackupStorage`, `gitHubWebIdentityToken` and
  `runBackupCommand`.
