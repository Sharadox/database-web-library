/** How many rows a thing has among its type tables: one, one or more, or none or one. */
export type TypeCountRule = "exactly-one" | "at-least-one" | "at-most-one";

/** How `createTypeCheck` names what it creates. */
export interface CreateTypeCheckOptions {
  /** The column naming the thing in its type tables: `<table>_id` by default. */
  column?: string;
  /** The name of the trigger on the thing itself: `<table>_type` by default (give one when a thing has two checks). */
  name?: string;
}
