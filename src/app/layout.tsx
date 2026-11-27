import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import { ToastProvider } from "@/components/ui";
import "./globals.css";

const serif = Noto_Serif_Thai({ variable: "--font-serif-thai", subsets: ["thai", "latin"], display: "swap" });
const sans = IBM_Plex_Sans_Thai({ variable: "--font-plex-thai", subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "เตี๋ยวตุ๋นหม้อไฟ Indy", template: "%s · Indy" },
  description: "สั่งอาหารที่โต๊ะ เตี๋ยวตุ๋นหม้อไฟ Indy ตลาดทับช้าง",
};

export const viewport: Viewport = {
  themeColor: "#0e0c0a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${serif.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
