# Verification report — learning paths phase 7

Date: 2026-12-04
Branch: `plus`
Revisions reviewed: Plus UI follow-up and platform-hardening changes on `plus`.

This is a local verification snapshot, not a completed release sign-off. No staging Firebase, Neon, Supabase, or deployed app was configured or exercised. No production requests or database writes were made.

## Section 2.1 — local commands

| Check | Result | Evidence |
|---|---|---|
| TypeScript | PASS | `npx tsc --noEmit --incremental false` exited 0. |
| Unit tests | PASS | `npm run test:unit`: 4 files, 60 tests passed. |
| Config syntax | PASS | `node --check next.config.mjs` exited 0. |
| Whitespace check | PASS | `git diff --check` reported no whitespace errors. |
| Lint | BLOCKED | `npm run lint` opened Next.js's interactive ESLint setup because the repo has no ESLint config; no lint result was produced. |
| Production build | BLOCKED BY FILESYSTEM | `npm run build` compiled the app, then Next failed writing `.next/cache/.tsbuildinfo` with `EPERM`. The sandbox also denied removing that generated cache file for a retry. |
| Production dependency audit | BLOCKED BY NETWORK | `npm audit --omit=dev` could not reach `registry.npmjs.org`; npm also could not write its log under the user npm cache. No audit result was produced. |

## Section 2.2 — static invariants

| Check | Result | Evidence |
|---|---|---|
| Client-supplied plan reads | PASS | Search found only admin request fields; non-admin API matches were empty. |
| Client-supplied payment amount, email, plan, UTR, category | PASS | Search in `src/app/api/payments` returned no matches. |
| Legacy UPI/QR/Cloudinary upload configuration | PASS | Search for `NEXT_PUBLIC_UPI`, `qrserver`, `CLOUDINARY`, and `upload_preset` under `src` returned no matches. |
| UTR handling in pricing/payment flows | PASS | Search returned no matches. |
| Payment writes to plan/trial or `activatePlan` calls | PASS | Search in grants, payment, and admin-payment API paths returned no matches. |
| OCR console logging | PASS | Search in `src/lib/ocr` returned no matches. |
| Browser writes to plan/trial/progress/streak | PASS | Search returned no matches. |
| Supabase service role key location | PASS | Only `src/lib/payment-storage.ts` contains `SUPABASE_SERVICE_ROLE_KEY`. |
| Quiz answer exposure | PASS (static) | `correctOption`/`correct_option` under the learning-path API appeared only in `quiz/submit/route.ts`. |
| `dangerouslySetInnerHTML` review | PASS (static review) | Learning path HTML comes from server-side `renderLearningMarkdown`; info markdown uses the existing sanitizer; remaining layout/page usages serialize JSON-LD. |
| Color-token files and added color literals | PASS | Diff from `pre-plus-release` showed no color-token-file changes and no added hex/rgb/hsl color literals. |
| Referral and `activatePlan` | PASS | No referral API diff from `pre-plus-release`. The `firebase-admin.ts` diff is limited to the optional `checkRevoked` argument on `verifyIdToken` and the final newline; `activatePlan` is unchanged. |

## Section 9 — implemented locally, deployment verification pending

- Added the documented security headers and a `Content-Security-Policy-Report-Only` policy in `next.config.mjs`.
- Restricted sample-preview and localhost CORS origins to non-production environments while retaining the Firebase admin and production app origins.
- `next.config.mjs` parses successfully. Response headers, CSP reports, Firebase sign-in, analytics, and CORS behavior still need verification in a deployed staging environment.

## Sections 3–8 — staging checks not run

Database queries and migration checks, Firebase Rules Playground/emulator tests, functional/API matrices, answer-leak replay and IDOR requests, concurrency tests, visual/mobile review, and the two-mode regression checklist require the separate staging resources and test accounts described in `scripts/plusplans/04-verification-security-and-release.md`. Those checks remain **NOT RUN**; this report does not mark them passed.
