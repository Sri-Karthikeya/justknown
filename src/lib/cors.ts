/** Cross-origin access for Firebase-hosted admin panel → Vercel API routes */

export const ADMIN_PANEL_ORIGINS = [
  "https://justknown-13120.web.app",
  "https://justknown-13120.firebaseapp.com",
] as const;

export const PRODUCTION_APP_ORIGINS = [
  "https://justknown.vercel.app",
] as const;

export const DEVELOPMENT_APP_ORIGINS = [
  "https://samplejustknown.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
] as const;

function extraOrigins(): string[] {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return fromEnv ? [fromEnv.replace(/\/$/, "")] : [];
}

export function getAllowedOrigins(): string[] {
  const isProduction = process.env.NODE_ENV === "production";
  const developmentOrigins = isProduction ? [] : DEVELOPMENT_APP_ORIGINS;
  const configuredOrigins = extraOrigins().filter((origin) =>
    !isProduction || PRODUCTION_APP_ORIGINS.includes(origin as (typeof PRODUCTION_APP_ORIGINS)[number])
  );
  const all = [...ADMIN_PANEL_ORIGINS, ...PRODUCTION_APP_ORIGINS, ...developmentOrigins, ...configuredOrigins];
  return [...new Set(all)];
}

export function resolveCorsOrigin(requestOrigin: string | null): string | null {
  if (!requestOrigin) return null;
  return getAllowedOrigins().includes(requestOrigin) ? requestOrigin : null;
}

export const CORS_METHODS = "GET, POST, PATCH, PUT, DELETE, OPTIONS";
export const CORS_HEADERS =
  "Content-Type, x-admin-secret, Authorization, X-Requested-With";

export function applyCorsHeaders(
  response: Response,
  requestOrigin: string | null
): Response {
  const allowOrigin = resolveCorsOrigin(requestOrigin);
  if (!allowOrigin) return response;

  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", allowOrigin);
  headers.set("Access-Control-Allow-Methods", CORS_METHODS);
  headers.set("Access-Control-Allow-Headers", CORS_HEADERS);
  headers.set("Vary", "Origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function corsPreflightResponse(requestOrigin: string | null): Response | null {
  const allowOrigin = resolveCorsOrigin(requestOrigin);
  if (!allowOrigin) return null;

  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": allowOrigin,
      "Access-Control-Allow-Methods": CORS_METHODS,
      "Access-Control-Allow-Headers": CORS_HEADERS,
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    },
  });
}
