"use client";
import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { Monogram } from "@/components/brand";
import { QrImage, tableUrl } from "@/components/qr";
import { Button, FullLoader } from "@/components/ui";
import { useLive } from "@/lib/rpc-client";

/** A4 sheet of table cards (3 × 3) for printing and laminating. */
export default function PrintQrPage() {
  const { data } = useLive("admin.tables", undefined, { pollSec: 120 });
  if (!data) return <FullLoader />;
  const tables = data.tables.filter((t) => t.isActive);
  return (
    <div className="px-4 py-6 sm:px-8 print:p-0">
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link href="/admin/tables" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-cream">
          <ArrowLeft className="size-4" /> โต๊ะ & QR
        </Link>
        <div className="flex-1" />
        <Button onClick={() => window.print()}>
          <Printer className="size-4" /> พิมพ์
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 print:grid-cols-3 print:gap-3">
        {tables.map((t) => (
          <div key={t.id} className="flex break-inside-avoid flex-col items-center gap-3 rounded-3xl border border-[#c9a36a]/50 bg-[#15120f] p-5 text-center print:rounded-2xl print:border-[#8e6f43] print:bg-white">
            <div className="flex items-center gap-2">
              <Monogram size={28} />
              <span className="font-display text-sm text-[#e4c48d] print:text-[#5a4630]">{data.shopName}</span>
            </div>
            <QrImage value={tableUrl(t.qrToken)} className="w-full p-1.5" />
            <div className="font-display text-3xl text-[#f2eadb] print:text-[#111]">{t.name}</div>
            <div className="text-xs tracking-[0.18em] text-[#c9a36a] print:text-[#5a4630]">สแกนเพื่อสั่งอาหาร</div>
          </div>
        ))}
      </div>
    </div>
  );
}
