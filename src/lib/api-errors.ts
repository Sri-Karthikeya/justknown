import { NextResponse } from "next/server";

export const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
} as const;

export type ApiCode =
  | "unauthorized"
  | "forbidden"
  | "email_not_verified"
  | "plus_required"
  | "trial_used"
  | "already_plus"
  | "trial_disabled"
  | "plan_unavailable"
  | "rate_limited"
  | "invalid_input"
  | "not_found"
  | "conflict"
  | "payments_unavailable"
  | "try_again"
  | "server_error";

export function apiError(
  status: number,
  code: ApiCode,
  message: string,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(
    { error: message, code },
    { status, headers: { ...NO_STORE, ...headers } }
  );
}

export function apiOk<T>(body: T, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}
