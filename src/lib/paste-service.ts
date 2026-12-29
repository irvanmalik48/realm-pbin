import { status as grpcStatus, type ServiceError } from "@grpc/grpc-js";
import { headers } from "next/headers";
import { createMetadata, getPasteClient, promisifyUnary } from "./grpc/client";
import { formatGrpcError } from "./grpc/errors";
import { PasteServiceError } from "./paste-errors";
import { encodePasswordHeader } from "./paste-password";
import { PasteStore } from "./paste-store";
import {
  API_BASE_URL,
  fetchForVisitor,
  getVisitorHeaders,
  parseRetryAfter,
} from "./realm-client";
import type { CreatePastePayload, Paste, PastesListResponse } from "./types";

// The in-memory store loses everything on restart, so production only uses it when asked to.
const useMemoryStore =
  process.env.NODE_ENV !== "production" ||
  process.env.PASTE_MEMORY_STORE === "true";

const HTTP_TIMEOUT_MS = 10_000;

function unavailable(): PasteServiceError {
  return new PasteServiceError(
    "The paste service is unavailable right now. Please try again in a moment.",
    503,
  );
}

/**
 * Whether gRPC itself failed, as opposed to realm-api answering with an error. Only then is
 * it worth trying HTTP. Errors without a code come from setting up the client.
 */
function isTransportError(err: unknown): boolean {
  const code = (err as { code?: number } | undefined)?.code;
  return (
    typeof code !== "number" ||
    code === grpcStatus.UNAVAILABLE ||
    code === grpcStatus.UNIMPLEMENTED ||
    code === grpcStatus.UNKNOWN
  );
}

function toServiceError(err: unknown): PasteServiceError {
  const { message, status } = formatGrpcError(err);
  // Details of server-side failures describe the backend, so they only go to the log
  if (status >= 500) {
    console.error("Paste service error:", err);
    return unavailable();
  }
  const [retryAfter] =
    (err as Partial<ServiceError>).metadata?.get("retry-after") ?? [];
  return new PasteServiceError(message, status, parseRetryAfter(retryAfter));
}

/** Calls realm-api over HTTP. Returns null when it cannot be reached. */
async function callHttp(
  path: string,
  visitor: Record<string, string>,
  init?: RequestInit,
): Promise<Response | null> {
  try {
    return await fetchForVisitor(
      `${API_BASE_URL}${path}`,
      {
        cache: "no-store",
        ...init,
        headers: { Accept: "application/json", ...init?.headers },
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      },
      visitor,
    );
  } catch {
    return null;
  }
}

async function httpError(res: Response): Promise<PasteServiceError> {
  const body = await res.json().catch(() => null);
  const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
  if (res.status >= 500 || typeof body?.error !== "string") {
    return res.status >= 500
      ? unavailable()
      : new PasteServiceError(
          "The request was rejected",
          res.status,
          retryAfter,
        );
  }
  return new PasteServiceError(body.error, res.status, retryAfter);
}

export interface PasteResult {
  status: 200 | 401 | 404 | 410;
  paste: Paste | null;
}

interface GrpcPasteProto {
  id?: string;
  slug?: string;
  title?: string;
  content?: string;
  syntax?: string;
  views?: number | string;
  size?: number | string;
  is_public?: boolean;
  is_encrypted?: boolean;
  burn_after_read?: boolean;
  user_id?: string | null;
  expires_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

function mapProtoToPaste(p: GrpcPasteProto): Paste {
  const content = p.content || "";
  return {
    id: String(p.id || ""),
    slug: String(p.slug || ""),
    title: String(p.title || ""),
    content,
    syntax: String(p.syntax || "plaintext"),
    is_public: Boolean(p.is_public),
    is_encrypted: Boolean(p.is_encrypted),
    burn_after_read: Boolean(p.burn_after_read),
    views: Number(p.views || 0),
    size: Number(p.size) || Buffer.byteLength(content),
    created_at: String(p.created_at || ""),
    updated_at: String(p.updated_at || ""),
    expires_at: p.expires_at || null,
  };
}

export class PasteService {
  /**
   * Fetches the list of public pastes (gRPC -> HTTP -> local fallback).
   */
  static async listPastes(options?: {
    search?: string;
    syntax?: string;
    limit?: number;
    offset?: number;
  }): Promise<PastesListResponse> {
    const visitor = getVisitorHeaders(await headers());

    // 1. Attempt via gRPC
    try {
      const client = getPasteClient();
      const res = await promisifyUnary<
        {
          search?: string;
          syntax?: string;
          is_public_only?: boolean;
          limit?: number;
          offset?: number;
        },
        { pastes?: GrpcPasteProto[]; total?: number }
      >(
        client,
        "ListPastes",
        {
          search: options?.search,
          syntax:
            options?.syntax && options.syntax !== "all"
              ? options.syntax
              : undefined,
          is_public_only: true,
          limit: options?.limit,
          offset: options?.offset,
        },
        createMetadata({ visitor }),
      );

      if (res && Array.isArray(res.pastes)) {
        return {
          total: Number(res.total || res.pastes.length),
          pastes: res.pastes.map(mapProtoToPaste),
        };
      }
    } catch (err) {
      if (!isTransportError(err)) throw toServiceError(err);
    }

    // 2. Fallback to HTTP REST Gateway
    const params = new URLSearchParams({ public: "true" });
    if (options?.search) params.set("search", options.search);
    if (options?.syntax && options.syntax !== "all")
      params.set("syntax", options.syntax);
    if (options?.limit) params.set("limit", options.limit.toString());
    if (options?.offset) params.set("offset", options.offset.toString());

    const res = await callHttp(`/v1/pastes?${params}`, visitor);
    if (res?.ok) return await res.json();
    if (res && res.status < 500) throw await httpError(res);
    if (!useMemoryStore) throw unavailable();

    // 3. Fallback to internal memory store
    return PasteStore.list({
      search: options?.search,
      syntax: options?.syntax === "all" ? undefined : options?.syntax,
      limit: options?.limit,
      offset: options?.offset,
    });
  }

