import "server-only";
import { cookies, headers } from "next/headers";
import { getDb } from "@/db";
import { accountFromSession, SESSION_COOKIE } from "./auth";
import type { Ctx } from "./core";

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || null;
  return h.get("x-real-ip");
}

export async function buildCtx(): Promise<Ctx> {
  const db = await getDb();
  const jar = await cookies();
  const h = await headers();
  const secure = process.env.NODE_ENV === "production";
  const account = await accountFromSession(db, jar.get(SESSION_COOKIE)?.value);
  return {
    db,
    account,
    ip: await clientIp(),
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    cookies: {
      get: (n) => jar.get(n)?.value,
      set: (n, v, o) => jar.set(n, v, { maxAge: o.maxAge, httpOnly: o.httpOnly ?? true, secure, sameSite: "lax", path: "/" }),
      delete: (n) => jar.delete(n),
    },
  };
}

/** Current signed-in account for server components / layouts. */
export async function currentAccount() {
  const db = await getDb();
  const jar = await cookies();
  return accountFromSession(db, jar.get(SESSION_COOKIE)?.value);
}
