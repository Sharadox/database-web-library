/**
 * Why migrations were refused: a file name that isn't `<four digits>-<kebab-case>.sql` (`invalid-name`), two
 * files with one number (`duplicate`), a code migration with a blank checksum (`invalid-checksum`), an applied
 * migration edited (`changed`) or removed (`missing`), or a new one numbered before one already applied
 * (`out-of-order`).
 */
export type MigrationErrorCode =
  "invalid-name" | "duplicate" | "invalid-checksum" | "changed" | "missing" | "out-of-order";
