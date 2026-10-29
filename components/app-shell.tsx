"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, LogOut, Moon, PanelLeft, Search, Sun, X } from "lucide-react";
import { NAV, FLAT } from "./nav";
import { SearchDialog, useSearchShortcut } from "./search";

function useTheme() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch {}
  };
  return { dark, toggle };
}

function Sidebar({ onNavigate, onSearch }: { onNavigate?: () => void; onSearch: () => void }) {
  const pathname = usePathname();
  const activeGroup = NAV.find((g) => g.items.some((i) => i.href === pathname))?.title;
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const isOpen = (t: string) => open[t] ?? t === activeGroup;
  const filtered = NAV;

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-12 items-center gap-2.5 border-b border-sidebar-border px-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Cosmic" className="h-5 w-auto shrink-0" />
        <span className="whitespace-nowrap text-[11px] text-faint">คู่มือระบบหลังบ้าน</span>
      </div>

      <div className="p-2">
        <button
          onClick={onSearch}
          className="flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-muted px-2.5 text-left text-sm text-faint hover:text-muted-foreground"
        >
          <Search className="size-4" />
          <span className="flex-1">ค้นหาในคู่มือ…</span>
          <kbd className="rounded border border-border px-1 text-[10px] leading-4">Ctrl K</kbd>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4">
        {filtered.map((g) => {
          const Icon = g.icon;
          const single = g.items.length === 1;
          if (single) {
            const item = g.items[0];
            const active = pathname === item.href;
            return (
              <Link
                key={g.title}
                href={item.href}
                onClick={onNavigate}
                className={`flex h-8 items-center gap-2 rounded-md px-2 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""
                }`}
              >
                <Icon className="size-4" />
                {item.title}
              </Link>
            );
          }
          return (
            <div key={g.title} className="mt-0.5">
              <button
                onClick={() => setOpen((o) => ({ ...o, [g.title]: !isOpen(g.title) }))}
                className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <Icon className="size-4" />
                <span className="flex-1">{g.title}</span>
                <ChevronRight className={`size-4 transition-transform ${isOpen(g.title) ? "rotate-90" : ""}`} />
              </button>
              {isOpen(g.title) && (
                <ul className="ml-4 border-l border-sidebar-border pl-2 py-0.5">
                  {g.items.map((i) => {
                    const active = pathname === i.href;
                    return (
                      <li key={i.href}>
                        <Link
                          href={i.href}
                          onClick={onNavigate}
                          className={`relative flex h-7 items-center rounded-md px-2 text-[13px] transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${
                            active ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : ""
                          }`}
                        >
                          {active && (
                            <span className="absolute -left-[9px] top-1.5 bottom-1.5 w-0.5 rounded-full bg-sidebar-primary" />
                          )}
                          {i.title}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border p-3 text-[11px] text-faint">
        เวอร์ชันเอกสาร 1.0 · อัปเดตล่าสุด —
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { dark, toggle } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  useSearchShortcut(useCallback(() => setSearch(true), []));
  const pathname = usePathname();
  const current = FLAT.find((i) => i.href === pathname);
  const [user, setUser] = useState("");
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setUser(j.username))
      .catch(() => {});
  }, []);
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    location.href = "/login";
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Desktop sidebar — 16rem like the source */}
      <aside
        className={`hidden shrink-0 border-r border-sidebar-border transition-[width] duration-200 ease-in-out md:block ${
          collapsed ? "w-0 overflow-hidden border-r-0" : "w-64"
        }`}
      >
        <Sidebar onSearch={() => setSearch(true)} />
      </aside>

      {/* Mobile drawer */}
      {mobile && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobile(false)} />
          <div className="absolute inset-y-0 left-0 w-72 shadow-xl">
            <button
              onClick={() => setMobile(false)}
              className="absolute right-2 top-2 z-10 grid size-8 place-items-center rounded-lg hover:bg-accent"
              aria-label="ปิดเมนู"
            >
              <X className="size-4" />
            </button>
            <Sidebar onNavigate={() => setMobile(false)} onSearch={() => { setMobile(false); setSearch(true); }} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border bg-sidebar px-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              onClick={() => (window.innerWidth < 768 ? setMobile(true) : setCollapsed((c) => !c))}
              className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="สลับเมนู"
            >
              <PanelLeft className="size-4" />
            </button>
            <div className="truncate text-xs text-muted-foreground">
              {current ? (
                <>
                  <span>{current.group}</span>
                  <span className="mx-1.5 text-faint">/</span>
                  <span className="text-foreground">{current.title}</span>
                </>
              ) : (
                "คู่มือการใช้งาน"
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {user && <span className="hidden text-xs text-muted-foreground sm:inline">{user}</span>}
            <button
              onClick={toggle}
              className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="สลับธีม"
            >
              {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <button
              onClick={logout}
              className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-auto p-2 lg:p-4">{children}</main>
        <SearchDialog open={search} onClose={() => setSearch(false)} />
      </div>
    </div>
  );
}
