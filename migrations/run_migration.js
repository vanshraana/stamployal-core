/**
 * Run this once: creates the pending_shops table in Supabase.
 * Usage: node migrations/run_migration.js
 */
require('dotenv').config({ path: '../.env' });
const supabase = require('../supabaseClient');

async function run() {
  console.log('Checking pending_shops table...');

  // Check if it already exists
  const { error: checkErr } = await supabase
    .from('pending_shops')
    .select('id')
    .limit(1);

  if (!checkErr) {
    console.log('✅  pending_shops table already exists.');
    return;
  }

  if (!checkErr.message.includes('does not exist') && !checkErr.code === '42P01') {
    // Unexpected error
    console.error('Unexpected DB error:', checkErr.message);
    return;
  }

  console.log('Table does not exist — creating via Supabase management API...');
  console.log('');
  console.log('──────────────────────────────────────────────────────────────');
  console.log('ACTION REQUIRED: Please run this SQL in your Supabase dashboard:');
  console.log('https://supabase.com/dashboard/project/yctyhewkobagkkhgkqgx/sql');
  console.log('──────────────────────────────────────────────────────────────');
  console.log('');
  console.log(`
CREATE TABLE IF NOT EXISTS pending_shops (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email              TEXT NOT NULL UNIQUE,
  password_hash      TEXT NOT NULL,
  shop_name          TEXT NOT NULL,
  reward_threshold   INT NOT NULL DEFAULT 5,
  reward_description TEXT NOT NULL DEFAULT 'Free item on us!',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lock it down — only service role can access via backend
ALTER TABLE pending_shops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only" ON pending_shops
  FOR ALL USING (false) WITH CHECK (false);
  `);
}

run();
