import { NextRequest, NextResponse } from "next/server";
import {
  applyCorsHeaders,
  corsPreflightResponse,
} from "@/lib/cors";

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    const preflight = corsPreflightResponse(origin);
    if (preflight) return preflight;
    return new NextResponse(null, { status: 204 });
  }

  const response = NextResponse.next();
  return applyCorsHeaders(response, origin) as NextResponse;
}

export const config = {
  matcher: "/api/:path*",
};

// import { NextRequest, NextResponse } from "next/server";
// import {
//   applyCorsHeaders,
//   corsPreflightResponse,
// } from "@/lib/cors";

// export function middleware(req: NextRequest) {
//   const url = req.nextUrl;
//   const origin = req.headers.get("origin");

//   // ✅ CORS — handle API routes first (don't touch these)
//   if (req.nextUrl.pathname.startsWith('/api')) {
//     if (req.method === "OPTIONS") {
//       const preflight = corsPreflightResponse(origin);
//       if (preflight) return preflight;
//       return new NextResponse(null, { status: 204 });
//     }
//     const response = NextResponse.next();
//     return applyCorsHeaders(response, origin) as NextResponse;
//   }

//   // ✅ Under Construction logic — only for non-API routes
//   if (url.searchParams.get('secret') === 'ecet2027') {
//     const response = NextResponse.next()
//     response.cookies.set('preview', 'true', { maxAge: 60 * 60 * 24 })
//     return response
//   }

//   if (req.cookies.get('preview')?.value === 'true') {
//     return NextResponse.next()
//   }

//   if (url.pathname !== '/construction') {
//     return NextResponse.redirect(new URL('/construction', req.url))
//   }
// }

// export const config = {
//   matcher: '/((?!_next/static|_next/image|favicon.ico).*)',
// };