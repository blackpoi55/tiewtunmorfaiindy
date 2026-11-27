"use client";
import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Wordmark } from "@/components/brand";
import { Button, Field, Input, useToast } from "@/components/ui";
import { rpc } from "@/lib/rpc-client";

export default function PasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = again.length > 0 && next !== again;

  return (
    <main className="grain flex min-h-dvh flex-col items-center justify-center gap-10 px-6">
      <Wordmark size="md" sub="ตั้งรหัสผ่านใหม่" />
      <form
        className="w-full max-w-sm space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await rpc("auth.changePassword", { current, next });
            const me = await rpc("auth.me");
            toast.ok("เปลี่ยนรหัสผ่านแล้ว");
            router.replace(me.role === "admin" ? "/admin" : "/kitchen");
            router.refresh();
          } catch (err) {
            toast.error((err as Error).message);
            setBusy(false);
          }
        }}
      >
        <Field label="รหัสผ่านปัจจุบัน">
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="รหัสผ่านใหม่" hint="อย่างน้อย 6 ตัว">
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="ยืนยันรหัสผ่านใหม่" hint={mismatch ? <span className="text-chili">ไม่ตรงกัน</span> : undefined}>
          <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!current || next.length < 6 || next !== again}>
          <KeyRound className="size-4" /> บันทึก
        </Button>
      </form>
    </main>
  );
}
