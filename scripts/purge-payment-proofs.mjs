import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });
const databaseUrl = process.env.DATABASE_URL;
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!databaseUrl || !supabaseUrl || !serviceKey) throw new Error("DATABASE_URL, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY are required.");

const sql = neon(databaseUrl);
const storage = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(process.env.SUPABASE_PAYMENT_BUCKET || "payment-proofs");
const cutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
const rows = await sql`SELECT id, screenshot_path FROM payments WHERE status IN ('approved', 'revoked') AND COALESCE(created_at, submitted_at) < ${cutoff} AND screenshot_path IS NOT NULL`;

let removed = 0;
for (let offset = 0; offset < rows.length; offset += 100) {
  const batch = rows.slice(offset, offset + 100);
  const paths = batch.map((row) => row.screenshot_path);
  const { error } = await storage.remove(paths);
  if (error) throw new Error("Failed to remove a payment-proof batch; metadata was preserved for retry.");
  const ids = batch.map((row) => row.id);
  await sql`UPDATE payments SET screenshot_path = NULL, screenshot_bytes = NULL WHERE id = ANY(${ids}::int[])`;
  removed += batch.length;
}
process.stdout.write(`Purged ${removed} payment proofs older than 180 days.\n`);
