import type { Metadata } from "next";
import { CustomerApp } from "./customer-app";

export const metadata: Metadata = { title: "สั่งอาหาร", robots: { index: false } };

export default async function Page({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  return <CustomerApp token={token} />;
}
