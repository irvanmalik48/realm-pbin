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
import { Page } from "@/components/page";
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
      <PasteNotice icon={CloudOff} title="This paste could not be loaded">
        {err.message}
      </PasteNotice>
    );
  }

  if (result.status === 410) {
    return (
      <PasteNotice icon={Clock} title="This paste has expired">
        Its time was up, so it is no longer available.
      </PasteNotice>
    );
  }

  const { paste } = result;
  if (!paste) {
    return (
      <PasteNotice icon={AlertCircle} title="Paste not found">
        No paste has the address <code className="font-mono">{rawSlug}</code>.
        It may have been deleted.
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
            New paste
          </Link>
        </div>
      </EmptyHeader>
    </Empty>
  );
}

function PasteSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-2/3 max-w-md" />
        <Skeleton className="h-5 w-full max-w-lg" />
      </div>
      <Skeleton className="h-96 w-full" />
    </div>
  );
}

export default function PastePage({ params }: PastePageProps) {
  return (
    <Page>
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
    </Page>
  );
}
