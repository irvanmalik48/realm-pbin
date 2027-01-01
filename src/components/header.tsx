import { Code2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { SiteNav } from "@/components/site-nav";
import { ThemeToggleButton } from "@/components/ui/theme-toggle-button";

const items = [
  { href: "/", label: "New paste" },
  { href: "/settings", label: "Settings" },
];

export function Header() {
  return (
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md pointer-coarse:bg-background"
    >
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-x-3 px-5 sm:gap-x-6 lg:px-8">
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="flex shrink-0 items-center gap-2.5 rounded-sm font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Code2 className="size-5" aria-hidden />
          <span className="max-sm:sr-only">Realm Pastebin</span>
        </Link>
        {/* The address of a paste is only known once it is asked for */}
        <Suspense>
          <SiteNav items={items} />
        </Suspense>
        <ThemeToggleButton className="ml-auto" />
      </div>
    </header>
  );
}
