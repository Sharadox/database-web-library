import type { CreateTypeTableOptions } from "@sharadox/database-web-library/type-table-create/type";
import { checkIdentifier } from "@sharadox/database-web-library/identifier";

/**
 * The SQL of a table that gives a thing one type, or one present value (a presence table without data of its own):
 * a UUIDv7 `id`, the column naming the thing (unique: once per thing; `ON DELETE CASCADE`: it goes with the thing),
 * and the audit columns (`audit_columns`, from `auditMigration`, in the migration's search path). Pair it with
 * `createTypeCheck` for how many types a thing has.
 *
 * @example
 * const sql = `${createTypeTable("party_person", "party")}${createTypeTable("party_company", "party")}`;
 * // create table party_person (… party_id uuid not null unique references party (id) on delete cascade); …
 */
export function createTypeTable(table: string, thing: string, { column }: CreateTypeTableOptions = {}): string {
  checkIdentifier(table, "table");
  checkIdentifier(thing, "table", { qualified: true });
  if (column === undefined && thing.includes(".")) throw new Error("a thing in another schema needs its column named");
  const link = checkIdentifier(column ?? `${thing}_id`, "column");
  return `
      create table ${table} (
        id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7),
        ${link} uuid not null unique references ${thing} (id) on delete cascade
      );
      select audit_columns('${table}');`;
}
