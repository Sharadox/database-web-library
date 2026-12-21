/** A time that must come after the creation of the row it hangs on. */
export interface CreateAfterCreatedCheckOptions {
  /** The table with the time (`quotation_expiry`). */
  table: string;
  /** Its column naming the row it hangs on (`quotation_id`). */
  column: string;
  /** That row's table, with its schema when another (`quotation`, `account.access`); it has `created_at`. */
  parentTable: string;
  /** The time column (`expires_at`). */
  timeColumn: string;
  /** The error's message: `<timeColumn> comes after the <parentTable> is created` by default. */
  message?: string;
  /** The trigger's name: `<table>_after_created` by default. */
  name?: string;
}
