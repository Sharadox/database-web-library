/** What `auditMigration` writes the audit functions for. */
export interface AuditMigrationOptions {
  /** The schema the functions go in, and that they look for tables in (`platform`). */
  schema: string;
  /**
   * The table of who acts, that `created_by` and `last_updated_by` reference (`ON DELETE SET NULL`): unqualified
   * means inside `schema` (`application_account` in the account system's own), otherwise with its schema
   * (`account.application_account` from any other).
   */
  actorTable: string;
  /** The transaction setting naming who acts (the id of a row of `actorTable`): `<schema>.actor` by default. */
  actorSetting?: string;
}
