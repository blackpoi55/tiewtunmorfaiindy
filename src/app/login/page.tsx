"use client";
import { LockKeyhole } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Wordmark } from "@/components/brand";
import { Button, Field, Input } from "@/components/ui";
import { rpc } from "@/lib/rpc-client";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="w-full max-w-sm space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const r = await rpc("auth.login", { username, password });
          const next = params.get("next");
          const dest = r.mustChangePassword ? "/password" : next && next.startsWith("/") && !next.startsWith("//") ? next : r.role === "admin" ? "/admin" : "/kitchen";
          router.replace(dest);
          router.refresh();
        } catch (err) {
          setError((err as Error).message);
          setBusy(false);
        }
      }}
    >
      <Field label="ชื่อผู้ใช้">
        <Input autoFocus autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
      </Field>
      <Field label="รหัสผ่าน">
        <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {error ? <p className="rounded-xl border border-chili/40 bg-chili/10 px-3.5 py-2.5 text-sm text-[#f6b4a5]">{error}</p> : null}
      <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!username || !password}>
        <LockKeyhole className="size-4" /> เข้าสู่ระบบ
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="grain flex min-h-dvh flex-col items-center justify-center gap-10 px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <Wordmark size="lg" sub="สำหรับพนักงาน" />
      </div>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
