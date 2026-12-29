"use client";

import { format, formatDistanceToNow } from "date-fns";
import {
  Calendar,
  Clock,
  Code2,
  Eye,
  Flame,
  GitFork,
  Hourglass,
  Lock,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { ViewTransition } from "react";
import { toast } from "sonner";
import { BurnRevealCard } from "@/components/burn-reveal-card";
import { CodeViewer } from "@/components/code-viewer";
import { PasswordUnlockCard } from "@/components/password-unlock-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { saveDraft } from "@/lib/draft";
import type { Paste } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

interface PasteViewInteractiveProps {
  initialPaste: Paste;
  initialLines: string[];
}

const OPEN_ERRORS: Record<number, string> = {
  401: "Incorrect password. Please try again.",
  404: "This paste is gone. Someone may have opened it before you.",
  410: "This paste has expired.",
};

export function PasteViewInteractive({
  initialPaste,
  initialLines,
}: PasteViewInteractiveProps) {
  const [paste, setPaste] = React.useState<Paste>(initialPaste);
  const [highlightedLines, setHighlightedLines] =
    React.useState<string[]>(initialLines);
  const [isOpen, setIsOpen] = React.useState(Boolean(initialPaste.content));
  const router = useRouter();

  /** Fetches the content, using up the only view of a burn-after-read paste. */
  const openPaste = async (password?: string): Promise<string | null> => {
    try {
      const res = await fetch(
        `/api/v1/pastes/${encodeURIComponent(paste.slug)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        return (
          OPEN_ERRORS[res.status] ??
          (res.status === 429 ? data?.error : undefined) ??
          "Could not open this paste. Please try again."
        );
      }

      setPaste({ ...data, syntax: initialPaste.syntax || data.syntax });
      setHighlightedLines(data.highlighted_lines ?? []);
      setIsOpen(true);
      return null;
    } catch {
      return "Could not reach the server. Check your connection and try again.";
    }
  };

  // The copy goes through session storage: a URL would be too short for most pastes and
  // would leak the text of protected ones into history and logs.
  const handleFork = () => {
    const saved = saveDraft({
      title: `Copy of ${paste.title || "Untitled Paste"}`.slice(0, 100),
      syntax: paste.syntax,
      content: paste.content,
    });
    if (!saved) {
      toast.error("This paste is too large to copy into the editor");
      return;
    }
    router.push("/", { transitionTypes: ["nav-back"] });
  };

  const timeAgo = formatDistanceToNow(new Date(paste.created_at), {
    addSuffix: true,
  });

  const formattedDate = format(new Date(paste.created_at), "MMM d, yyyy");

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Header Info & Actions */}
      <div className="flex flex-col gap-4 rounded-xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs w-full">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="font-mono text-xs uppercase tracking-wider"
              >
                {paste.syntax}
              </Badge>
              {paste.is_encrypted && (
                <Badge
                  variant="outline"
                  className="text-amber-500 border-amber-500/30 gap-1 text-xs"
                >
                  <Lock className="size-3" />
                  Password Protected
                </Badge>
              )}
              {paste.burn_after_read && (
                <Badge
                  variant="outline"
                  className="text-rose-500 border-rose-500/30 bg-rose-500/10 gap-1 text-xs"
                >
                  <Flame className="size-3" />
                  {isOpen ? "Burned After Read" : "Burn After Reading"}
                </Badge>
              )}
            </div>

            {/* Shared Element Text Morph on Paste Title */}
            <ViewTransition
              name={`paste-title-${paste.slug}`}
              share="text-morph"
            >
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl break-words">
                {paste.title || "Untitled Paste"}
              </h1>
            </ViewTransition>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {isOpen && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleFork}
                title="Edit a copy in editor"
              >
                <GitFork className="size-3.5" data-icon="inline-start" />
                Edit a Copy
              </Button>
            )}

            <Link
              href="/"
              transitionTypes={["nav-back"]}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              <Plus className="size-3.5" data-icon="inline-start" />
              New Paste
            </Link>
          </div>
        </div>

        {/* Metadata Badges */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-border/60 text-xs text-muted-foreground">
          <span
            className="flex items-center gap-1.5"
            title={`Created on ${formattedDate}`}
          >
            <Calendar className="size-3.5" />
            <span>{timeAgo}</span>
          </span>

          <span className="flex items-center gap-1.5">
            <Eye className="size-3.5" />
            <span>
              {paste.views} {paste.views === 1 ? "view" : "views"}
            </span>
          </span>

          {/* The size of a locked paste is that of its encrypted form */}
          {(isOpen || !paste.is_encrypted) && (
            <span className="flex items-center gap-1.5 font-mono">
              <Code2 className="size-3.5" />
              <span>{formatBytes(paste.size)}</span>
            </span>
          )}

          {paste.expires_at ? (
            <span className="flex items-center gap-1.5 text-amber-500/90">
              <Hourglass className="size-3.5" />
              <span>
                Expires{" "}
                {formatDistanceToNow(new Date(paste.expires_at), {
                  addSuffix: true,
                })}
              </span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5" />
              <span>
                {paste.burn_after_read
                  ? "Deleted after one view"
                  : "Never expires"}
              </span>
            </span>
          )}

          <span className="font-mono text-muted-foreground/60 ml-auto text-[11px]">
            ID: <span className="text-foreground">{paste.slug}</span>
          </span>
        </div>
      </div>

      {paste.burn_after_read && isOpen && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
          <Flame className="size-4 shrink-0" />
          <span>
            <strong>Single-view paste:</strong> this was the only view. The
            paste has been deleted, so copy or download it before you leave.
          </span>
        </div>
      )}

      {/* Content Area: unlock form, single-view confirmation or code viewer */}
      {!isOpen && paste.is_encrypted ? (
        <PasswordUnlockCard
          slug={paste.slug}
          isBurn={paste.burn_after_read}
          onUnlock={openPaste}
        />
      ) : !isOpen && paste.burn_after_read ? (
        <BurnRevealCard onReveal={openPaste} />
      ) : (
        <CodeViewer
          code={paste.content}
          syntax={paste.syntax}
          title={paste.title}
          slug={paste.slug}
          highlightedLines={highlightedLines}
          hasRawLink={!paste.is_encrypted && !paste.burn_after_read}
        />
      )}
    </div>
  );
}
