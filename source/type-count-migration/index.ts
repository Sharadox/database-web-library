import { checkIdentifier } from "@sharadox/database-web-library/identifier";

/**
 * The SQL that creates (or replaces) `<schema>.type_count_check()`, for a migration: the constraint trigger function
 * behind `createTypeCheck`, which counts a thing's rows among its type tables and refuses, with error code `23514`
 * (`<thing> has <count> type rows (<rule>)`), a count its rule doesn't allow. Its arguments: the rule
 * (`exactly-one`, `at-least-one` or `at-most-one`), the thing's table, the column naming the thing in its type
 * tables, then those tables. It pins its search path to `schema`. For `account`, the text is the account system's own
 * function, word for word.
 *
 * @example
 * const migration = { name: "0001-schema", sql: `create schema platform; ${typeCountMigration("platform")}` };
 */
export function typeCountMigration(schema: string): string {
  checkIdentifier(schema, "schema");
  return `
      create or replace function ${schema}.type_count_check() returns trigger
      language plpgsql set search_path = ${schema} as $$
      declare
        rule text := tg_argv[0];
        thing text := tg_argv[1];
        link text := tg_argv[2];
        candidates uuid[] := array[]::uuid[];
        candidate uuid;
        present boolean;
        counted integer;
        total integer;
        position integer;
      begin
        if tg_table_name = thing then
          candidates := array[(to_jsonb(new) ->> 'id')::uuid];
        else
          if tg_op <> 'INSERT' then candidates := candidates || (to_jsonb(old) ->> link)::uuid; end if;
          if tg_op <> 'DELETE' then candidates := candidates || (to_jsonb(new) ->> link)::uuid; end if;
        end if;
        foreach candidate in array candidates loop
          execute format('select exists (select 1 from %I where id = $1)', thing) into present using candidate;
          continue when not present;
          total := 0;
          for position in 3 .. tg_nargs - 1 loop
            execute format('select count(*) from %I where %I = $1', tg_argv[position], link) into counted using candidate;
            total := total + counted;
          end loop;
          if (rule = 'exactly-one' and total <> 1) or (rule = 'at-least-one' and total < 1)
            or (rule = 'at-most-one' and total > 1) then
            raise exception '% has % type rows (%)', thing, total, rule using errcode = '23514';
          end if;
        end loop;
        return null;
      end $$;
`;
}
