import { type NextRequest, NextResponse } from "next/server";
import { readRequestPassword } from "@/lib/paste-password";
import { findPaste, pasteErrorResponse } from "@/lib/paste-response";
import { highlightCodeToLines } from "@/lib/syntax-highlighter";

type SegmentData = { params: Promise<{ slug: string }> };

const NO_STORE = { "Cache-Control": "private, no-store" };

const ERRORS = {
  401: "Invalid password for encrypted paste",
  404: "Paste not found",
  410: "Paste has expired",
} as const;

async function respond(
  slug: string,
  options: { password?: string; holdBurn?: boolean },
): Promise<NextResponse> {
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
  return respond(slug, { password: readRequestPassword(request) });
}

// HEAD never shows the content, so it must not use up a burn-after-read paste.
export async function HEAD(request: NextRequest, { params }: SegmentData) {
  const { slug } = await params;
  return respond(slug, {
    password: readRequestPassword(request),
    holdBurn: true,
  });
}

/** Unlocks or reveals a paste. The password is in the body to keep it out of URLs and logs. */
export async function POST(request: NextRequest, { params }: SegmentData) {
  const [{ slug }, body] = await Promise.all([
    params,
    request.json().catch(() => null),
  ]);
  const password =
    typeof body?.password === "string" ? body.password : undefined;
  return respond(slug, { password });
}
