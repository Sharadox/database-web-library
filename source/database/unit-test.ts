import { afterEach, expect, test, vi } from "vitest";

type Listener = (client: { query: (text: string) => Promise<unknown> }) => void;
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

test("gives every new connection the search path index, then public", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main" });
  const sent: string[] = [];
  const [listener] = created[0]!.listeners.connect!;
  listener!({ query: async (text) => sent.push(text) });
  expect(sent).toEqual(['set search_path to "index", "public"']);
  await database.destroy();
});

test("leaves a failed search path to the connection's first query, without an unhandled rejection", async () => {
  const database = createDatabase<unknown>({ connectionString: "postgres://user@host/main" });
  const [listener] = created[0]!.listeners.connect!;
  // Vitest fails the run on any unhandled rejection.
  expect(() => listener!({ query: () => Promise.reject(new Error("connection lost")) })).not.toThrow();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await database.destroy();
});
