import { createClient } from "@supabase/supabase-js";

// Supabase v2.106 resolves the Schema generic to `never` when the client is
// typed indirectly, causing insert() to reject all objects. Returning `any`
// here is intentional — type safety lives at the function-signature layer
// (persistExtraction, extractRingLight, etc.).
//
// For full column-level types, replace types.ts with:
//   npx supabase gen types typescript --project-id <your-project-id>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getDb(): any {
  if (_client) return _client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) throw new Error("SUPABASE_URL is not set");
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");

  _client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return _client;
}
