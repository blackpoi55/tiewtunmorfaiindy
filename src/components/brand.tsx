import clsx from "clsx";
import { Beer, CookingPot, CupSoda, Salad, Soup, Utensils, Wheat, type LucideIcon } from "lucide-react";

/** Wordmark: serif Thai name with a small brass "Indy" monogram. */
export function Wordmark({ className, size = "md", sub }: { className?: string; size?: "sm" | "md" | "lg"; sub?: string }) {
  return (
    <div className={clsx("flex items-center gap-3", className)}>
      <Monogram size={size === "lg" ? 52 : size === "md" ? 40 : 32} />
      <div className="leading-tight">
        <div className={clsx("font-display text-cream", size === "lg" ? "text-2xl" : size === "md" ? "text-lg" : "text-base")}>เตี๋ยวตุ๋นหม้อไฟ</div>
        {sub ? <div className="text-[11px] tracking-[0.18em] text-brass uppercase">{sub}</div> : null}
      </div>
    </div>
  );
}

export function Monogram({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="mg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e4c48d" />
          <stop offset="1" stopColor="#8e6f43" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22.5" fill="#15120f" stroke="url(#mg)" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="19" fill="none" stroke="#c9a36a" strokeOpacity=".25" strokeWidth=".8" />
      {/* steam */}
      <path d="M19 12c-1.6 1.6 1.6 3.2 0 4.8M24 10.5c-1.6 1.6 1.6 3.2 0 4.8M29 12c-1.6 1.6 1.6 3.2 0 4.8" stroke="url(#mg)" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      {/* pot */}
      <path d="M12.5 22.5h23c0 6.6-5.1 11.5-11.5 11.5S12.5 29.1 12.5 22.5z" fill="url(#mg)" />
      <path d="M10 22.5h28" stroke="url(#mg)" strokeWidth="1.4" strokeLinecap="round" />
      <text x="24" y="31" textAnchor="middle" fontFamily="Georgia, serif" fontSize="7.5" fontStyle="italic" fill="#15120f">Indy</text>
      <path d="M18 37.5h12" stroke="url(#mg)" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

const ICONS: Record<string, LucideIcon> = { beer: Beer, drink: CupSoda, yum: Salad, pot: CookingPot, rice: Wheat, noodle: Soup, other: Utensils };

function iconKey(category: string, name: string): string {
  const t = `${category} ${name}`;
  if (/เบียร์/.test(t)) return "beer";
  if (/เครื่องดื่ม|น้ำ|ชา|โอเลี้ยง|กระเจี๊ยบ/.test(name) || /เครื่องดื่ม/.test(category)) return "drink";
  if (/ยำ/.test(t)) return "yum";
  if (/หม้อไฟ/.test(t)) return "pot";
  if (/ข้าว/.test(t)) return "rice";
  if (/ก๋วยเตี๋ยว|ลวก|เส้น|เกาเหลา/.test(t)) return "noodle";
  return "other";
}

/** Image of a dish, or an elegant line-art tile when the shop hasn't uploaded a photo yet. */
export function DishArt({ src, name, category, className, rounded = "rounded-2xl" }: { src?: string | null; name: string; category: string; className?: string; rounded?: string }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name} loading="lazy" className={clsx("object-cover", rounded, className)} />
    );
  }
  const Icon = ICONS[iconKey(category, name)];
  return (
    <div
      aria-hidden
      className={clsx("relative grid place-items-center overflow-hidden border border-line", rounded, className)}
      style={{ background: "radial-gradient(120% 90% at 30% 15%, #2b231b 0%, #1a1612 55%, #120f0c 100%)" }}
    >
      <div className="absolute top-1/2 left-1/2 aspect-square h-[80%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brass/10" />
      <div className="absolute top-1/2 left-1/2 aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brass/[0.06]" />
      <Icon className="relative aspect-square h-[38%] w-auto text-brass/80" strokeWidth={1.1} />
    </div>
  );
}
