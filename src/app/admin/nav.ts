import { BellRing, BookOpen, ChartColumn, ChefHat, History, LayoutGrid, MonitorSmartphone, QrCode, Settings, ShieldBan, UtensilsCrossed, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; mobile?: boolean };

export const NAV: NavItem[] = [
  { href: "/admin", label: "หน้าร้าน", icon: LayoutGrid, mobile: true },
  { href: "/admin/menu", label: "เมนู", icon: UtensilsCrossed, mobile: true },
  { href: "/admin/reports", label: "รายงาน", icon: ChartColumn, mobile: true },
  { href: "/admin/guide", label: "คู่มือใช้งาน", icon: BookOpen },
  { href: "/install", label: "ติดตั้งแอป & แจ้งเตือน", icon: BellRing },
  { href: "/admin/tables", label: "โต๊ะ & QR", icon: QrCode },
  { href: "/admin/kitchens", label: "ครัว", icon: ChefHat },
  { href: "/admin/accounts", label: "บัญชีพนักงาน", icon: Users },
  { href: "/admin/blocks", label: "เครื่องที่บล็อก", icon: ShieldBan },
  { href: "/admin/audit", label: "ประวัติการทำงาน", icon: History },
  { href: "/admin/settings", label: "ตั้งค่าร้าน", icon: Settings },
  { href: "/kitchen", label: "จอครัว", icon: MonitorSmartphone },
];
