# Queue-Based Event Tracking (SQS + Worker)

This project now includes a scalable tracking pipeline:

1. Frontend batches events and sends to `POST /api/track`.
2. API validates payload and enqueues messages to SQS.
3. Worker (`npm run worker:track-events`) consumes SQS and writes to Postgres.

## Required Environment Variables

```env
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
TRACKING_SQS_QUEUE_URL=https://sqs.ap-south-1.amazonaws.com/123456789012/laptopex-tracking-events
TRACKING_DATABASE_URL=postgresql://user:password@localhost:5432/laptopex_tracking
TRACKING_WORKER_BATCH_SIZE=10
TRACKING_WORKER_WAIT_SECONDS=20
TRACKING_MAX_RECEIVE_COUNT=5
```

## Database Setup

Run:

```bash
psql "$TRACKING_DATABASE_URL" -f scripts/sql/create_tracking_events.sql
```

## Start Worker

```bash
npm run worker:track-events
```

## SQS DLQ Recommendation

Configure queue redrive policy:

- `maxReceiveCount`: `5` (match `TRACKING_MAX_RECEIVE_COUNT`)
- Dead-letter queue: `laptopex-tracking-events-dlq`

## Notes

- API returns `202` and never writes to DB.
- Deduplication is guaranteed by `events.event_id` unique constraint.
- SQS worker retries with exponential backoff using SQS visibility timeout.
