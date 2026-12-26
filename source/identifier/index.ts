import type { CheckIdentifierOptions } from "@sharadox/database-web-library/identifier/type";

/**
 * A plain Postgres identifier: lowercase letters, digits and underscores, starting with a letter or an underscore, at
 * most 63 characters. Safe to write into SQL text unquoted.
 *
 * @example
 * IDENTIFIER.test("account_language"); // true
 */
export const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

/**
 * Returns `value` when it is a plain identifier (with its schema, when `qualified` allows or asks for it), so SQL
 * text built from it is safe; throws, naming `kind` ("schema", "table", "column"…), otherwise.
 *
 * @example
 * checkIdentifier("platform", "schema"); // "platform"
 * checkIdentifier("account.application_account", "table", { qualified: true }); // "account.application_account"
 * checkIdentifier("x; drop table y", "table"); // throws: "x; drop table y" is not a plain table name
 */
export function checkIdentifier(
  value: string,
  kind: string,
  { qualified = false }: CheckIdentifierOptions = {},
): string {
  const parts = value.split(".");
  const counts = qualified === "always" ? [2] : qualified ? [1, 2] : [1];
  if (!counts.includes(parts.length) || !parts.every((part) => IDENTIFIER.test(part)))
    throw new Error(`"${value}" is not a plain ${kind} name`);
  return value;
}
