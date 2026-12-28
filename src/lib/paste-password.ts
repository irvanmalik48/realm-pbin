import type { NextRequest } from "next/server";

/**
 * HTTP header values are byte strings, so UTF-8 passwords travel as their raw bytes.
 */
export function encodePasswordHeader(password: string): string {
  return Buffer.from(password, "utf8").toString("latin1");
}

export function readRequestPassword(request: NextRequest): string | undefined {
  const header = request.headers.get("X-Paste-Password");
  if (header) return Buffer.from(header, "latin1").toString("utf8");
  return request.nextUrl.searchParams.get("password") || undefined;
}
