CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY,
  event_id VARCHAR(128) NOT NULL UNIQUE,
  event_type VARCHAR(80) NOT NULL,
  session_id VARCHAR(120) NOT NULL,
  user_id VARCHAR(120),
  page_path TEXT NOT NULL,
  referrer TEXT,
  utm_source VARCHAR(120),
  utm_medium VARCHAR(120),
  utm_campaign VARCHAR(160),
  utm_term VARCHAR(160),
  utm_content VARCHAR(160),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  traffic_type VARCHAR(32),
  is_paid BOOLEAN
);

CREATE INDEX IF NOT EXISTS idx_events_event_type_created_at ON events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_session_id_created_at ON events (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_page_path_created_at ON events (page_path, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_utm_campaign_created_at ON events (utm_campaign, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_traffic_type_created_at ON events (traffic_type, created_at DESC);
