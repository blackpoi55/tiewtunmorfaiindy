import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { proc } from "./core";
import { authProcedures } from "./procedures/auth";
import { customerProcedures } from "./procedures/customer";
import { kitchenProcedures } from "./procedures/kitchen";
import { floorProcedures } from "./procedures/floor";
import { manageProcedures } from "./procedures/manage";
import { pushProcedures } from "./procedures/push";

export const registry = {
  "live.version": proc("public", z.object({}).optional(), async (_i, ctx) => {
    const [row] = await ctx.db.select({ v: s.settings.liveVersion }).from(s.settings).where(eq(s.settings.id, 1));
    return { v: row?.v ?? 0 };
  }),
  ...authProcedures,
  ...customerProcedures,
  ...kitchenProcedures,
  ...floorProcedures,
  ...manageProcedures,
  ...pushProcedures,
};

export type Registry = typeof registry;