  /**
   * Fetches a single paste by slug, with optional password. With holdBurn, a burn-after-read
   * paste comes back without content and stays readable.
   */
  static async getPaste(
    slug: string,
    options: { password?: string; holdBurn?: boolean } = {},
  ): Promise<PasteResult> {
    const { password, holdBurn = false } = options;
    const visitor = getVisitorHeaders(await headers());

    // 1. Attempt via gRPC
    try {
      const client = getPasteClient();
      const res = await promisifyUnary<
        { slug: string; password?: string; hold_burn?: boolean },
        GrpcPasteProto
      >(
        client,
        "GetPaste",
        {
          slug,
          password: password || undefined,
          hold_burn: holdBurn,
        },
        createMetadata({ visitor }),
      );

      return { status: 200, paste: mapProtoToPaste(res) };
    } catch (err) {
      const { code, details } = err as { code?: number; details?: string };
      if (code === grpcStatus.NOT_FOUND) {
        const expired = details?.includes("expired");
        return { status: expired ? 410 : 404, paste: null };
      }
      if (code === grpcStatus.UNAUTHENTICATED) {
        return { status: 401, paste: null };
      }
      if (!isTransportError(err)) throw toServiceError(err);
    }

    // 2. Fallback to HTTP REST Gateway
    const res = await callHttp(
      `/v1/pastes/${encodeURIComponent(slug)}${holdBurn ? "?hold_burn=true" : ""}`,
      visitor,
      password
        ? { headers: { "X-Paste-Password": encodePasswordHeader(password) } }
        : undefined,
    );
    if (res?.ok)
      return { status: 200, paste: mapProtoToPaste(await res.json()) };
    if (res?.status === 401 || res?.status === 404 || res?.status === 410) {
      return { status: res.status, paste: null };
    }
    if (res && res.status < 500) throw await httpError(res);
    if (!useMemoryStore) throw unavailable();

    // 3. Fallback to internal memory store
    return PasteStore.get(slug, password, holdBurn);
  }

  /**
   * Creates a new paste snippet.
   */
  static async createPaste(payload: CreatePastePayload): Promise<Paste> {
    // The editor promises a link to share, so a paste is only listed when asked for
    const isPublic = payload.is_public === true;
    const visitor = getVisitorHeaders(await headers());

    // 1. Attempt via gRPC
    try {
      const client = getPasteClient();
      const res = await promisifyUnary<
        {
          content: string;
          title?: string;
          syntax?: string;
          password?: string;
          is_public?: boolean;
          ttl?: string;
          burn_after_read?: boolean;
        },
        GrpcPasteProto
      >(
        client,
        "CreatePaste",
        {
          content: payload.content,
          title: payload.title,
          syntax: payload.syntax,
          password: payload.password || undefined,
          is_public: isPublic,
          ttl: payload.ttl || undefined,
          burn_after_read: payload.burn_after_read === true,
        },
        createMetadata({ visitor }),
      );

      if (res?.slug) {
        return mapProtoToPaste(res);
      }
    } catch (err) {
      if (!isTransportError(err)) throw toServiceError(err);
    }

    // 2. Fallback to HTTP REST Gateway
    const res = await callHttp("/v1/pastes", visitor, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, is_public: isPublic }),
    });
    if (res?.ok) return mapProtoToPaste(await res.json());
    if (res && res.status < 500) throw await httpError(res);
    if (!useMemoryStore) throw unavailable();

    // 3. Fallback to internal memory store
    return PasteStore.create({ ...payload, is_public: isPublic });
  }
}
