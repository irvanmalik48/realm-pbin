import { type NextRequest, NextResponse } from "next/server";
import { readRequestPassword } from "@/lib/paste-password";
import { findPaste, pasteErrorResponse } from "@/lib/paste-response";
import { rateLimitJson } from "@/lib/rate-limit";
import { isCrossSite, readLimitedBody } from "@/lib/request-body";
import { highlightCodeToLines } from "@/lib/syntax-highlighter";

type SegmentData = { params: Promise<{ slug: string }> };

const NO_STORE = { "Cache-Control": "private, no-store" };

const MAX_BODY_BYTES = 16 * 1024;

const ERRORS = {
  401: "Invalid password for encrypted paste",
  404: "Paste not found",
  410: "Paste has expired",
} as const;

async function respond(
  request: NextRequest,
  slug: string,
  options: { password?: string; holdBurn?: boolean },
): Promise<NextResponse> {
  const limited = rateLimitJson(
    options.password ? "unlock" : "read",
    request.headers,
  );
  if (limited) return limited;

  try {
    const { status, paste } = await findPaste(slug, options);
    if (status !== 200 || !paste) {
      const code = status === 200 ? 404 : status;
      return NextResponse.json(
        { error: ERRORS[code] },
        { status: code, headers: NO_STORE },
      );
    }

    const highlighted = paste.content
      ? {
          highlighted_lines: await highlightCodeToLines(
            paste.content,
            paste.syntax,
          ),
        }
      : {};
    return NextResponse.json(
      { ...paste, ...highlighted },
      { headers: NO_STORE },
    );
  } catch (err) {
    return pasteErrorResponse(err);
  }
}

export async function GET(request: NextRequest, { params }: SegmentData) {
  const { slug } = await params;
  return respond(request, slug, { password: readRequestPassword(request) });
}

// HEAD never shows the content, so it must not use up a burn-after-read paste.
export async function HEAD(request: NextRequest, { params }: SegmentData) {
  const { slug } = await params;
  return respond(request, slug, {
    password: readRequestPassword(request),
    holdBurn: true,
  });
}

/** Unlocks or reveals a paste. The password is in the body to keep it out of URLs and logs. */
export async function POST(request: NextRequest, { params }: SegmentData) {
  if (isCrossSite(request)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_STORE },
    );
  }
  const [{ slug }, body] = await Promise.all([
    params,
    readLimitedBody(request, MAX_BODY_BYTES)
      .then((res) => res.json())
      .catch(() => null),
  ]);
  const password =
    typeof body?.password === "string" ? body.password : undefined;
  return respond(request, slug, { password });
}
