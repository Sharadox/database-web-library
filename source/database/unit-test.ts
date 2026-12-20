import { afterEach, expect, test, vi } from "vitest";

type Listener = (client: { query: (text: string, values?: unknown[]) => Promise<unknown> }) => void;
const created: { options: unknown; listeners: Record<string, Listener[]> }[] = [];
vi.mock("@neondatabase/serverless", () => ({
  Pool: class {
    listeners: Record<string, Listener[]> = {};
    constructor(options: unknown) {
      created.push({ options, listeners: this.listeners });
    }
    on(event: string, listener: Listener) {
      (this.listeners[event] ??= []).push(listener);
      return this;
    }
    end() {
      return Promise.resolve();
    }
  },
}));

const { createDatabase } = await import("@sharadox/database-web-library/database");

afterEach(() => created.splice(0));

test("connects through a Neon pool, only when the first query runs", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main" });
  expect(created.map(({ options }) => options)).toEqual([{ connectionString: "postgres://user@host/main" }]);
  await database.destroy();
});

test("gives every new connection the search path index (the main site's schema), then public", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main" });
  const sent: [string, unknown[] | undefined][] = [];
  const [listener] = created[0]!.listeners.connect!;
  listener!({ query: async (text, values) => sent.push([text, values]) });
  expect(sent).toEqual([["select set_config('search_path', $1, false)", ['"index", "public"']]]);
  await database.destroy();
});

test("gives every new connection the application's own schema, then public", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main", schema: "account" });
  const sent: [string, unknown[] | undefined][] = [];
  const [listener] = created[0]!.listeners.connect!;
  listener!({ query: async (text, values) => sent.push([text, values]) });
  expect(sent).toEqual([["select set_config('search_path', $1, false)", ['"account", "public"']]]);
  expect(created.map(({ options }) => options)).toEqual([{ connectionString: "postgres://user@host/main" }]);
  await database.destroy();
});

test("refuses a schema that isn't a plain lowercase name", () => {
  expect(() => createDatabase<unknown>({ connectionString: "postgres://user@host/main", schema: 'a"; drop' })).toThrow(
    /schema/,
  );
  expect(created).toEqual([]);
});

test("leaves a failed search path to the connection's first query, without an unhandled rejection", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main" });
  const [listener] = created[0]!.listeners.connect!;
  // Vitest fails the run on any unhandled rejection.
  expect(() => listener!({ query: () => Promise.reject(new Error("connection lost")) })).not.toThrow();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await database.destroy();
});
