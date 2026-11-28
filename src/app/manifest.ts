import type { MetadataRoute } from "next";

/** Installable staff app (owner, cashier, kitchens). Opening it lands on "/" which routes by role. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Indy · เตี๋ยวตุ๋นหม้อไฟ",
    short_name: "Indy",
    description: "ระบบหน้าร้าน จอครัว และเช็คบิล ของร้านเตี๋ยวตุ๋นหม้อไฟ Indy",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0e0c0a",
    theme_color: "#0e0c0a",
    lang: "th",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "หน้าร้าน", url: "/admin", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "จอครัว", url: "/kitchen", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "รายงาน", url: "/admin/reports", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
