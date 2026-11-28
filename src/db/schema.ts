import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/* ---------- shop settings (single row, id = 1) ---------- */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  shopName: text("shop_name").notNull().default("เตี๋ยวตุ๋นหม้อไฟ Indy"),
  branchName: text("branch_name").notNull().default("ตลาดทับช้าง สาขา 628"),
  promptpayId: text("promptpay_id").notNull().default(""),
  promptpayName: text("promptpay_name").notNull().default(""),
  qrMode: text("qr_mode").$type<"fixed" | "per_session">().notNull().default("fixed"),
  idleHours: integer("idle_hours").notNull().default(4),
  rateOrdersPer5Min: integer("rate_orders_per_5min").notNull().default(5),
  maxPendingItemsPerTable: integer("max_pending_items_per_table").notNull().default(40),
  pollStaffSec: integer("poll_staff_sec").notNull().default(5),
  pollCustomerSec: integer("poll_customer_sec").notNull().default(15),
  liveVersion: bigint("live_version", { mode: "number" }).notNull().default(0),
});

/* ---------- staff ---------- */
export type Role = "admin" | "kitchen";

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").$type<Role>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const accountKitchens = pgTable(
  "account_kitchens",
  {
    accountId: integer("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    kitchenId: integer("kitchen_id").notNull().references(() => kitchens.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.kitchenId] })],
);

export const authSessions = pgTable("auth_sessions", {
  id: text("id").primaryKey(),
  accountId: integer("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const loginFailures = pgTable(
  "login_failures",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull(),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("login_failures_key_idx").on(t.key, t.at)],
);

/* ---------- menu ---------- */
export const kitchens = pgTable("kitchens", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  lateMinutes: integer("late_minutes").notNull().default(15),
  isActive: boolean("is_active").notNull().default(true),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  sort: integer("sort").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export type MenuStatus = "available" | "sold_out" | "hidden";
export type SellWindow = [string, string];

export const menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  kitchenId: integer("kitchen_id").notNull().references(() => kitchens.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  basePrice: integer("base_price").notNull(),
  imageUrl: text("image_url"),
  status: text("status").$type<MenuStatus>().notNull().default("available"),
  sellWindows: jsonb("sell_windows").$type<SellWindow[] | null>(),
  sort: integer("sort").notNull().default(0),
});

export const optionGroups = pgTable("option_groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  minSelect: integer("min_select").notNull().default(1),
  maxSelect: integer("max_select").notNull().default(1),
  allowRepeat: boolean("allow_repeat").notNull().default(false),
});

export const optionChoices = pgTable("option_choices", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull().references(() => optionGroups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  priceDelta: integer("price_delta").notNull().default(0),
  isSoldOut: boolean("is_sold_out").notNull().default(false),
  sort: integer("sort").notNull().default(0),
});

export const menuItemOptionGroups = pgTable(
  "menu_item_option_groups",
  {
    menuItemId: integer("menu_item_id").notNull().references(() => menuItems.id, { onDelete: "cascade" }),
    groupId: integer("group_id").notNull().references(() => optionGroups.id, { onDelete: "cascade" }),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.menuItemId, t.groupId] })],
);

/* ---------- tables & sessions ---------- */
export const diningTables = pgTable("dining_tables", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  qrToken: text("qr_token").notNull().unique(),
});

