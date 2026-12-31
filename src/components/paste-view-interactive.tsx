"use client";

import { formatDistanceToNow } from "date-fns";
import { Flame, GitFork, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { BurnRevealCard } from "@/components/burn-reveal-card";
import { CodeViewer } from "@/components/code-viewer";
import { PasswordUnlockCard } from "@/components/password-unlock-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { saveDraft } from "@/lib/draft";
import { type Paste, SUPPORTED_LANGUAGES } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

interface PasteViewInteractiveProps {
  initialPaste: Paste;
  initialLines: string[];
}

// One time zone, so that the server and the browser show the same day
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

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
      title: `Copy of ${paste.title || "Untitled paste"}`.slice(0, 100),
      syntax: paste.syntax,
      content: paste.content,
    });
    if (!saved) {
      toast.error("This paste is too large to copy into the editor");
      return;
    }
    router.push("/", { transitionTypes: ["nav-back"] });
  };

  const created = new Date(paste.created_at);
  const language =
    SUPPORTED_LANGUAGES.find((l) => l.value === paste.syntax)?.label ??
    paste.syntax;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-x-6 gap-y-4 sm:flex-row sm:items-start sm:justify-between">
          <h1 className="min-w-0 text-3xl font-semibold tracking-tight text-balance break-words sm:text-4xl">
            {paste.title || "Untitled paste"}
          </h1>
          {isOpen && (
            <Button
              variant="outline"
              onClick={handleFork}
              className="shrink-0 max-sm:self-start"
            >
              <GitFork aria-hidden />
              Edit a copy
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{language}</Badge>
          {paste.is_encrypted && (
            <Badge variant="outline">
              <Lock aria-hidden />
              Password protected
            </Badge>
          )}
          {/* Time passes between the server and the browser */}
          <time dateTime={paste.created_at} suppressHydrationWarning>
            {dayFormat.format(created)},{" "}
            {formatDistanceToNow(created, { addSuffix: true })}
          </time>
          <span>
            {paste.views} {paste.views === 1 ? "view" : "views"}
          </span>
          {/* The size of a locked paste is that of its encrypted form */}
          {(isOpen || !paste.is_encrypted) && (
            <span>{formatBytes(paste.size)}</span>
          )}
          <span suppressHydrationWarning>
            {paste.expires_at
              ? `Expires ${formatDistanceToNow(new Date(paste.expires_at), { addSuffix: true })}`
              : paste.burn_after_read
                ? "Deleted after one view"
                : "Kept forever"}
          </span>
        </div>
      </header>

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
