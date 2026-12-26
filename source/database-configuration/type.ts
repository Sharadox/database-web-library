/** How to reach the database. */
export interface DatabaseConfiguration {
  /** `postgresql://…` (Neon gives it with `?sslmode=require`). A secret: it holds the password. */
  connectionString: string;
  /**
   * The application's own schema, which every connection looks in first (then `public`, where a new database's first
   * migration starts): `index` for a main site (the default), the product's name for an application (`account`).
   * Plain lowercase letters, digits and underscores.
   */
  schema?: string;
}
