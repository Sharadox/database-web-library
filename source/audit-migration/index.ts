import type { AuditMigrationOptions } from "@sharadox/database-web-library/audit-migration/type";
import { checkIdentifier } from "@sharadox/database-web-library/identifier";

/**
 * The SQL that creates (or replaces) a schema's audit functions, for a migration:
 *
 * - `<schema>.audit_row()`, the trigger keeping `created_at`, `created_by`, `last_updated_at` and `last_updated_by`:
 *   an insert sets who made the row (the actor, unless given) and leaves the last change empty; an update sets the
 *   last change to now and the actor and never changes the creation; a change of nothing but the two `_by` columns
 *   (an actor that went) is no update;
 * - `<schema>.audit_columns(target text)`, which gives a table of the schema those four columns (an existing
 *   `created_at` stays; otherwise one is added, filled from the rows' UUIDv7 ids) and the `audit` trigger.
 *
 * Who acts is the transaction setting `actorSetting` (`set_config('<schema>.actor', id, true)`); none means a system
 * job (null). Both functions pin their search path to `schema`. For `account` with the actor table
 * `application_account`, the text is the account system's own functions, word for word.
 *
 * @example
 * const migration = {
 *   name: "0001-schema",
 *   sql: `create schema platform;
 *     ${auditMigration({ schema: "platform", actorTable: "account.application_account" })}
 *     create table platform.job (id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7));
 *     select platform.audit_columns('job');`,
 * };
 */
export function auditMigration({
  schema,
  actorTable,
  actorSetting = `${schema}.actor`,
}: AuditMigrationOptions): string {
  checkIdentifier(schema, "schema");
  checkIdentifier(actorTable, "table", { qualified: true });
  checkIdentifier(actorSetting, "setting", { qualified: "always" });
  return `
      create or replace function ${schema}.audit_row() returns trigger
      language plpgsql set search_path = ${schema} as $$
      declare actor uuid := nullif(current_setting('${actorSetting}', true), '')::uuid;
      begin
        if tg_op = 'INSERT' then
          new.created_by := coalesce(new.created_by, actor);
          new.last_updated_at := null;
          new.last_updated_by := null;
          return new;
        end if;
        -- Nothing changed but who made or changed it (an Application Account that went): not an update of the row.
        if (to_jsonb(new) - array['created_by', 'last_updated_by']) = (to_jsonb(old) - array['created_by', 'last_updated_by']) then
          return new;
        end if;
        new.created_at := old.created_at;
        new.created_by := old.created_by;
        new.last_updated_at := now();
        new.last_updated_by := actor;
        return new;
      end $$;
      create or replace function ${schema}.audit_columns(target text) returns void
      language plpgsql set search_path = ${schema} as $$
      begin
        -- Filling the new columns changes nothing the table's own triggers check.
        execute format('alter table %I disable trigger user', target);
        if not exists (select 1 from information_schema.columns
          where table_schema = current_schema() and table_name = target and column_name = 'created_at') then
          execute format('alter table %I add column created_at timestamptz not null default now()', target);
          execute format('update %I set created_at = uuid_extract_timestamp(id)', target);
        end if;
        execute format('alter table %I alter column created_at set default now(),
          add column created_by uuid constraint %I references ${actorTable} (id) on delete set null,
          add column last_updated_at timestamptz,
          add column last_updated_by uuid constraint %I references ${actorTable} (id) on delete set null',
          target, target || '_created_by_fkey', target || '_last_updated_by_fkey');
        execute format('alter table %I enable trigger user', target);
        execute format('create trigger audit before insert or update on %I for each row execute function audit_row()', target);
      end $$;
`;
}
