import type { CreateAfterCreatedCheckOptions } from "@sharadox/database-web-library/after-created-check-create/type";
import { checkIdentifier } from "@sharadox/database-web-library/identifier";

/**
 * The SQL of a check that a row's time (an expiry, an end) comes after the creation of the row it hangs on: a trigger
 * before every insert and update running `after_created_check` (from `afterCreatedMigration`, in the migration's
 * search path), which refuses anything else with error code `23514` and `message`.
 *
 * @example
 * const sql = createAfterCreatedCheck({
 *   table: "quotation_expiry",
 *   column: "quotation_id",
 *   parentTable: "quotation",
 *   timeColumn: "expires_at",
 *   message: "a quotation expires after it is made",
 * });
 */
export function createAfterCreatedCheck({
  table,
  column,
  parentTable,
  timeColumn,
  message = `${timeColumn} comes after the ${parentTable} is created`,
  name = `${table}_after_created`,
}: CreateAfterCreatedCheckOptions): string {
  checkIdentifier(table, "table");
  checkIdentifier(column, "column");
  checkIdentifier(parentTable, "table", { qualified: true });
  checkIdentifier(timeColumn, "column");
  checkIdentifier(name, "trigger");
  const argumentsList = [parentTable, column, timeColumn, message]
    .map((value) => `'${value.replaceAll("'", "''")}'`)
    .join(", ");
  return `
      create trigger ${name} before insert or update on ${table}
        for each row execute function after_created_check(${argumentsList});`;
}
