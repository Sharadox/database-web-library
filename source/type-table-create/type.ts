/** How `createTypeTable` names the column. */
export interface CreateTypeTableOptions {
  /** The column naming the thing: `<thing>_id` by default; required when the thing is in another schema. */
  column?: string;
}
