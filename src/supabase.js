import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (copy .env.example to .env.local)')
}

// The publishable key is safe to ship to the browser: what it can do is limited by RLS + grants.
export const supabase = createClient(url, key)
