"use client";
import { ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { rpc } from "@/lib/rpc-client";
import { NAV } from "../nav";
import { PageHeader } from "../shell";

export default function MorePage() {
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="เพิ่มเติม" />
      <div className="mx-4 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-ink-900/70">
        {NAV.filter((n) => !n.mobile).map((n) => {
          const Icon = n.icon;
          return (
            <Link key={n.href} href={n.href} className="flex items-center gap-4 px-5 py-4 transition hover:bg-ink-850">
              <Icon className="size-5 text-brass" strokeWidth={1.6} />
              <span className="flex-1">{n.label}</span>
              <ChevronRight className="size-4 text-muted" />
            </Link>
          );
        })}
        <button
          onClick={async () => {
            await rpc("auth.logout");
            window.location.href = "/login";
          }}
          className="flex w-full items-center gap-4 px-5 py-4 text-left text-cream-2 transition hover:bg-ink-850"
        >
          <LogOut className="size-5 text-muted" strokeWidth={1.6} />
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
}
