import { randomBytes } from "crypto";
import { extname } from "path";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

let s3ClientInstance = null;

function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getConfig() {
  const bucket = getRequiredEnv("S3_BUCKET");
  const endpoint = getRequiredEnv("S3_ENDPOINT");
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = getRequiredEnv("S3_ACCESS_KEY");
  const secretAccessKey = getRequiredEnv("S3_SECRET_KEY");
  const basePath = process.env.S3_BASE_PATH || "";

  return {
    bucket,
    endpoint,
    region,
    basePath,
    credentials: { accessKeyId, secretAccessKey },
  };
}

function getS3Client() {
  if (s3ClientInstance) {
    return s3ClientInstance;
  }

  const config = getConfig();
  s3ClientInstance = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: config.credentials,
  });

  return s3ClientInstance;
}

function sanitizePathSegment(value) {
  return value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function buildPrefix() {
  const { basePath } = getConfig();
  const normalizedBase = sanitizePathSegment(basePath || "");
  return normalizedBase ? `${normalizedBase}/laptopex` : "laptopex";
}

export function buildS3Key(fileName = "file.bin", folder = "uploads") {
  const extension = extname(fileName).toLowerCase();
  const folderPath = sanitizePathSegment(folder || "uploads");
  const randomId = randomBytes(6).toString("hex");
  const uniqueName = `${Date.now()}-${randomId}${extension || ".bin"}`;

  return `${buildPrefix()}/${folderPath}/${uniqueName}`;
}

export async function uploadBufferToS3({
  buffer,
  contentType = "application/octet-stream",
  fileName = "file.bin",
  folder = "uploads",
}) {
  if (!buffer) {
    throw new Error("buffer is required for S3 upload.");
  }

  const config = getConfig();
  const s3Client = getS3Client();
  const key = buildS3Key(fileName, folder);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );

  return {
    bucket: config.bucket,
    key,
    url: `${config.endpoint.replace(/\/+$/, "")}/${config.bucket}/${key}`,
  };
}

export async function replaceBufferAtS3Key({
  key,
  buffer,
  contentType = "application/octet-stream",
}) {
  if (!key || typeof key !== "string") {
    throw new Error("valid key is required for S3 replace.");
  }

  if (!buffer) {
    throw new Error("buffer is required for S3 replace.");
  }

  const config = getConfig();
  const s3Client = getS3Client();

  await s3Client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );

  return {
    bucket: config.bucket,
    key,
    url: `${config.endpoint.replace(/\/+$/, "")}/${config.bucket}/${key}`,
  };
}

export async function deleteFromS3(key) {
  if (!key || typeof key !== "string") {
    throw new Error("valid key is required for S3 delete.");
  }

  const config = getConfig();
  const s3Client = getS3Client();

  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: key,
    }),
  );

  return { success: true };
}
