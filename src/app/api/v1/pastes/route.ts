import { type NextRequest, NextResponse } from "next/server";
import { isCLIUserAgent } from "@/lib/cli";
import { detectLanguage } from "@/lib/language-detector";
import { pasteErrorResponse } from "@/lib/paste-response";
import { PasteService } from "@/lib/paste-service";
import { rateLimitJson } from "@/lib/rate-limit";
import {
  BodyTooLargeError,
  fitsApiRequest,
  isCrossSite,
  readLimitedBody,
} from "@/lib/request-body";
import { type CreatePastePayload, MAX_PASTE_BYTES } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

// JSON escaping and form boundaries can make the body larger than the paste it carries.
const MAX_BODY_BYTES = 2 * MAX_PASTE_BYTES + 64 * 1024;

function wantsPlainText(request: NextRequest): boolean {
  if (isCLIUserAgent(request.headers.get("user-agent"))) return true;
  const accept = request.headers.get("accept") || "";
  return (
    accept.includes("text/plain") &&
    !accept.includes("text/html") &&
    !accept.includes("application/json")
  );
}

function parseCount(value: string | null): number | undefined {
  const count = Number(value ?? Number.NaN);
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined;
}

/** Builds a paste from form fields or query parameters sent by command-line clients. */
function payloadFromFields(
  content: string,
  fields: { get(name: string): unknown },
  fileName = "",
): CreatePastePayload {
  const field = (name: string) => {
    const value = fields.get(name);
    return typeof value === "string" ? value : "";
  };
  const title = field("title") || fileName;
  const ttl = field("ttl") || "7d";
  return {
    content,
    title: title || "Untitled Paste",
    syntax: field("syntax") || detectLanguage(content, title),
    ttl,
    password: field("password") || undefined,
    burn_after_read:
      field("burn") === "true" ||
      field("burn_after_read") === "true" ||
      ttl === "burn",
  };
}

/** Builds a paste from a JSON body. Throws when a field has the wrong type. */
function payloadFromJson(body: unknown): CreatePastePayload {
  if (typeof body !== "object" || body === null) throw new TypeError("body");
  const fields = body as Record<string, unknown>;
  const text = (name: string): string | undefined => {
    const value = fields[name] ?? undefined;
    if (value === undefined || typeof value === "string") return value;
    throw new TypeError(name);
  };
  const flag = (name: string): boolean | undefined => {
    const value = fields[name] ?? undefined;
    if (value === undefined || typeof value === "boolean") return value;
    throw new TypeError(name);
  };
  return {
    content: text("content") ?? "",
    title: text("title") ?? "",
    syntax: text("syntax") ?? "",
    ttl: text("ttl"),
    password: text("password"),
    is_public: flag("is_public"),
    burn_after_read: flag("burn_after_read"),
  };
}

const CONTENT_FIELDS = ["c", "content", "file"];

async function readPayload(request: NextRequest): Promise<CreatePastePayload> {
  const contentType = request.headers.get("content-type") || "";
  const body = await readLimitedBody(request, MAX_BODY_BYTES);

  if (contentType.includes("application/json")) {
    return payloadFromJson(await body.json());
  }

  if (contentType.includes("multipart/form-data")) {
    const form = await body.formData();
    for (const name of CONTENT_FIELDS) {
      const value = form.get(name);
      if (typeof value === "string" && value) {
        return payloadFromFields(value, form);
      }
      // curl -F "c=@main.go" sends a file part; piped input is named "-"
      if (value instanceof File && value.size > 0) {
        const fileName = value.name === "-" ? "" : value.name;
        return payloadFromFields(await value.text(), form, fileName);
      }
    }
    return payloadFromFields("", form);
  }

  const text = await body.text();
  if (contentType.includes("application/x-www-form-urlencoded")) {
    // curl --data-binary labels raw text as a form too, so only treat it as one if it
    // starts with a field we know
    if (/^(?:c|content|file|title|syntax|ttl|password|burn)=/.test(text)) {
      const form = new URLSearchParams(text);
      const name = CONTENT_FIELDS.find((key) => form.get(key));
      if (name) return payloadFromFields(form.get(name) ?? "", form);
    }
  }
  return payloadFromFields(text, request.nextUrl.searchParams);
}

export async function GET(request: NextRequest) {
  const limited = rateLimitJson("list", request.headers);
  if (limited) return limited;

  const searchParams = request.nextUrl.searchParams;
  const search = searchParams.get("search") || undefined;
  const syntax = searchParams.get("syntax") || undefined;

  try {
    const result = await PasteService.listPastes({
      search,
      syntax,
      limit: parseCount(searchParams.get("limit")),
      offset: parseCount(searchParams.get("offset")),
    });
    return NextResponse.json(result);
  } catch (err) {
    return pasteErrorResponse(err);
  }
}

function tooLarge(): NextResponse {
  return NextResponse.json(
    { error: `Pastes can be up to ${formatBytes(MAX_PASTE_BYTES)}` },
    { status: 413 },
  );
}

export async function POST(request: NextRequest) {
  if (isCrossSite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const limited = rateLimitJson(
    "create",
    request.headers,
    "Too many pastes created. Please slow down.",
  );
  if (limited) return limited;

  let body: CreatePastePayload;
  try {
    body = await readPayload(request);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return tooLarge();
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (!body.content.trim()) {
    return NextResponse.json(
      { error: "Content is required and cannot be empty" },
      { status: 400 },
    );
  }
  if (
    Buffer.byteLength(body.content) > MAX_PASTE_BYTES ||
    !fitsApiRequest(body)
  ) {
    return tooLarge();
  }

  try {
    const paste = await PasteService.createPaste(body);

    if (wantsPlainText(request)) {
      return new NextResponse(`${request.nextUrl.origin}/${paste.slug}\n`, {
        status: 201,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    return NextResponse.json(paste, { status: 201 });
  } catch (err) {
    return pasteErrorResponse(err);
  }
}
