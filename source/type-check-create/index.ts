import type { CreateTypeCheckOptions, TypeCountRule } from "@sharadox/database-web-library/type-check-create/type";
import { checkIdentifier } from "@sharadox/database-web-library/identifier";

const RULES: readonly string[] = ["exactly-one", "at-least-one", "at-most-one"] satisfies TypeCountRule[];

/**
 * The SQL of a check, at commit, of how many rows a thing has among its type tables (`rule`): deferrable constraint
 * triggers running `type_count_check` (from `typeCountMigration`, in the migration's search path), one on the thing
 * when it is made (except for `at-most-one`, which a new thing always meets) and one on each type table whenever a
 * row comes, changes or goes. Deferred to the commit, a type can be switched inside one transaction. A count the rule
 * refuses fails the commit with error code `23514`. All names are plain identifiers of the same schema. For the
 * account system's checks, the text is its own, word for word.
 *
 * @example
 * const sql = createTypeCheck("party", ["party_person", "party_company"], "exactly-one");
 * // create constraint trigger party_type after insert on party deferrable initially deferred …
 */
export function createTypeCheck(
  table: string,
  types: readonly string[],
  rule: TypeCountRule,
  { column = `${table}_id`, name = `${table}_type` }: CreateTypeCheckOptions = {},
): string {
  checkIdentifier(table, "table");
  for (const type of types) checkIdentifier(type, "table");
  checkIdentifier(column, "column");
  checkIdentifier(name, "trigger");
  if (!RULES.includes(rule)) throw new Error(`"${rule}" is not a type count rule`);
  if (types.length === 0) throw new Error("a type check needs at least one type table");
  const argumentsList = [rule, table, column, ...types].map((value) => `'${value}'`).join(", ");
  const onThing =
    rule === "at-most-one"
      ? ""
      : `
      create constraint trigger ${name} after insert on ${table}
        deferrable initially deferred for each row execute function type_count_check(${argumentsList});`;
  return (
    onThing +
    types
      .map(
        (type) => `
      create constraint trigger ${type}_type after insert or update or delete on ${type}
        deferrable initially deferred for each row execute function type_count_check(${argumentsList});`,
      )
      .join("")
  );
}
