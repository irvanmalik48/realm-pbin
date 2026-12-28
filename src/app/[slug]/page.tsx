import {
  AlertCircle,
  Clock,
  CloudOff,
  type LucideIcon,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, ViewTransition } from "react";
import { PasteViewInteractive } from "@/components/paste-view-interactive";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { PasteServiceError } from "@/lib/paste-errors";
import { findPaste } from "@/lib/paste-response";
import type { PasteResult } from "@/lib/paste-service";
import { highlightCodeToLines } from "@/lib/syntax-highlighter";

interface PastePageProps {
  params: Promise<{ slug: string }>;
}

async function PasteContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug: rawSlug } = await params;

  let result: PasteResult;
  try {
    // Holding burn-after-read pastes keeps link previews and prefetches from using them up
    result = await findPaste(rawSlug, { holdBurn: true });
  } catch (err) {
    if (!(err instanceof PasteServiceError)) throw err;
    return (
      <PasteNotice icon={CloudOff} title="Paste Could Not Be Loaded">
        {err.message}
      </PasteNotice>
    );
  }

  if (result.status === 410) {
    return (
      <PasteNotice icon={Clock} title="Paste Has Expired">
        This snippet had an expiration policy and is no longer available.
      </PasteNotice>
    );
  }

  const { paste } = result;
  if (!paste) {
    return (
      <PasteNotice icon={AlertCircle} title="Paste Not Found">
        The snippet with slug <code className="font-mono">{rawSlug}</code> does
        not exist or may have been deleted.
      </PasteNotice>
    );
  }

  const initialLines = paste.content
    ? await highlightCodeToLines(paste.content, paste.syntax)
    : [];

  return (
    <PasteViewInteractive
      key={paste.slug}
      initialPaste={paste}
      initialLines={initialLines}
    />
  );
}

function PasteNotice({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-6" />
        </div>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
        <div className="mt-4 flex justify-center">
          <Link
            href="/"
            transitionTypes={["nav-back"]}
            className={buttonVariants()}
          >
            <Plus className="size-4" data-icon="inline-start" />
            Create New Paste
          </Link>
        </div>
      </EmptyHeader>
    </Empty>
  );
}

function PasteSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-border/60 bg-card p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-2 w-1/2">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-8 w-3/4" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
        <div className="flex gap-4 pt-3 border-t border-border/40">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-6 flex flex-col gap-3">
        <div className="flex justify-between items-center pb-3 border-b border-border/40">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-6 w-20" />
        </div>
        <div className="flex flex-col gap-2 py-4">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-4/6" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    </div>
  );
}

export default function PastePage({ params }: PastePageProps) {
  return (
    <ViewTransition
      enter={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "none",
      }}
      exit={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "none",
      }}
      default="none"
    >
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
        <Suspense
          fallback={
            <ViewTransition exit="slide-down" default="none">
              <PasteSkeleton />
            </ViewTransition>
          }
        >
          <ViewTransition enter="slide-up" default="none">
            <PasteContent params={params} />
          </ViewTransition>
        </Suspense>
      </div>
    </ViewTransition>
  );
}
