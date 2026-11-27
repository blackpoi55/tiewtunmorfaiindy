"use client";
import { Ellipsis, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { cn } from "@/components/ui";
import { rpc } from "@/lib/rpc-client";
import { NAV } from "./nav";

const isActive = (path: string, href: string) => (href === "/admin" ? path === "/admin" || path.startsWith("/admin/s/") : path.startsWith(href));

export function AdminShell({ name, children }: { name: string; children: ReactNode }) {
  const path = usePathname();
  const logout = async () => {
    await rpc("auth.logout");
    window.location.href = "/login";
  };
  return (
    <div className="min-h-dvh lg:pl-64 print:pl-0">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-ink-950/95 lg:flex">
        <div className="px-5 pt-6 pb-8">
          <Wordmark size="sm" sub="Indy · หลังร้าน" />
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map((n) => {
            const on = isActive(path, n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition",
                  on ? "bg-ink-800 text-cream" : "text-cream-2 hover:bg-ink-900 hover:text-cream",
                )}
              >
                <Icon className={cn("size-[18px]", on ? "text-brass" : "text-muted")} strokeWidth={1.7} />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-3 border-t border-line px-5 py-4">
          <div className="grid size-9 place-items-center rounded-full bg-ink-800 font-display text-brass">{name.slice(0, 1)}</div>
          <div className="min-w-0 flex-1 truncate text-sm text-cream-2">{name}</div>
          <button onClick={logout} aria-label="ออกจากระบบ" className="rounded-lg p-2 text-muted hover:bg-ink-800 hover:text-cream">
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>

      <div className="pb-24 lg:pb-0">{children}</div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-4">
          {NAV.filter((n) => n.mobile).map((n) => {
            const on = isActive(path, n.href);
            const Icon = n.icon;
            return (
              <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", on ? "text-brass-hi" : "text-muted")}>
                <Icon className="size-5" strokeWidth={1.7} />
                {n.label}
              </Link>
            );
          })}
          <Link
            href="/admin/more"
            className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", !NAV.some((n) => n.mobile && isActive(path, n.href)) ? "text-brass-hi" : "text-muted")}
          >
            <Ellipsis className="size-5" />
            เพิ่มเติม
          </Link>
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({ title, sub, actions, back }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-3 px-4 pt-6 pb-5 sm:px-8 lg:pt-8">
      <div className="min-w-0 flex-1">
        {back}
        <h1 className="font-display text-[28px] leading-tight text-cream sm:text-[32px]">{title}</h1>
        {sub ? <div className="mt-1 text-sm text-muted">{sub}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
