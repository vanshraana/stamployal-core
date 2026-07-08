-- Migration: create pending_shops table for OTP-gated registration
-- Run this once in the Supabase SQL editor or via the Supabase CLI.

CREATE TABLE IF NOT EXISTS pending_shops (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  shop_name       TEXT NOT NULL,
  reward_threshold INT NOT NULL DEFAULT 5,
  reward_description TEXT NOT NULL DEFAULT 'Free item on us!',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-delete rows older than 15 minutes so stale registrations don't linger.
-- Requires pg_cron extension (available on Supabase Pro).
-- If you are on the free tier, skip this and let the app handle cleanup.
--
-- SELECT cron.schedule(
--   'cleanup-pending-shops',
--   '*/5 * * * *',
--   $$DELETE FROM pending_shops WHERE created_at < NOW() - INTERVAL '15 minutes'$$
-- );

-- Row Level Security: disable public access — only the service role can write.
ALTER TABLE pending_shops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only"
  ON pending_shops
  FOR ALL
  USING (false)   -- blocks all anon/authenticated reads
  WITH CHECK (false);  -- blocks all anon/authenticated writes
