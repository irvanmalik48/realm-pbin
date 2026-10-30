import { type NextRequest, NextResponse } from "next/server";

const CLI_HELP_TEXT = `========================================================================
   Realm Pastebin - High-Performance Minimalist Code Sharing Service
========================================================================

USAGE (CLI / Terminal):
  # Pipe stdin directly:
  cat main.go | curl -s -F "c=@-" https://paste.domain/
  
  # Upload a local file:
  curl -s -F "c=@file.txt" https://paste.domain/
  curl -s --data-binary @file.txt https://paste.domain/api/v1/pastes

OPTIONS:
  -F "title=My Code"     Custom title for the paste
  -F "syntax=rust"       Syntax highlighting language
  -F "ttl=burn"          Burn after reading (single-view paste)
  -F "ttl=1d"            Expiration duration (10m, 1h, 1d, 7d, 30d, never)
  -F "password=secret"   Protect paste with a passphrase

VIEWING PASTES:
  curl https://paste.domain/<slug>       (Outputs raw snippet directly)
  curl https://paste.domain/<slug>/raw   (Explicit raw endpoint)

========================================================================
`;

function isCLIClient(request: NextRequest): boolean {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  return (
    ua.startsWith("curl/") || ua.startsWith("wget/") || ua.startsWith("httpie/")
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Handle CLI client (curl, wget, httpie)
  if (isCLIClient(request)) {
    // POST / -> rewrite to /api/v1/pastes
    if (request.method === "POST" && pathname === "/") {
      return NextResponse.rewrite(new URL("/api/v1/pastes", request.url));
    }

    // GET / -> serve CLI help guide
    if (request.method === "GET" && pathname === "/") {
      return new NextResponse(
        CLI_HELP_TEXT.replaceAll(
          "https://paste.domain",
          request.nextUrl.origin,
        ),
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        },
      );
    }

    // GET /:slug -> rewrite to /api/v1/pastes/:slug/raw (excluding static assets, API, and settings)
    const isSpecialPath =
      pathname.startsWith("/_next") ||
      pathname.startsWith("/api") ||
      pathname.startsWith("/settings") ||
      pathname === "/favicon.ico" ||
      pathname === "/robots.txt";

    if (request.method === "GET" && !isSpecialPath && pathname.length > 1) {
      const slug = pathname.slice(1);
      return NextResponse.rewrite(
        new URL(`/api/v1/pastes/${encodeURIComponent(slug)}/raw`, request.url),
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
