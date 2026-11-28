import "server-only";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB, DBorTx } from "@/db";
import * as s from "@/db/schema";
import { markChanged } from "./realtime";

export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type Account = {
  id: number;
  username: string;
  displayName: string;
  role: s.Role;
  mustChangePassword: boolean;
  kitchenIds: number[];
};

export type CookieJar = {
  get(name: string): string | undefined;
  set(name: string, value: string, opts: { maxAge: number; httpOnly?: boolean }): void;
  delete(name: string): void;
};

export type Ctx = {
  db: DB;
  account: Account | null;
  ip: string | null;
  userAgent: string | null;
  cookies: CookieJar;
};

export type Access = "public" | "staff" | "kitchen" | "admin";

export type Procedure<I extends z.ZodType, O> = {
  access: Access;
  input: I;
  handler: (input: z.output<I>, ctx: Ctx & { account: Account | null }) => Promise<O>;
};

export function proc<I extends z.ZodType, O>(
  access: Access,
  input: I,
  handler: (input: z.output<I>, ctx: Ctx) => Promise<O>,
): Procedure<I, O> {
  return { access, input, handler };
}

/** For handlers that require a signed-in account. */
export function requireAccount(ctx: Ctx): Account {
  if (!ctx.account) throw new AppError("กรุณาเข้าสู่ระบบ", 401);
  return ctx.account;
}

export const token = (bytes = 16) => randomBytes(bytes).toString("base64url");

/** Tell every screen that something changed. Call inside the same transaction as the write. */
export async function bumpLive(db: DBorTx) {
  markChanged();
  await db
    .update(s.settings)
    .set({ liveVersion: sql`${s.settings.liveVersion} + 1` })
    .where(eq(s.settings.id, 1));
}

export async function getSettings(db: DBorTx) {
  const [row] = await db.select().from(s.settings).where(eq(s.settings.id, 1));
  if (!row) throw new AppError("ระบบยังไม่พร้อม", 500);
  return row;
}

export async function audit(
  db: DBorTx,
  account: Account | null,
  action: string,
  target?: { type: string; id: string | number },
  detail?: Record<string, unknown>,
) {
  await db.insert(s.auditLogs).values({
    accountId: account?.id ?? null,
    action,
    targetType: target?.type ?? null,
    targetId: target ? String(target.id) : null,
    detail: detail ?? null,
  });
}

/** Postgres unique-violation detection (works for pglite and neon). */
export function isUniqueViolation(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; i < 4 && e; i++) {
    if (typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "23505") return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

export const id = z.number().int().positive();
export const shortText = (max: number) => z.string().trim().max(max);
export const requiredText = (max: number, msg = "กรุณากรอกข้อมูล") => z.string().trim().min(1, msg).max(max);
