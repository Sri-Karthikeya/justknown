import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export function isPaymentStorageConfigured(): boolean {
  return !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}

function getStorage() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!isPaymentStorageConfigured() || !url || !key) throw new Error("payment storage is not configured");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client.storage.from(process.env.SUPABASE_PAYMENT_BUCKET || "payment-proofs");
}

export async function saveProof(paymentId: number, webp: Buffer): Promise<string> {
  const date = new Date();
  const path = `proofs/${date.getUTCFullYear()}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${paymentId}-${randomUUID()}.webp`;
  const { error } = await getStorage().upload(path, webp, { contentType: "image/webp", upsert: false });
  if (error) throw new Error("upload");
  return path;
}

export async function signedProofUrl(path: string, seconds = 300): Promise<string> {
  if (!path.startsWith("proofs/") || path.includes("..")) throw new Error("invalid proof path");
  const { data, error } = await getStorage().createSignedUrl(path, seconds);
  if (error || !data?.signedUrl) throw new Error("sign");
  return data.signedUrl;
}

export async function deleteProof(path: string): Promise<void> {
  try { await getStorage().remove([path]); } catch { /* best-effort cleanup */ }
}
