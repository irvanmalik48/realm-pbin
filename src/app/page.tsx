import { Suspense, ViewTransition } from "react";
import { Page } from "@/components/page";
import { PasteEditor } from "@/components/paste-editor";
import { Skeleton } from "@/components/ui/skeleton";

interface HomePageProps {
  searchParams?: Promise<{
    title?: string;
    syntax?: string;
    content?: string;
  }>;
}

async function PasteEditorContainer({
  searchParams,
}: {
  searchParams?: Promise<{
    title?: string;
    syntax?: string;
    content?: string;
  }>;
}) {
  const resolved = searchParams ? await searchParams : {};
  return (
    <PasteEditor
      initialTitle={resolved.title || ""}
      initialSyntax={resolved.syntax || "auto"}
      initialContent={resolved.content || ""}
    />
  );
}

function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-[60dvh] min-h-80 w-full" />
    </div>
  );
}

export default function HomePage(props: HomePageProps) {
  return (
    <Page
      title="New paste"
      description="Paste code or text and share it with a link."
    >
      <Suspense
        fallback={
          <ViewTransition exit="slide-down" default="none">
            <EditorSkeleton />
          </ViewTransition>
        }
      >
        <ViewTransition enter="slide-up" default="none">
          <PasteEditorContainer searchParams={props.searchParams} />
        </ViewTransition>
      </Suspense>
    </Page>
  );
}
