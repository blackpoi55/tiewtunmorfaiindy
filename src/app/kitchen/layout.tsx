import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ServiceWorkerRegistrar } from "@/components/pwa";
import { currentAccount } from "@/server/request";

export const metadata: Metadata = { title: "ครัว" };

export default async function KitchenLayout({ children }: LayoutProps<"/kitchen">) {
  const acc = await currentAccount();
  if (!acc) redirect("/login?next=/kitchen");
  if (acc.mustChangePassword) redirect("/password");
  return (
    <>
      <ServiceWorkerRegistrar />
      {children}
    </>
  );
}
