# @sharadox/database-web-library

Typed, injection-safe Postgres for web applications: [Kysely](https://kysely.dev) queries over a
[Neon](https://neon.tech) pool, forward-only SQL migrations, a Postgres in memory for tests, and a lint rule that keeps
values out of SQL text.

- **Typed:** queries are checked against the schema's TypeScript types.
- **No SQL injection by construction:** values always travel as bound parameters. The `no-raw-sql` ESLint rule
  reports the few calls that could send unchecked text (`sql.raw`, `sql.lit`, `.unsafe()`, SQL built with `+` or
  `${…}`).
- **Migrations:** plain `.sql` files (or code, for changes SQL can't make), run forward only, all or none, behind a
  lock, refused when an applied one was edited, removed or overtaken.
- **Tests without a server:** `createMemoryDatabase()` is a real Postgres 18 in memory (PGlite).

## Install

```sh
pnpm add @sharadox/database-web-library
pnpm add -D @electric-sql/pglite   # for createMemoryDatabase in tests
```

## Configuration

| Variable       | Meaning                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | `postgresql://…` address (set by Vercel's Neon integration). A secret: it holds a password. |

## API

Each export has its own entry point (`@sharadox/database-web-library/<name>`).

### `database`: `createDatabase<Schema>({ connectionString, schema? })` → `Kysely<Schema>`

The production database over a Neon pool. Nothing connects until the first query. A domain's applications share one
database, each in its own schema (`index` for the main site, `account` for the account system, the product's name for
any other application). Every connection gets the search path `<schema>, public`: `schema` defaults to `index`, and
`public` stays second so a new database still works before its first migration moves everything out of it. A schema
that isn't a plain lowercase name throws.

```ts
import { createDatabase } from "@sharadox/database-web-library/database";
import { readDatabaseConfiguration } from "@sharadox/database-web-library/database-configuration";

const database = createDatabase<Schema>(readDatabaseConfiguration());
const account = await database.selectFrom("account").selectAll().where("id", "=", id).executeTakeFirst();
```

### `database-configuration`: `readDatabaseConfiguration(environment = process.env)` → `{ connectionString }`

Reads `DATABASE_URL`, which must start with `postgres://` or `postgresql://`. The error names the variable, never its
value.

### `migration`: `migrate(database, migrations, { table = "schema_migration", context })` → names applied

Applies, in order and in one transaction, the migrations not applied yet. Each is recorded with a SHA-256 of its
SQL, under a UUIDv7 `id` like every other row (a record table made before ids gets one). Throws `MigrationError` with one of these codes:

- `changed`: an applied migration was edited (a code migration's checksum changed);
- `missing`: an applied migration was removed;
- `out-of-order`: a new migration is numbered before one already applied;
- `invalid-name`: the record table's name isn't plain;
- `invalid-checksum`: a code migration's checksum is blank (checked before anything runs).

`migrations` mixes two kinds, `readonly (Migration | CodeMigration<Context>)[]`:

- **`Migration`** `{ name, sql }`: SQL text, recorded with its SHA-256.
- **`CodeMigration<Context>`** `{ name, checksum, run(transaction, context) }`: a function, for a change SQL can't
  make (encrypting a column with keys the database never sees). `run` gets `migrate`'s own transaction (a Kysely
  `Transaction`, `isTransaction` true, so a library that joins its caller's transaction joins this one) after every
  migration before it, and `options.context` (anything the caller passes: a keyring, a client; `undefined` when left
  out). Code can't be hashed reliably, so `checksum` is a fixed version string its author sets (`"1"`), recorded as
  `code:<checksum>`: it never runs again once recorded, and a later run whose checksum differs is refused (`changed`),
  as an edited SQL migration is. A throw rolls back the whole run, its own work and every migration of the run, and
  records nothing. A code migration that replaces an SQL one of the same name (or the reverse) is `changed` too.

```ts
import { migrate } from "@sharadox/database-web-library/migration";
import type { CodeMigration, Migration } from "@sharadox/database-web-library/migration/type";
import { encryptColumn } from "@sharadox/field-encryption-web-library/column-encrypt";
import type { FieldKeyring } from "@sharadox/field-encryption-web-library/field-keyring/type";

const emailEncrypt: CodeMigration<{ keyring: FieldKeyring }> = {
  name: "0019-field-encryption",
  checksum: "1",
  run: async (transaction, { keyring }) => {
    await encryptColumn(transaction, {
      schema: "account",
      table: "email",
      column: "address",
      keyring,
      index: { unique: true, normalize: "lowercase" },
    });
  },
};

const migrations: (Migration | CodeMigration<{ keyring: FieldKeyring }>)[] = [...sqlMigrations, emailEncrypt];
await migrate(database, migrations, { table: "account_migration", context: { keyring } });
```

Mind what a code migration leaves on the transaction for the migrations after it in the same run: `encryptColumn`
sets `set constraints all immediate`, so deferred constraint triggers are checked row by row until the run commits.

### `migration-file`: `readMigrations(folder: URL | string)` → `Migration[]`

Reads `<four digits>-<kebab-case>.sql` files in number order and ignores other files. A badly named `.sql` file is
refused with `invalid-name`, a repeated number with `duplicate`.

```ts
import { migrate } from "@sharadox/database-web-library/migration";
import { readMigrations } from "@sharadox/database-web-library/migration-file";

await migrate(database, await readMigrations(new URL("../../migration/", import.meta.url)));
```

### `migration-error`: `MigrationError`

`{ name: "MigrationError", code, message }`, with `code` one of `invalid-name`, `duplicate`, `invalid-checksum`,
`changed`, `missing` or `out-of-order`.

### Schema helpers: the database rules for any schema

Each application's schema keeps the same rules (see [Ids](#ids) and the workspace's Database rules): who made and last
changed each row, one table per type, and times that come after their row's creation. These helpers write that SQL
for a migration, as text: every name in it must be a plain identifier (checked; anything else throws), and nothing in
it is a value. The functions go in the schema and pin their search path to it; the per-table helpers call them
unqualified, so a migration runs them with that schema first in its search path (a `createDatabase({ schema })` connection has it: `<schema>, public`, which finds a schema created in the same migration). For the schema `account`, they write
the account system's own functions and checks, word for word.

```ts
import { auditMigration } from "@sharadox/database-web-library/audit-migration";
import { typeCountMigration } from "@sharadox/database-web-library/type-count-migration";
import { afterCreatedMigration } from "@sharadox/database-web-library/after-created-migration";
import { createTypeTable } from "@sharadox/database-web-library/type-table-create";
import { createTypeCheck } from "@sharadox/database-web-library/type-check-create";
import { createAfterCreatedCheck } from "@sharadox/database-web-library/after-created-check-create";

export const platformMigrations = [
  {
    name: "0001-schema",
    sql: `
      create schema platform;
      ${auditMigration({ schema: "platform", actorTable: "account.application_account" })}
      ${typeCountMigration("platform")}
      ${afterCreatedMigration("platform")}
      create table party (id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7), name text not null);
      select audit_columns('party');
      ${createTypeTable("party_person", "party")}
      ${createTypeTable("party_company", "party")}
      ${createTypeCheck("party", ["party_person", "party_company"], "exactly-one")}`,
  },
];
```

#### `audit-migration`: `auditMigration({ schema, actorTable, actorSetting? })` → SQL

Creates (or replaces) `<schema>.audit_row()` and `<schema>.audit_columns(target text)`. `select audit_columns('job')`
gives a table `created_at`, `created_by`, `last_updated_at` and `last_updated_by` (the `_by` columns reference
`actorTable`, `ON DELETE SET NULL`; an existing `created_at` stays, otherwise it is filled from the UUIDv7 ids) and
the `audit` trigger: an insert records who acts and leaves the last change empty; an update records now and who acts,
and never changes the creation; a change of nothing but the `_by` columns is no update. Who acts is the transaction
setting `actorSetting` (`<schema>.actor` by default), set with `select set_config('<schema>.actor', $1, true)`;
unset means a system job (null).

#### `type-count-migration`: `typeCountMigration(schema)` → SQL

Creates (or replaces) `<schema>.type_count_check()`, the constraint trigger function behind `createTypeCheck`.

#### `type-table-create`: `createTypeTable(table, thing, { column? })` → SQL

A table giving a thing one type, or one present value: a UUIDv7 `id`, `column` (`<thing>_id` by default; required
when `thing` names its schema) unique and `ON DELETE CASCADE`, and `audit_columns`.

#### `type-check-create`: `createTypeCheck(table, types, rule, { column?, name? })` → SQL

How many rows a thing has among its type tables, checked at commit (a type can be switched inside one transaction):
`rule` is `exactly-one`, `at-least-one` or `at-most-one` (`TypeCountRule`). Deferrable constraint triggers: one on
the thing when it is made (`name`, `<table>_type` by default; none for `at-most-one`) and `<type table>_type` on each
type table. A count the rule refuses fails the commit with code `23514` and `<table> has <count> type rows (<rule>)`.
`column` is `<table>_id` by default.

#### `after-created-migration`: `afterCreatedMigration(schema)` → SQL

Creates (or replaces) `<schema>.after_created_check()`, the trigger function behind `createAfterCreatedCheck`.

#### `after-created-check-create`: `createAfterCreatedCheck({ table, column, parentTable, timeColumn, message?, name? })` → SQL

A time (`timeColumn`, an expiry or an end) that must come after the creation of the row it hangs on (`column` names it
in `parentTable`, which has `created_at` and may name its schema): a trigger before every insert and update refuses
anything else with code `23514` and `message` (`<timeColumn> comes after the <parentTable> is created` by default).
`name` is `<table>_after_created` by default. (The account system keeps its own `after_creation`, written for its two
tables before this helper existed.)

#### `identifier`: `IDENTIFIER`, `checkIdentifier(value, kind, { qualified? })` → `value`

`IDENTIFIER` is a plain Postgres identifier (`/^[a-z_][a-z0-9_]{0,62}$/`). `checkIdentifier` returns `value` when it is
one (with its schema when `qualified` is `true`; always with one when `"always"`), and throws
`"<value>" is not a plain <kind> name` otherwise.

### `transaction`: `inTransaction(database, work)` → what `work` answers

Runs `work` in a transaction: the one `database` already is, or a new one (Postgres transactions don't nest). A
function wrapped in it is all or nothing on its own and still joins its caller's transaction, whose rollback then
undoes it too. A throw rolls a new transaction back and is passed on.

```ts
await inTransaction(database, async (transaction) => {
  await transaction.insertInto("access").values(row).execute();
  await transaction.insertInto("access_action").values(actions).execute();
});
```

### `database-error-code`: `databaseErrorCode(error)` → SQLSTATE code or `undefined`

The SQLSTATE code of a database error (`23505` for a unique key, `23503` for a foreign key, `23P01` for an
overlap), or `undefined` for anything else thrown (a code that isn't a string included). A library turns the codes
it expects into its own refusal and passes every other error on.

```ts
try {
  await database.insertInto("team").values(row).execute();
} catch (error) {
  if (databaseErrorCode(error) === "23505") throw new ScheduleRefusal("identifier-taken");
  throw error;
}
```

### `memory-database`: `createMemoryDatabase<Schema>()` → `{ database, close }`

A fresh, empty Postgres 18 in memory, behind the same Kysely, for unit tests. It needs `@electric-sql/pglite`.

```ts
const { database, close } = await createMemoryDatabase<Schema>();
await migrate(database, await readMigrations(new URL("../migration/", import.meta.url)));
// … test …
await close();
```

### `pglite-pool`: `pglitePool(pglite)` → Kysely `PostgresPool`

The adapter `createMemoryDatabase` uses. It hands out one connection at a time, and a query without parameters may
hold several statements.

### `es-lint-plugin`: `databaseEsLintPlugin`, `noRawSql`

```js
// eslint.config.mjs
import { nodeConfiguration } from "@sharadox/es-lint-configuration-web-library/node";
import { databaseEsLintPlugin } from "@sharadox/database-web-library/es-lint-plugin";

export default [...nodeConfiguration(), ...databaseEsLintPlugin.configs.recommended];
```

Rule `@sharadox/database/no-raw-sql` reports:

- `sql.raw()`, `sql.lit()`, `CompiledQuery.raw()` and any `.unsafe()`;
- a `.query()` whose SQL is built with `+` or a template with `${…}`.

Kysely's tagged ``sql`…${value}…` `` is allowed: its values are parameters.

## Ids

Use UUIDv7 ids, in a `uuid` column guarded by a check:

```sql
create table account (
  id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7)
);
```

Generate them in code with `uuidVersion7` from `@sharadox/web-library` when the id is needed before the insert.

## Backups and restore drills

A daily, encrypted copy of the production database in an S3 bucket nobody can empty, and a monthly proof that it
restores. The pieces, usable on their own:

- `dumpDatabase(url, { program?, run? })` (`backup-dump`): `pg_dump` of every schema as plain INSERTs, without
  owners or grants (needs `pg_dump` of the server's major version or later). The address goes in libpq's environment (`PGHOST`, `PGPASSWORD`…), never
  on the command line. `restorableSql(dump)` drops psql's own commands (`\restrict`), the public schema's creation and Neon's own column
  options, and keeps creating every other schema (`CREATE SCHEMA "account"`…), so any empty Postgres can replay it.
- `encryptBackup(bytes, key)`, `decryptBackup(bytes, key)` (`backup-encrypt`): AES-256-GCM under
  `BACKUP_ENCRYPTION_KEY` (at least 32 characters, kept apart from the backups); any change is detected.
- `backUpDatabase({ dump, counts, storage, key, now? })` (`database-back-up`): gzip, encrypt, store
  `<UUIDv7>.sql.gz.enc` and its manifest `<UUIDv7>.json` (the UUIDv7 carries the time) (time, size, SHA-256, rows per table).
  `tableCounts(database)` gives the rows per table of every schema, named `<schema>.<table>` (Postgres's own schemas
  left out).
- `restoreDrill({ storage, key, into })` (`restore-drill`): the newest backup, checked against its SHA-256,
  decrypted, replayed into an empty database (`createMemoryDatabase()`), and every table's rows compared with the
  manifest → `{ ok, createdAt, tables: [{ table, expected, restored }] }`.
- `createBackupStorage({ bucket, region, prefix, retentionDays, credentials })` (`backup-storage`): S3, write, read and
  list only; each file is stored with Object Lock in compliance mode for `retentionDays` (35 in the backup command), so
  the application's own bucket (Object Lock enabled, no default retention) can hold backups under
  `index/database/backup/`. `createMemoryBackupStorage()`
  for tests.
- `gitHubWebIdentityToken()` (`git-hub-web-identity`): the GitHub Actions job's identity token for AWS, so the job
  takes an IAM role with no stored key (the job needs `permissions: { id-token: write }`).
- `runBackupCommand("backup" | "drill")` (`backup-command`): what a site's workflow runs, reading `BACKUP_BUCKET`,
  `BACKUP_REGION`, `BACKUP_PREFIX`, `BACKUP_ROLE`, `BACKUP_ENCRYPTION_KEY` and, for a backup,
  `DATABASE_BACKUP_URL` (a read-only role). It returns the exit code:

```sh
node -e 'import("@sharadox/database-web-library/backup-command").then(async (m) => process.exit(await m.runBackupCommand("backup")))'
```

## License

Licença de Código Aberto Sharadox (Sharadox Open Source License), versão 0.3.0. See [LICENSE.md](LICENSE.md): the [Portuguese text](source/license/portuguese.md) is the binding one, the [English translation](source/license/english.md) is for convenience.
