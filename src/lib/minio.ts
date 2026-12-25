import { Client } from "minio";
import type internal from "node:stream";
import fs from "node:fs";
import path from "node:path";

let _client: Client | null = null;

function getClient(): Client {
  if (_client) return _client;
  _client = new Client({
    endPoint: process.env.MINIO_ENDPOINT || "127.0.0.1",
    port: parseInt(process.env.MINIO_PORT || "9000", 10),
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY || "minioadmin",
    secretKey: process.env.MINIO_SECRET_KEY || "minioadmin",
  });
  return _client;
}

export function getBucket(): string {
  return process.env.MINIO_BUCKET || "wedding-media";
}

export async function ensureBucket(): Promise<void> {
  const client = getClient();
  const bucket = getBucket();
  const exists = await client.bucketExists(bucket).catch(() => false);
  if (!exists) {
    await client.makeBucket(bucket, "");
  }
}

export async function uploadObject(
  objectKey: string,
  buffer: Buffer,
  mime: string,
): Promise<void> {
  const client = getClient();
  await ensureBucket();
  await client.putObject(getBucket(), objectKey, buffer, buffer.length, {
    "Content-Type": mime || "application/octet-stream",
  });
}

export async function uploadObjectStream(
  objectKey: string,
  stream: fs.ReadStream,
  size: number,
  mime: string,
): Promise<void> {
  const client = getClient();
  await ensureBucket();
  await client.putObject(getBucket(), objectKey, stream, size, {
    "Content-Type": mime || "application/octet-stream",
  });
}

export function getUploadTempDir(): string {
  const dir = process.env.TMPDIR || path.join(process.cwd(), "data", "tmp");
  return dir;
}

export function getChunkTempPath(sid: string): string {
  return path.join(getUploadTempDir(), `upload-${sid}.part`);
}

export async function getObjectStream(objectKey: string): Promise<internal.Readable> {
  const client = getClient();
  return client.getObject(getBucket(), objectKey);
}

export async function getPartialObject(
  objectKey: string,
  offset: number,
  length: number,
): Promise<internal.Readable> {
  const client = getClient();
  return client.getPartialObject(getBucket(), objectKey, offset, length);
}

export async function getObjectStat(objectKey: string) {
  const client = getClient();
  return client.statObject(getBucket(), objectKey);
}

export async function removeObject(objectKey: string): Promise<void> {
  const client = getClient();
  await client.removeObject(getBucket(), objectKey);
}

export async function removeObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const client = getClient();
  await client.removeObjects(getBucket(), keys);
}

export function objectKeyFor(groupId: string, filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 120) || "file";
  return `groups/${groupId}/${Date.now()}-${safe}`;
}
