import { type NextRequest, NextResponse } from "next/server";
import { isCLIUserAgent } from "@/lib/cli";
import { detectLanguage } from "@/lib/language-detector";
import { pasteErrorResponse } from "@/lib/paste-response";
import { PasteService } from "@/lib/paste-service";
import { type CreatePastePayload, MAX_PASTE_BYTES } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

// In-memory rate limiting: 20 paste creations per minute per client IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_PASTES_PER_WINDOW = 20;
// Hard cap on tracked clients so spoofed or rotating IPs cannot grow the map without bound.
const MAX_TRACKED_CLIENTS = 10_000;
const MAX_IP_KEY_LENGTH = 64;
let lastSweepAt = 0;

function sweepRateLimits(now: number) {
  // At most one full scan per window, instead of one per request once the map is large.
  if (now - lastSweepAt < RATE_LIMIT_WINDOW_MS) return;
  lastSweepAt = now;
  for (const [key, value] of rateLimitMap) {
    if (value.resetAt < now) {
      rateLimitMap.delete(key);
    }
  }
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}

function checkRateLimit(rawIp: string): {
  allowed: boolean;
  retryAfter?: number;
} {
  const now = Date.now();
  const ip = rawIp.slice(0, MAX_IP_KEY_LENGTH);

  sweepRateLimits(now);
  const record = rateLimitMap.get(ip);

  if (!record || record.resetAt < now) {
    if (!record && rateLimitMap.size >= MAX_TRACKED_CLIENTS) {
      // Map iterates in insertion order, so the first key is the oldest entry.
      const oldest = rateLimitMap.keys().next().value;
      if (oldest !== undefined) rateLimitMap.delete(oldest);
    }
    // Re-insert so the key moves to the end and insertion order tracks recency.
    rateLimitMap.delete(ip);
    rateLimitMap.set(ip, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
    return { allowed: true };
  }

  if (record.count >= MAX_PASTES_PER_WINDOW) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    return { allowed: false, retryAfter };
  }

  record.count += 1;
  return { allowed: true };
}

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

const CONTENT_FIELDS = ["c", "content", "file"];

async function readPayload(request: NextRequest): Promise<CreatePastePayload> {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return await request.json();
  }

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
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

  const text = await request.text();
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

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const { allowed, retryAfter } = checkRateLimit(clientIp);

  if (!allowed) {
    return NextResponse.json(
      { error: "Too many pastes created. Please slow down." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter ?? 60),
        },
      },
    );
  }

  let body: CreatePastePayload;
  try {
    body = await readPayload(request);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (typeof body?.content !== "string" || !body.content.trim()) {
    return NextResponse.json(
      { error: "Content is required and cannot be empty" },
      { status: 400 },
    );
  }
  if (Buffer.byteLength(body.content) > MAX_PASTE_BYTES) {
    return NextResponse.json(
      { error: `Pastes can be up to ${formatBytes(MAX_PASTE_BYTES)}` },
      { status: 413 },
    );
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
