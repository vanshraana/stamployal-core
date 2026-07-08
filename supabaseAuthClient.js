const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Error: SUPABASE_URL and SUPABASE_ANON_KEY are required in .env');
  process.exit(1);
}

/**
 * Auth client — uses the anon (public) key.
 * Must be used for all supabase.auth.* operations
 * (signInWithOtp, verifyOtp, signInWithPassword, etc.)
 * because Supabase Auth email triggers only fire correctly
 * when called with the anon key, not the service role key.
 */
const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

module.exports = supabaseAuth;