export const tableSessions = pgTable(
  "table_sessions",
  {
    id: serial("id").primaryKey(),
    tableId: integer("table_id").notNull().references(() => diningTables.id),
    qrToken: text("qr_token").unique(),
    status: text("status").$type<"open" | "closed">().notNull().default("open"),
    openedAt: ts("opened_at").notNull().defaultNow(),
    openedBy: integer("opened_by").references(() => accounts.id),
    closedAt: ts("closed_at"),
    closedBy: integer("closed_by").references(() => accounts.id),
    lastActivityAt: ts("last_activity_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("one_open_session_per_table").on(t.tableId).where(sql`status = 'open'`)],
);

/* ---------- abuse protection ---------- */
export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey(),
    firstSeenAt: ts("first_seen_at").notNull().defaultNow(),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    lastIp: text("last_ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("devices_ip_idx").on(t.lastIp)],
);

export const deviceBlocks = pgTable("device_blocks", {
  id: serial("id").primaryKey(),
  deviceId: uuid("device_id").notNull().references(() => devices.id),
  reason: text("reason").notNull(),
  note: text("note").notNull().default(""),
  ipAtBlock: text("ip_at_block"),
  userAgentAtBlock: text("user_agent_at_block"),
  tableId: integer("table_id").references(() => diningTables.id),
  blockedBy: integer("blocked_by").references(() => accounts.id),
  blockedAt: ts("blocked_at").notNull().defaultNow(),
  unblockedBy: integer("unblocked_by").references(() => accounts.id),
  unblockedAt: ts("unblocked_at"),
});

export const ipBlocks = pgTable("ip_blocks", {
  id: serial("id").primaryKey(),
  ip: text("ip").notNull(),
  reason: text("reason").notNull(),
  blockedBy: integer("blocked_by").references(() => accounts.id),
  blockedAt: ts("blocked_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
});

export const blockAlerts = pgTable("block_alerts", {
  id: serial("id").primaryKey(),
  deviceId: uuid("device_id").notNull(),
  blockId: integer("block_id").notNull().references(() => deviceBlocks.id),
  kind: text("kind").$type<"blocked" | "possible_match">().notNull(),
  tableId: integer("table_id").references(() => diningTables.id),
  ip: text("ip"),
  createdAt: ts("created_at").notNull().defaultNow(),
  acknowledgedBy: integer("acknowledged_by").references(() => accounts.id),
  acknowledgedAt: ts("acknowledged_at"),
});

/* ---------- orders ---------- */
export type OptionSnapshot = { group: string; choice: string; count: number; priceDelta: number };
export type ItemStatus = "new" | "cooking" | "done" | "cancelled";

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    tableSessionId: integer("table_session_id").notNull().references(() => tableSessions.id),
    deviceId: uuid("device_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("orders_session_idx").on(t.tableSessionId), index("orders_device_idx").on(t.deviceId, t.createdAt)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id").notNull().references(() => orders.id),
    menuItemId: integer("menu_item_id").references(() => menuItems.id, { onDelete: "set null" }),
    kitchenId: integer("kitchen_id").notNull().references(() => kitchens.id),
    nameSnapshot: text("name_snapshot").notNull(),
    optionsSnapshot: jsonb("options_snapshot").$type<OptionSnapshot[]>().notNull().default([]),
    unitPrice: integer("unit_price").notNull(),
    qty: integer("qty").notNull(),
    note: text("note").notNull().default(""),
    status: text("status").$type<ItemStatus>().notNull().default("new"),
    cancelReason: text("cancel_reason"),
    cancelledBy: integer("cancelled_by").references(() => accounts.id),
    cancelledAt: ts("cancelled_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("order_items_kitchen_status_idx").on(t.kitchenId, t.status), index("order_items_order_idx").on(t.orderId)],
);

/* ---------- payments ---------- */
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    tableSessionId: integer("table_session_id").notNull().references(() => tableSessions.id),
    method: text("method").$type<"cash" | "transfer">().notNull(),
    amount: integer("amount").notNull(),
    cashReceived: integer("cash_received"),
    changeGiven: integer("change_given"),
    slipUrl: text("slip_url"),
    slipRef: text("slip_ref"),
    slipVerified: boolean("slip_verified").notNull().default(false),
    receivedBy: integer("received_by").references(() => accounts.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    voidedBy: integer("voided_by").references(() => accounts.id),
    voidedAt: ts("voided_at"),
    voidReason: text("void_reason"),
  },
  (t) => [
    uniqueIndex("payments_slip_ref_active").on(t.slipRef).where(sql`slip_ref is not null and voided_at is null`),
    index("payments_created_idx").on(t.createdAt),
    index("payments_session_idx").on(t.tableSessionId),
  ],
);

export const paymentItems = pgTable(
  "payment_items",
  {
    paymentId: integer("payment_id").notNull().references(() => payments.id),
    orderItemId: integer("order_item_id").notNull().references(() => orderItems.id),
    qty: integer("qty").notNull(),
    amount: integer("amount").notNull(),
  },
  (t) => [primaryKey({ columns: [t.paymentId, t.orderItemId] })],
);

/* ---------- push notifications ---------- */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id").notNull().references(() => accounts.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    notifyOrders: boolean("notify_orders").notNull().default(true),
    notifyAlerts: boolean("notify_alerts").notNull().default(true),
    userAgent: text("user_agent"),
    createdAt: ts("created_at").notNull().defaultNow(),
    lastSentAt: ts("last_sent_at"),
  },
  (t) => [index("push_subs_account_idx").on(t.accountId)],
);

/* ---------- audit ---------- */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id").references(() => accounts.id),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);
