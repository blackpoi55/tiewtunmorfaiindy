import "server-only";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import type { DB } from "@/db";
import * as s from "@/db/schema";
import { token, type Account } from "./core";

export const SESSION_COOKIE = "indy_sid";
export const SESSION_DAYS = 30;

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(db: DB, accountId: number) {
  const sid = token(32);
  await db.insert(s.authSessions).values({
    id: sid,
    accountId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
  });
  return sid;
}

export async function accountFromSession(db: DB, sid: string | undefined): Promise<Account | null> {
  if (!sid) return null;
  const [row] = await db
    .select({
      id: s.accounts.id,
      username: s.accounts.username,
      displayName: s.accounts.displayName,
      role: s.accounts.role,
      mustChangePassword: s.accounts.mustChangePassword,
    })
    .from(s.authSessions)
    .innerJoin(s.accounts, eq(s.accounts.id, s.authSessions.accountId))
    .where(and(eq(s.authSessions.id, sid), gt(s.authSessions.expiresAt, new Date()), eq(s.accounts.isActive, true)));
  if (!row) return null;
  const ks = await db.select({ kitchenId: s.accountKitchens.kitchenId }).from(s.accountKitchens).where(eq(s.accountKitchens.accountId, row.id));
  return { ...row, kitchenIds: ks.map((k) => k.kitchenId) };
}
