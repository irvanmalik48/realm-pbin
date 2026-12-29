import type { NextRequest } from "next/server";
import { PasteServiceError, retryAfterHeader } from "@/lib/paste-errors";
import { readRequestPassword } from "@/lib/paste-password";
import { findPaste } from "@/lib/paste-response";
import { rateLimitText } from "@/lib/rate-limit";

type SegmentData = { params: Promise<{ slug: string }> };

const ERRORS = {
  401: "401: Unauthorized - Password required or incorrect",
  404: "404: Paste not found",
  410: "410: Paste has expired",
} as const;

function text(
  body: string,
  status = 200,
  cacheControl = "private, no-store",
  headers: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": cacheControl,
      ...headers,
    },
  });
}

async function respond(
  request: NextRequest,
  { params }: SegmentData,
  holdBurn: boolean,
): Promise<Response> {
  const { slug } = await params;
  const password = readRequestPassword(request);
  const limited = rateLimitText(password ? "unlock" : "read", request.headers);
  if (limited) return limited;

  try {
    const { status, paste } = await findPaste(slug, { password, holdBurn });
    if (status !== 200) return text(ERRORS[status], status);
    if (!paste) return text(ERRORS[404], 404);
    if (paste.is_encrypted && !password) return text(ERRORS[401], 401);

    const isSecret = paste.is_encrypted || paste.burn_after_read;
    return text(
      paste.content,
      200,
      isSecret ? undefined : "private, max-age=60",
    );
  } catch (err) {
    if (err instanceof PasteServiceError) {
      return text(
        `${err.status}: ${err.message}`,
        err.status,
        undefined,
        retryAfterHeader(err),
      );
    }
    console.error("Unexpected raw paste error:", err);
    return text("500: Something went wrong", 500);
  }
}

export async function GET(request: NextRequest, segmentData: SegmentData) {
  return respond(request, segmentData, false);
}

// HEAD never shows the content, so it must not use up a burn-after-read paste.
export async function HEAD(request: NextRequest, segmentData: SegmentData) {
  return respond(request, segmentData, true);
}
