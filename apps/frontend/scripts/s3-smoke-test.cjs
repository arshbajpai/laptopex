const fs = require("fs");
const path = require("path");
const { DeleteObjectCommand, PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

function loadEnvFromFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const idx = trimmed.indexOf("=");
    if (idx === -1) {
      continue;
    }

    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is missing`);
  }
  return value;
}

function normalizePrefix(...parts) {
  return parts
    .filter(Boolean)
    .map((part) => part.toString().replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
}

async function main() {
  loadEnvFromFile(path.join(process.cwd(), ".env.local"));

  const bucket = getRequiredEnv("S3_BUCKET");
  const endpoint = getRequiredEnv("S3_ENDPOINT");
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = getRequiredEnv("S3_ACCESS_KEY");
  const secretAccessKey = getRequiredEnv("S3_SECRET_KEY");
  const basePath = process.env.S3_BASE_PATH || "";

  const key = `${normalizePrefix(basePath, "laptopex", "smoke-tests")}/test-${Date.now()}.txt`;
  const payload = Buffer.from(`LaptopEx S3 smoke test ${new Date().toISOString()}`, "utf8");

  const client = new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
  });

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: payload,
      ContentType: "text/plain",
    }),
  );
  console.log(`UPLOAD_OK ${key}`);

  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
  console.log(`DELETE_OK ${key}`);
}

main().catch((error) => {
  console.error(`S3_TEST_FAILED ${error.message}`);
  process.exit(1);
});
