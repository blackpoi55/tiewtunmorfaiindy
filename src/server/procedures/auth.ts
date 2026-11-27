import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { AppError, audit, proc, requireAccount } from "../core";
import { SESSION_COOKIE, SESSION_DAYS, createSession, hashPassword, verifyPassword } from "../auth";

export const authProcedures = {
  "auth.login": proc("public", z.object({ username: z.string().trim().toLowerCase().min(1).max(40), password: z.string().min(1).max(200) }), async ({ username, password }, ctx) => {
    const { db } = ctx;
    const key = `${username}|${ctx.ip ?? "?"}`;
    const [{ n }] = await db
      .select({ n: count() })
      .from(s.loginFailures)
      .where(and(eq(s.loginFailures.key, key), gt(s.loginFailures.at, new Date(Date.now() - 15 * 60_000))));
    if (n >= 5) throw new AppError("ลองผิดหลายครั้ง กรุณารอ 15 นาที", 429);

    const [acc] = await db.select().from(s.accounts).where(eq(s.accounts.username, username));
    if (!acc || !acc.isActive || !(await verifyPassword(password, acc.passwordHash))) {
      await db.insert(s.loginFailures).values({ key });
      throw new AppError("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง", 401);
    }
    const sid = await createSession(db, acc.id);
    ctx.cookies.set(SESSION_COOKIE, sid, { maxAge: SESSION_DAYS * 86400, httpOnly: true });
    return { role: acc.role, mustChangePassword: acc.mustChangePassword };
  }),

  "auth.logout": proc("public", z.object({}).optional(), async (_i, ctx) => {
    const sid = ctx.cookies.get(SESSION_COOKIE);
    if (sid) await ctx.db.delete(s.authSessions).where(eq(s.authSessions.id, sid));
    ctx.cookies.delete(SESSION_COOKIE);
    return { ok: true };
  }),

  "auth.me": proc("staff", z.object({}).optional(), async (_i, ctx) => requireAccount(ctx)),

  "auth.changePassword": proc(
    "staff",
    z.object({ current: z.string().min(1), next: z.string().min(6, "รหัสผ่านอย่างน้อย 6 ตัว").max(200) }),
    async ({ current, next }, ctx) => {
      const me = requireAccount(ctx);
      const [acc] = await ctx.db.select().from(s.accounts).where(eq(s.accounts.id, me.id));
      if (!(await verifyPassword(current, acc.passwordHash))) throw new AppError("รหัสผ่านเดิมไม่ถูกต้อง");
      await ctx.db
        .update(s.accounts)
        .set({ passwordHash: await hashPassword(next), mustChangePassword: false })
        .where(eq(s.accounts.id, me.id));
      await audit(ctx.db, me, "account.change_password", { type: "account", id: me.id });
      return { ok: true };
    },
  ),
};
