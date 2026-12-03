# Payment review runbook

## Storage setup

Create a Supabase Storage bucket named `payment-proofs` with **Public access off**, a 1 MB object limit, and `image/webp` as the allowed MIME type. Do not add policies for `anon` or `authenticated`. Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_PAYMENT_BUCKET` as server-only deployment variables; never add a `NEXT_PUBLIC_` storage key.

## Daily review

1. Open the `urgent_review` queue first.
2. Compare each proof with the bank app and confirm the amount and approximate time.
3. Approve only after the money is visible in the bank. Revoke with a reason when it is not.
4. Check the returned entitlements after a revoke to confirm any referral, trial, or other payment access remains.

## Weekly review

Export bank credits and match them against `under_review` records. Approve matching payments and revoke records for which no payment arrived.

## UPI settings

After changing the UPI ID or payee, check the active payment settings and make a small test payment. Existing sessions keep the UPI ID shown when they were created.

## Suspected admin compromise

Remove the Firebase admin claim, rotate `ADMIN_SECRET`, disable `payment_settings.is_active`, and review `admin_logs`.

## Retention

Run `node scripts/purge-payment-proofs.mjs` quarterly. It deletes proof objects older than 180 days only for `approved` and `revoked` payments, then clears their stored object path. If storage removal fails, the script stops without clearing metadata so the batch can be retried.

## Before launch

Verify the private Supabase `payment-proofs` bucket, service-role environment variables, OCR model and Vercel runtime limits. Test QR scan and prefilled amount with Google Pay, PhonePe, Paytm, and BHIM using real staging payments.
