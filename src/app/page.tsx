import { Database } from "lucide-react";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Wordmark } from "@/components/brand";
import { DatabaseNotConfiguredError } from "@/db";
import { currentAccount } from "@/server/request";

export default async function Home() {
  await connection(); // always render per request (reads the session cookie + database)
  let acc: Awaited<ReturnType<typeof currentAccount>> = null;
  let setupError: string | null = null;
  try {
    acc = await currentAccount();
  } catch (err) {
    unstable_rethrow(err);
    console.error("[home] database unavailable", err);
    setupError = err instanceof DatabaseNotConfiguredError ? "ยังไม่ได้เชื่อมฐานข้อมูล (DATABASE_URL)" : "เชื่อมต่อฐานข้อมูลไม่ได้";
  }
  if (acc) redirect(acc.mustChangePassword ? "/password" : acc.role === "admin" ? "/admin" : "/kitchen");

  if (setupError) {
    return (
      <main className="grain flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
        <Wordmark size="lg" />
        <div className="grid size-16 place-items-center rounded-full border border-amber/40 bg-amber/10 text-amber">
          <Database className="size-7" strokeWidth={1.5} />
        </div>
        <h1 className="font-display text-2xl text-cream">ระบบยังไม่พร้อมใช้งาน</h1>
        <p className="max-w-sm text-cream-2">{setupError}</p>
        <p className="max-w-sm text-sm text-muted">ผู้ดูแลระบบ: ใส่ค่า DATABASE_URL ของ Neon ใน Vercel → Settings → Environment Variables แล้ว Redeploy</p>
      </main>
    );
  }

  return (
    <main className="grain flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <Wordmark size="lg" sub="Indy · ตลาดทับช้าง" />
      <div className="ornament w-56 text-xs">
        <span>✦</span>
      </div>
      <p className="max-w-xs text-cream-2">สแกน QR ที่โต๊ะเพื่อสั่งอาหาร</p>
      <Link href="/login" className="text-sm text-muted underline-offset-4 hover:text-brass hover:underline">
        สำหรับพนักงาน
      </Link>
    </main>
  );
}
