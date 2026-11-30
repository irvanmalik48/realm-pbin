import { type NextRequest, NextResponse } from "next/server";
import { PasteService } from "@/lib/paste-service";
import type { CreatePastePayload } from "@/lib/types";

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

function isCLIRequest(request: NextRequest): boolean {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  if (
    ua.startsWith("curl/") ||
    ua.startsWith("wget/") ||
    ua.startsWith("httpie/")
  ) {
    return true;
  }
  const accept = request.headers.get("accept") || "";
  return (
    accept.includes("text/plain") &&
    !accept.includes("text/html") &&
    !accept.includes("application/json")
  );
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const search = searchParams.get("search") || undefined;
  const syntax = searchParams.get("syntax") || undefined;
  const limit = searchParams.has("limit")
    ? Number(searchParams.get("limit"))
    : undefined;
  const offset = searchParams.has("offset")
    ? Number(searchParams.get("offset"))
    : undefined;

  const result = await PasteService.listPastes({
    search,
    syntax,
    limit,
    offset,
  });

  return NextResponse.json(result);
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

  try {
    let body: CreatePastePayload;
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      body = await request.json();
    } else if (
      contentType.includes("multipart/form-data") ||
      contentType.includes("application/x-www-form-urlencoded")
    ) {
      const formData = await request.formData();
      const content =
        formData.get("c")?.toString() ||
        formData.get("content")?.toString() ||
        formData.get("file")?.toString() ||
        "";
      body = {
        content,
        title: formData.get("title")?.toString() || "Untitled Paste",
        syntax: formData.get("syntax")?.toString() || "plaintext",
        ttl: formData.get("ttl")?.toString() || "7d",
        password: formData.get("password")?.toString() || undefined,
        burn_after_read:
          formData.get("burn") === "true" ||
          formData.get("burn_after_read") === "true" ||
          formData.get("ttl") === "burn",
      };
    } else {
      const rawText = await request.text();
      const searchParams = request.nextUrl.searchParams;
      body = {
        content: rawText,
        title: searchParams.get("title") || "Untitled Paste",
        syntax: searchParams.get("syntax") || "plaintext",
        ttl: searchParams.get("ttl") || "7d",
        password: searchParams.get("password") || undefined,
        burn_after_read:
          searchParams.get("burn") === "true" ||
          searchParams.get("ttl") === "burn",
      };
    }

    if (
      !body.content ||
      typeof body.content !== "string" ||
      body.content.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Content is required and cannot be empty" },
        { status: 400 },
      );
    }

    const paste = await PasteService.createPaste(body);

    if (isCLIRequest(request)) {
      const origin = request.nextUrl.origin;
      return new NextResponse(`${origin}/${paste.slug}\n`, {
        status: 201,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    return NextResponse.json(paste, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
