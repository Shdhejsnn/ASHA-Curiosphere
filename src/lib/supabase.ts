import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env"
  );
}

// Browser-safe client. The publishable key is meant to be public; access is
// controlled by row level security in the database.
export const supabase = createClient(url, publishableKey);

// PostgREST error code when a table does not exist yet (migrations not applied).
export const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);
