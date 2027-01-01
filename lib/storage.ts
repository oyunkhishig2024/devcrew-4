import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

let client: S3Client | undefined;

function storage() {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error("S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set in .env");
  }
  client ??= new S3Client({
    region: S3_REGION || "auto",
    endpoint: S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(S3_ENDPOINT),
    credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
  });
  return { client, Bucket: S3_BUCKET };
}

export async function putObject(Key: string, Body: Uint8Array, ContentType: string) {
  const { client, Bucket } = storage();
  await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
}

export async function getObject(Key: string) {
  const { client, Bucket } = storage();
  const { Body, ContentType } = await client.send(new GetObjectCommand({ Bucket, Key }));
  if (!Body) throw new Error("Stored object is empty.");
  return { bytes: await Body.transformToByteArray(), contentType: ContentType };
}

export async function deleteObject(Key: string) {
  const { client, Bucket } = storage();
  await client.send(new DeleteObjectCommand({ Bucket, Key }));
}
