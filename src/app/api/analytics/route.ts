import { type NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimitJson } from "@/lib/rate-limit";
import {
  API_BASE_URL,
  fetchForVisitor,
  getVisitorHeaders,
} from "@/lib/realm-client";
import {
  BodyTooLargeError,
  isCrossSite,
  readLimitedBody,
} from "@/lib/request-body";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_FIELD_LENGTH = 512;

// Paste addresses stay out of the statistics
const TRACKED_PATHS = new Set(["/", "/settings"]);
const PASTE_PATH = "/paste";

function textField(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_FIELD_LENGTH) : "";
}

/** Keeps the page a visitor came from, except on this site, where it can be a paste. */
function cleanReferrer(value: unknown, siteDomain: string): string {
  const referrer = textField(value);
  try {
    const url = new URL(referrer);
    return url.hostname === siteDomain ? url.origin : referrer;
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  if (isCrossSite(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const limited = rateLimitJson("analytics", req.headers);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    const parsed = await (await readLimitedBody(req, MAX_BODY_BYTES)).json();
    if (typeof parsed !== "object" || parsed === null) throw new Error();
    body = parsed;
  } catch (err) {
    const status = err instanceof BodyTooLargeError ? 413 : 400;
    return NextResponse.json({ error: "Invalid payload" }, { status });
  }

  try {
    const country = textField(
      req.headers.get("cf-ipcountry") || req.headers.get("x-country-code"),
    );

    const host =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      req.nextUrl.hostname ||
      "";
    const siteDomain = host.split(",")[0].trim().split(":")[0];
    const path = textField(body.path);

    const payload = {
      site: siteDomain,
      path: TRACKED_PATHS.has(path) ? path : PASTE_PATH,
      referrer: cleanReferrer(body.referrer, siteDomain),
      screen_resolution: textField(body.screen_resolution),
      session_id: textField(body.session_id),
      country_code: country && country !== "XX" ? country : undefined,
    };

    const forwardRes = await fetchForVisitor(
      `${API_BASE_URL}/v1/analytics/events`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": textField(req.headers.get("user-agent")),
          "X-Forwarded-For": getClientIp(req.headers),
          "CF-IPCountry": country,
          "X-Country-Code": country,
          "X-Site": siteDomain,
        },
        body: JSON.stringify(payload),
        // Bound how long a slow backend can hold this request and its socket.
        signal: AbortSignal.timeout(5000),
      },
      getVisitorHeaders(req.headers),
    );

    if (!forwardRes.ok) {
      // Release the upstream connection; an unread body keeps the socket busy until GC.
      await forwardRes.body?.cancel().catch(() => {});
      return NextResponse.json(
        { error: "Failed to forward analytics event" },
        { status: forwardRes.status },
      );
    }

    const data = await forwardRes.json().catch(() => ({ status: "recorded" }));
    return NextResponse.json(data, {
      status: forwardRes.status,
    });
  } catch (err) {
    console.error("Error logging analytics event in realm-pastebin:", err);
    return NextResponse.json(
      { error: "Failed to record analytics event" },
      { status: 500 },
    );
  }
}
