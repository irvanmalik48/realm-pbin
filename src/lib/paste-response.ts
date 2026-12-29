import { NextResponse } from "next/server";
import { resolveSlugAndSyntaxOverride } from "./language-detector";
import { PasteServiceError, retryAfterHeader } from "./paste-errors";
import { type PasteResult, PasteService } from "./paste-service";

/** Turns a failed paste operation into a JSON response without leaking internals. */
export function pasteErrorResponse(err: unknown): NextResponse {
  if (err instanceof PasteServiceError) {
    return NextResponse.json(
      { error: err.message },
      { status: err.status, headers: retryAfterHeader(err) },
    );
  }
  console.error("Unexpected paste error:", err);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}

const SLUG = /^[a-z0-9]{1,64}$/i;

/**
 * Looks up a paste from a URL segment such as "K9xQm2v" or "K9xQm2v.py", where the
 * extension overrides the highlighting.
 */
export async function findPaste(
  rawSlug: string,
  options: { password?: string; holdBurn?: boolean } = {},
): Promise<PasteResult> {
  const { baseSlug, syntaxOverride } = resolveSlugAndSyntaxOverride(rawSlug);

  if (!SLUG.test(baseSlug)) return { status: 404, paste: null };

  const result = await PasteService.getPaste(baseSlug, options);

  if (result.paste && syntaxOverride) {
    return { ...result, paste: { ...result.paste, syntax: syntaxOverride } };
  }
  return result;
}
