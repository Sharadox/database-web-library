/** How `checkIdentifier` reads a name. */
export interface CheckIdentifierOptions {
  /**
   * `true`: the name may carry its schema (`account.access`); `"always"`: it must (`platform.actor`, a setting's
   * name); `false` (the default): a plain name only.
   */
  qualified?: boolean | "always";
}
