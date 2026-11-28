import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ServiceWorkerRegistrar } from "@/components/pwa";
import { currentAccount } from "@/server/request";

export const metadata: Metadata = { title: "ติดตั้งแอป & แจ้งเตือน" };

export default async function InstallLayout({ children }: LayoutProps<"/install">) {
  const acc = await currentAccount();
  if (!acc) redirect("/login?next=/install");
  if (acc.mustChangePassword) redirect("/password");
  return (
    <>
      <ServiceWorkerRegistrar />
      {children}
    </>
  );
}
