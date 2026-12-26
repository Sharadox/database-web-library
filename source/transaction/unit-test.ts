import { afterEach, beforeEach, expect, test } from "vitest";
import { sql } from "kysely";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";
import { inTransaction } from "@sharadox/database-web-library/transaction";

type Schema = { note: { id: number } };

let memory: MemoryDatabase<Schema>;
beforeEach(async () => {
  memory = await createMemoryDatabase<Schema>();
  await sql`create table note (id integer primary key)`.execute(memory.database);
});
afterEach(() => memory.close());

test("starts a transaction and answers what the work answers", async () => {
  const answer = await inTransaction(memory.database, async (transaction) => {
    expect(transaction.isTransaction).toBe(true);
    await transaction.insertInto("note").values({ id: 1 }).execute();
    return "done";
  });
  expect(answer).toBe("done");
  expect(await memory.database.selectFrom("note").select("id").execute()).toEqual([{ id: 1 }]);
});

test("is all or nothing: a throw rolls everything back and is passed on", async () => {
  await expect(
    inTransaction(memory.database, async (transaction) => {
      await transaction.insertInto("note").values({ id: 1 }).execute();
      throw new Error("stop");
    }),
  ).rejects.toThrow("stop");
  expect(await memory.database.selectFrom("note").select("id").execute()).toEqual([]);
});

test("joins the transaction it is given (Postgres transactions don't nest), so the caller's rollback undoes it", async () => {
  await expect(
    memory.database.transaction().execute(async (outer) => {
      await inTransaction<Schema, void>(outer, async (inner) => {
        expect(inner).toBe(outer);
        await inner.insertInto("note").values({ id: 2 }).execute();
        await inTransaction<Schema, void>(inner, async (joined) => expect(joined).toBe(outer));
      });
      throw new Error("caller stops");
    }),
  ).rejects.toThrow("caller stops");
  expect(await memory.database.selectFrom("note").select("id").execute()).toEqual([]);
});
