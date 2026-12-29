import { type NextRequest, NextResponse } from "next/server";
import { isCLIUserAgent } from "@/lib/cli";
import { resolveSlugAndSyntaxOverride } from "@/lib/language-detector";
import { rateLimitText } from "@/lib/rate-limit";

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
  (With --data-binary, pass options in the URL: ?title=My%20Code&ttl=1d)

VIEWING PASTES:
  curl https://paste.domain/<slug>       (Outputs raw snippet directly)
  curl https://paste.domain/<slug>/raw   (Explicit raw endpoint)
  curl -H "X-Paste-Password: secret" https://paste.domain/<slug>

========================================================================
`;

/** Everything that does not load a paste, or is counted by its own route. */
const UNCOUNTED_PATH = /^\/(?:settings\/?|(?:api|_next)\/.*)?$/;

const SLUG_PATH = /^\/([a-z0-9]+(?:\.[a-z0-9]+)?)(\/raw)?\/?$/i;

/** Splits "/slug", "/slug.ext" and "/slug/raw", ignoring other pages and static files. */
function parsePastePath(
  pathname: string,
): { slug: string; raw: boolean } | null {
  const match = SLUG_PATH.exec(pathname);
  const slug = match?.[1];
  if (!slug || slug === "settings" || slug === "api" || slug === "robots.txt")
    return null;
  const { syntaxOverride } = resolveSlugAndSyntaxOverride(slug);
  if (slug.includes(".") && !syntaxOverride) return null;
  return { slug, raw: Boolean(match?.[2]) };
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isCLI = isCLIUserAgent(request.headers.get("user-agent"));

  // GET /:slug/raw for everyone, and GET /:slug for terminals -> raw text
  if (request.method === "GET" || request.method === "HEAD") {
    const paste = parsePastePath(pathname);
    if (paste && (paste.raw || isCLI)) {
      const url = new URL(`/api/v1/pastes/${paste.slug}/raw`, request.url);
      url.search = request.nextUrl.search;
      return NextResponse.rewrite(url);
    }
    // A page cannot answer with a 429 itself. API routes count their own requests.
    if (!UNCOUNTED_PATH.test(pathname)) {
      const limited = rateLimitText("read", request.headers);
      if (limited) return limited;
    }
  }

  // Handle CLI client (curl, wget, httpie)
  if (isCLI) {
    // POST / -> rewrite to /api/v1/pastes
    if (request.method === "POST" && pathname === "/") {
      const url = new URL("/api/v1/pastes", request.url);
      url.search = request.nextUrl.search;
      return NextResponse.rewrite(url);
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
            // Browsers get a page at the same address, so shared caches must not keep this
            "Cache-Control": "private, max-age=3600",
          },
        },
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
