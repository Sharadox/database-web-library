import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { BackupStorage, BackupStorageOptions } from "@sharadox/database-web-library/backup-storage/type";

/**
 * Backups in the application's S3 bucket, under its backup folder. Each file is stored with Object Lock in compliance
 * mode for `retentionDays`, so nobody, not even the account's owner, can delete or change it before then (the
 * bucket must have Object Lock enabled; no default retention is needed): this storage only writes, reads and lists.
 *
 * @example
 * const storage = createBackupStorage({
 *   bucket: "luis-pires-decor-web-application",
 *   region: "us-east-1",
 *   prefix: "index/database/backup",
 *   retentionDays: 35,
 *   credentials,
 * });
 */
export function createBackupStorage({
  bucket,
  region,
  prefix,
  retentionDays,
  credentials,
  now = Date.now,
}: BackupStorageOptions): BackupStorage {
  const client = new S3Client({ region, credentials });
  const at = (name: string) => `${prefix}/${name}`;
  return {
    put: async (name, bytes, contentType) => {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: at(name),
          Body: bytes,
          ContentType: contentType,
          ObjectLockMode: "COMPLIANCE",
          ObjectLockRetainUntilDate: new Date(now() + retentionDays * 86_400_000),
        }),
      );
    },
    get: async (name) => {
      const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: at(name) }));
      return object.Body!.transformToByteArray();
    },
    list: async (start) => {
      const listing = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: at(start) }));
      return (listing.Contents ?? []).map(({ Key }) => Key!.slice(prefix.length + 1)).sort();
    },
  };
}
