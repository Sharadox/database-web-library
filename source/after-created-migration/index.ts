import { checkIdentifier } from "@sharadox/database-web-library/identifier";

/**
 * The SQL that creates (or replaces) `<schema>.after_created_check()`, for a migration: the trigger function behind
 * `createAfterCreatedCheck`, which refuses, with error code `23514` and the check's message, a row whose time is not
 * after the creation (`created_at`) of the row it hangs on. Its arguments: that row's table (with its schema when
 * another), the column naming it, the time column, then the message. It pins its search path to `schema`.
 *
 * @example
 * const migration = { name: "0001-schema", sql: `create schema platform; ${afterCreatedMigration("platform")}` };
 */
export function afterCreatedMigration(schema: string): string {
  checkIdentifier(schema, "schema");
  return `
      create or replace function ${schema}.after_created_check() returns trigger
      language plpgsql set search_path = ${schema} as $$
      declare made timestamptz;
      declare later timestamptz;
      begin
        execute format('select created_at from %s where id = $1', tg_argv[0]::regclass) into made
          using (to_jsonb(new) ->> tg_argv[1])::uuid;
        later := (to_jsonb(new) ->> tg_argv[2])::timestamptz;
        if later <= made then
          raise exception '%', tg_argv[3] using errcode = '23514';
        end if;
        return new;
      end $$;
`;
}
