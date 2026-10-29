"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "./app-shell";
import { Pager } from "./docs";
import { Toc } from "./toc";

/** Docs chrome (sidebar, header, TOC) around every page — except the bare login page. */
export function Frame({ children }: { children: React.ReactNode }) {
  if (usePathname() === "/login") return <>{children}</>;
  return (
    <AppShell>
      <div className="w-full xl:grid xl:grid-cols-[minmax(0,1fr)_220px] xl:items-start xl:gap-8">
        <div className="min-w-0">
          <article className="doc rounded-xl border border-border bg-card px-5 py-6 sm:px-8 sm:py-8">{children}</article>
          <Pager />
          <div className="h-10" />
        </div>
        <Toc />
      </div>
    </AppShell>
  );
}
