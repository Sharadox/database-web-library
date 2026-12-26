import { sql, type Kysely } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";
import { migrate } from "@sharadox/database-web-library/migration";
import { auditMigration } from "@sharadox/database-web-library/audit-migration";
import { typeCountMigration } from "@sharadox/database-web-library/type-count-migration";
import { createTypeTable } from "@sharadox/database-web-library/type-table-create";
import { createTypeCheck } from "@sharadox/database-web-library/type-check-create";

type Type = "chair" | "sofa" | "indoor" | "outdoor" | "sale" | "new";
const TYPES: Type[] = ["chair", "sofa", "indoor", "outdoor", "sale", "new"];

let memory: MemoryDatabase<unknown>;
beforeEach(async () => {
  memory = await createMemoryDatabase();
  await sql`create schema shop; set search_path = shop, public`.execute(memory.database);
  await migrate(memory.database, [
    {
      name: "0001-shop",
      sql: `
      create table member (id uuid primary key default uuidv7());
      ${auditMigration({ schema: "shop", actorTable: "member" })}
      ${typeCountMigration("shop")}
      create table product (id uuid primary key default uuidv7());
      select audit_columns('product');
      ${TYPES.map((type) => createTypeTable(`product_${type}`, "product")).join("")}
      ${createTypeCheck("product", ["product_chair", "product_sofa"], "exactly-one")}
      ${createTypeCheck("product", ["product_indoor", "product_outdoor"], "at-least-one", { name: "product_place" })}
      ${createTypeCheck("product", ["product_sale", "product_new"], "at-most-one")}`,
    },
  ]);
});
afterEach(() => memory.close());

/** What a transaction fails with at commit: the error's message, or "none". */
const commit = async (work: (transaction: Kysely<unknown>) => Promise<unknown>) => {
  try {
    await memory.database.transaction().execute(work);
  } catch (error) {
    return (error as Error).message;
  }
  return "none";
};
const product = (database: Kysely<unknown>, id: string) =>
  sql`insert into product (id) values (${id})`.execute(database);
const give = (database: Kysely<unknown>, id: string, type: Type) =>
  sql`insert into ${sql.table(`product_${type}`)} (product_id) values (${id})`.execute(database);
const take = (database: Kysely<unknown>, type: Type) =>
  sql`delete from ${sql.table(`product_${type}`)}`.execute(database);

const FIRST = "019b0000-0000-7000-8000-000000000001";
const SECOND = "019b0000-0000-7000-8000-000000000002";

test("a thing has exactly one of its exactly-one types and at least one of its at-least-one ones, at commit", async () => {
  // Deferred triggers run in the order of their names: product_place before product_type.
  expect(await commit((transaction) => sql`insert into product default values`.execute(transaction))).toBe(
    "product has 0 type rows (at-least-one)",
  );
  const make = (types: Type[]) =>
    commit(async (transaction) => {
      await product(transaction, FIRST);
      for (const type of types) await give(transaction, FIRST, type);
    });
  expect(await make(["chair", "sofa", "indoor"])).toBe("product has 2 type rows (exactly-one)");
  expect(await make(["indoor"])).toBe("product has 0 type rows (exactly-one)");
  expect(await make(["chair"])).toBe("product has 0 type rows (at-least-one)");
  expect(await make(["chair", "indoor", "outdoor"])).toBe("none");
});

test("a type switches inside one transaction; a type row can't go alone; at-most-one refuses a second", async () => {
  expect(
    await commit(async (transaction) => {
      await product(transaction, FIRST);
      await give(transaction, FIRST, "chair");
      await give(transaction, FIRST, "indoor");
    }),
  ).toBe("none");
  expect(
    await commit(async (transaction) => {
      await take(transaction, "chair");
      await give(transaction, FIRST, "sofa");
    }),
  ).toBe("none");
  expect(await commit((transaction) => take(transaction, "sofa"))).toBe("product has 0 type rows (exactly-one)");
  expect(await commit((transaction) => take(transaction, "indoor"))).toBe("product has 0 type rows (at-least-one)");
  // A type row moved to another thing: both are checked.
  expect(
    await commit(async (transaction) => {
      await product(transaction, SECOND);
      await give(transaction, SECOND, "outdoor");
      await sql`update product_sofa set product_id = ${SECOND}`.execute(transaction);
    }),
  ).toBe("product has 0 type rows (exactly-one)");
  expect(
    await commit(async (transaction) => {
      await give(transaction, FIRST, "sale");
      await give(transaction, FIRST, "new");
    }),
  ).toBe("product has 2 type rows (at-most-one)");
  expect(await commit((transaction) => give(transaction, FIRST, "sale"))).toBe("none");
  // The thing going takes its type rows with it.
  expect(await commit((transaction) => sql`delete from product`.execute(transaction))).toBe("none");
});

test("writes the account system's checks word for word: a trigger on the thing unless at-most-one, one per type table", () => {
  expect(createTypeCheck("contact", ["email"], "exactly-one")).toBe(`
      create constraint trigger contact_type after insert on contact
        deferrable initially deferred for each row execute function type_count_check('exactly-one', 'contact', 'contact_id', 'email');
      create constraint trigger email_type after insert or update or delete on email
        deferrable initially deferred for each row execute function type_count_check('exactly-one', 'contact', 'contact_id', 'email');`);
  expect(createTypeCheck("account", ["account_language_english"], "at-most-one")).toBe(`
      create constraint trigger account_language_english_type after insert or update or delete on account_language_english
        deferrable initially deferred for each row execute function type_count_check('at-most-one', 'account', 'account_id', 'account_language_english');`);
  expect(
    createTypeCheck("file", ["file_account_avatar"], "exactly-one", { column: "stored_file_id", name: "file_use" }),
  ).toContain(
    "create constraint trigger file_use after insert on file\n        deferrable initially deferred for each row execute function type_count_check('exactly-one', 'file', 'stored_file_id', 'file_account_avatar');",
  );
});

test("refuses names that aren't plain identifiers, an unknown rule and no types", () => {
  expect(() => createTypeCheck("shop.product", ["product_chair"], "exactly-one")).toThrow("not a plain table name");
  expect(() => createTypeCheck("product", ["product chair"], "exactly-one")).toThrow("not a plain table name");
  expect(() => createTypeCheck("product", ["product_chair"], "exactly-one", { column: "x'" })).toThrow(
    "not a plain column name",
  );
  expect(() => createTypeCheck("product", ["product_chair"], "exactly-one", { name: "a b" })).toThrow(
    "not a plain trigger name",
  );
  expect(() => createTypeCheck("product", ["product_chair"], "exactly-two" as "exactly-one")).toThrow(
    '"exactly-two" is not a type count rule',
  );
  expect(() => createTypeCheck("product", [], "exactly-one")).toThrow("a type check needs at least one type table");
});
