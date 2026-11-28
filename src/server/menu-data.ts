import "server-only";
import { asc, inArray } from "drizzle-orm";
import type { DBorTx } from "@/db";
import * as s from "@/db/schema";
import type { PricingGroup } from "@/lib/pricing";
import { isWithinSellWindows } from "@/lib/time";

export type MenuGroup = PricingGroup & { choices: (PricingGroup["choices"][number] & { sort: number })[] };
export type MenuItemDTO = {
  id: number;
  categoryId: number;
  kitchenId: number;
  name: string;
  description: string;
  basePrice: number;
  imageUrl: string | null;
  status: s.MenuStatus;
  sellWindows: s.SellWindow[] | null;
  sort: number;
  groupIds: number[];
  available: boolean;
};

/** menu item id -> image url, for showing dish pictures next to ordered items */
export async function menuImages(db: DBorTx, ids: (number | null)[]): Promise<Map<number, string | null>> {
  const uniq = [...new Set(ids.filter((x): x is number => !!x))];
  if (!uniq.length) return new Map();
  const rows = await db.select({ id: s.menuItems.id, url: s.menuItems.imageUrl }).from(s.menuItems).where(inArray(s.menuItems.id, uniq));
  return new Map(rows.map((r) => [r.id, r.url]));
}

/** Option groups (with choices) keyed by id. */
export async function loadGroups(db: DBorTx, ids?: number[]): Promise<Map<number, MenuGroup>> {
  const groups = ids
    ? ids.length
      ? await db.select().from(s.optionGroups).where(inArray(s.optionGroups.id, ids))
      : []
    : await db.select().from(s.optionGroups).orderBy(asc(s.optionGroups.id));
  const gids = groups.map((g) => g.id);
  const choices = gids.length
    ? await db.select().from(s.optionChoices).where(inArray(s.optionChoices.groupId, gids)).orderBy(asc(s.optionChoices.sort), asc(s.optionChoices.id))
    : [];
  const map = new Map<number, MenuGroup>();
  for (const g of groups) {
    map.set(g.id, {
      id: g.id,
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      allowRepeat: g.allowRepeat,
      choices: choices
        .filter((c) => c.groupId === g.id)
        .map((c) => ({ id: c.id, name: c.name, priceDelta: c.priceDelta, isSoldOut: c.isSoldOut, sort: c.sort })),
    });
  }
  return map;
}

export async function loadMenu(db: DBorTx, opts: { forCustomer: boolean }) {
  const now = new Date();
  const [cats, items, links] = await Promise.all([
    db.select().from(s.categories).orderBy(asc(s.categories.sort), asc(s.categories.id)),
    db.select().from(s.menuItems).orderBy(asc(s.menuItems.sort), asc(s.menuItems.id)),
    db.select().from(s.menuItemOptionGroups).orderBy(asc(s.menuItemOptionGroups.sort)),
  ]);
  const groups = await loadGroups(db);
  const kitchens = await db.select().from(s.kitchens);
  const activeKitchens = new Set(kitchens.filter((k) => k.isActive).map((k) => k.id));

  const itemDtos: MenuItemDTO[] = items.map((m) => ({
    id: m.id,
    categoryId: m.categoryId,
    kitchenId: m.kitchenId,
    name: m.name,
    description: m.description,
    basePrice: m.basePrice,
    imageUrl: m.imageUrl,
    status: m.status,
    sellWindows: m.sellWindows ?? null,
    sort: m.sort,
    groupIds: links.filter((l) => l.menuItemId === m.id).map((l) => l.groupId),
    available: m.status === "available" && isWithinSellWindows(m.sellWindows, now) && activeKitchens.has(m.kitchenId),
  }));

  const categories = cats
    .filter((c) => !opts.forCustomer || c.isActive)
    .map((c) => ({
      id: c.id,
      name: c.name,
      subtitle: c.subtitle,
      sort: c.sort,
      isActive: c.isActive,
      items: itemDtos.filter((i) => i.categoryId === c.id && (!opts.forCustomer || (i.status !== "hidden" && activeKitchens.has(i.kitchenId)))),
    }))
    .filter((c) => !opts.forCustomer || c.items.length > 0);

  const usedGroupIds = new Set(itemDtos.flatMap((i) => i.groupIds));
  const groupList = [...groups.values()].filter((g) => !opts.forCustomer || usedGroupIds.has(g.id));
  return { categories, groups: groupList, kitchens };
}
