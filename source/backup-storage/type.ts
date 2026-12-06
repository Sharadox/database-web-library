/** Where backups are kept (an S3 bucket with Object Lock, or memory in tests). Nothing can be deleted through it. */
export interface BackupStorage {
  put(name: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(name: string): Promise<Uint8Array>;
  /** The names under `prefix`, in name order (which is time order for backups). */
  list(prefix: string): Promise<string[]>;
}

export interface BackupStorageOptions {
  bucket: string;
  region: string;
  /** The backups' folder in the bucket (`index/database/backup`). */
  prefix: string;
  /** How many days each file stays locked (compliance mode) from the moment it's stored. */
  retentionDays: number;
  /** Short-lived AWS credentials (from the job's own identity, never a stored key). */
  credentials: import("@aws-sdk/client-s3").S3ClientConfig["credentials"];
  /** The clock, in milliseconds (tests). */
  now?: () => number;
}
