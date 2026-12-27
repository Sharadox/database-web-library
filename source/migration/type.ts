import type { Transaction } from "kysely";

/** One forward-only change to the database: its name (`0001-account`) and its SQL, one or more statements. */
export interface Migration {
  name: string;
  sql: string;
}

/**
 * One forward-only change to the database made by code (data SQL can't make, such as encrypting a column): its name
 * (`0019-field-encryption`), a checksum the author sets (code can't be hashed reliably; recorded as `code:<checksum>`,
 * so changing it after the migration was applied is refused like an edited SQL migration), and the function that
 * makes the change in `migrate`'s transaction, with the `context` given to `migrate`.
 */
export interface CodeMigration<Context = undefined> {
  name: string;
  /** A fixed version string (`"1"`), never computed; not blank. */
  checksum: string;
  /** Makes the change; a throw rolls back the whole run. */
  run(transaction: Transaction<unknown>, context: Context): Promise<void>;
}

/** Where `migrate` keeps its records, and what its code migrations are given. */
export interface MigrateOptions<Context = undefined> {
  /** The table that remembers applied migrations (a plain lowercase identifier); `schema_migration` by default. */
  table?: string;
  /** Passed to every code migration's `run` (a keyring, for example); `undefined` when left out. */
  context?: Context;
}
