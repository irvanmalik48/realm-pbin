"use client";

import { Copy, Flame, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface BurnLinkCardProps {
  url: string;
  onDismiss: () => void;
}

/** Shows the link to a new burn-after-read paste without opening it. */
export function BurnLinkCard({ url, onDismiss }: BurnLinkCardProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  // The button that made the paste is further down the page
  React.useEffect(() => inputRef.current?.focus(), []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied to clipboard");
    } catch {
      inputRef.current?.select();
      toast.error("Could not copy the link. It is selected for you.");
    }
  };

  return (
    <section
      aria-label="Burn after reading link"
      className="flex flex-col gap-3 rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Flame className="size-4 text-rose-500" />
            Your single-view paste is ready
          </h2>
          <p className="text-xs text-muted-foreground">
            Send this link to one person. The paste is deleted after its first
            view, so don&apos;t open it yourself.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          readOnly
          value={url}
          aria-label="Paste link"
          onFocus={(e) => e.target.select()}
          className="scroll-mt-40 font-mono text-xs"
        />
        <Button type="button" onClick={handleCopy}>
          <Copy className="size-4" data-icon="inline-start" />
          Copy
        </Button>
      </div>
    </section>
  );
}
