import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAccount } from "@/server/request";
import { ServiceWorkerRegistrar } from "@/components/pwa";
import { AdminShell } from "./shell";

export const metadata: Metadata = { title: { default: "แอดมิน", template: "%s · แอดมิน Indy" } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const acc = await currentAccount();
  if (!acc) redirect("/login?next=/admin");
  if (acc.mustChangePassword) redirect("/password");
  if (acc.role !== "admin") redirect("/kitchen");
  return (
    <AdminShell name={acc.displayName}>
      <ServiceWorkerRegistrar />
      {children}
    </AdminShell>
  );
}
