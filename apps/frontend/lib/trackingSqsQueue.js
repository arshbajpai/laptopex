import { SQSClient, SendMessageBatchCommand } from "@aws-sdk/client-sqs";

let sqsClient = null;

function getSqsClient() {
  if (sqsClient) {
    return sqsClient;
  }

  const region = process.env.AWS_REGION || process.env.S3_REGION || "ap-south-1";
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_KEY;
  const endpoint = process.env.AWS_SQS_ENDPOINT || undefined;

  sqsClient = new SQSClient({
    region,
    endpoint,
    credentials:
      accessKeyId && secretAccessKey
        ? {
            accessKeyId,
            secretAccessKey,
          }
        : undefined,
  });

  return sqsClient;
}

function getQueueUrl() {
  const queueUrl = String(process.env.TRACKING_SQS_QUEUE_URL || "").trim();
  if (!queueUrl) {
    throw new Error("TRACKING_SQS_QUEUE_URL is not configured.");
  }
  return queueUrl;
}

function chunkArray(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function buildBatchEntries(events = []) {
  return events.map((event, index) => ({
    Id: `${String(event?.eventId || `evt-${Date.now()}-${index}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 75) || `msg-${index}`}-${index}`,
    MessageBody: JSON.stringify(event),
  }));
}

export async function enqueueTrackingEvents(events = []) {
  if (!Array.isArray(events) || events.length === 0) {
    return {
      queuedCount: 0,
      failedCount: 0,
    };
  }

  const client = getSqsClient();
  const queueUrl = getQueueUrl();
  let queuedCount = 0;
  let failedCount = 0;
  const failures = [];

  const chunks = chunkArray(events, 10);
  for (const chunk of chunks) {
    const command = new SendMessageBatchCommand({
      QueueUrl: queueUrl,
      Entries: buildBatchEntries(chunk),
    });
    const response = await client.send(command);

    queuedCount += Array.isArray(response?.Successful) ? response.Successful.length : 0;
    failedCount += Array.isArray(response?.Failed) ? response.Failed.length : 0;
    if (Array.isArray(response?.Failed) && response.Failed.length > 0) {
      failures.push(...response.Failed.map((item) => item?.Message || item?.Code || "SQS enqueue failed"));
    }
  }

  return {
    queuedCount,
    failedCount,
    failures,
  };
}

