import Link from "next/link";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { currentAccount } from "@/server/request";

export default async function Home() {
  const acc = await currentAccount();
  if (acc) redirect(acc.mustChangePassword ? "/password" : acc.role === "admin" ? "/admin" : "/kitchen");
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
