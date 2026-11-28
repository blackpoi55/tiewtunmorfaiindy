/**
 * Generates the placeholder dish illustrations in public/menu-art/*.svg
 * (top-down, one consistent style, matching the site's ink + brass palette).
 *   npx tsx scripts/gen-menu-art.ts
 * The shop replaces any of them by uploading a real photo in /admin/menu.
 */
import fs from "node:fs";
import path from "node:path";
import { MENU_ART } from "../src/db/menu-art-map";

/* ---------- tiny deterministic RNG so every dish looks the same on every run ---------- */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}
type R = () => number;
const f = (n: number) => n.toFixed(1);

/** random point inside a ring [r0, r1] around (cx, cy) */
function inRing(r: R, cx: number, cy: number, r0: number, r1: number) {
  const a = r() * Math.PI * 2;
  const d = r0 + Math.sqrt(r()) * (r1 - r0);
  return [cx + Math.cos(a) * d, cy + Math.sin(a) * d] as const;
}

/* ---------- shared defs ---------- */
const DEFS = `
<defs>
  <radialGradient id="bg" cx="38%" cy="28%" r="85%"><stop offset="0" stop-color="#2d241c"/><stop offset=".55" stop-color="#1a1612"/><stop offset="1" stop-color="#0f0c0a"/></radialGradient>
  <radialGradient id="ceramic" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#faf4e8"/><stop offset=".8" stop-color="#e9dfcc"/><stop offset="1" stop-color="#cfc2aa"/></radialGradient>
  <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d39a"/><stop offset=".45" stop-color="#c9a36a"/><stop offset="1" stop-color="#7a5a32"/></linearGradient>
  <radialGradient id="coal" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffcf6a"/><stop offset=".45" stop-color="#f0702a"/><stop offset="1" stop-color="#3a1208"/></radialGradient>
  <radialGradient id="gloss" cx="35%" cy="30%" r="60%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
  <filter id="steam"><feGaussianBlur stdDeviation="5"/></filter>
</defs>`;

const frame = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">${DEFS}<rect width="600" height="600" fill="url(#bg)"/>${body}</svg>`;

const shadow = (cx: number, cy: number, rx: number, ry: number) => `<ellipse cx="${cx + 10}" cy="${cy + 18}" rx="${rx}" ry="${ry}" fill="#000" opacity=".55" filter="url(#shadow)"/>`;

function steam(r: R, cx: number, cy: number) {
  let s = "";
  for (let i = 0; i < 3; i++) {
    const x = cx - 50 + i * 50 + (r() - 0.5) * 20;
    s += `<path d="M${f(x)} ${cy + 40} c -22 -30 22 -50 0 -85 c -18 -28 18 -45 2 -75" stroke="#fff" stroke-opacity=".16" stroke-width="16" fill="none" stroke-linecap="round" filter="url(#steam)"/>`;
  }
  return s;
}

/* ---------- ingredients (drawn at x,y with random rotation) ---------- */
type Meat = "stew" | "beefstew" | "slice" | "beefslice" | "softpork" | "liver" | "ball" | "beefball" | "tripe" | "belly" | "minced";
function meat(r: R, kind: Meat, x: number, y: number, s = 1) {
  const rot = f(r() * 360);
  const t = `transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})"`;
  switch (kind) {
    case "stew":
      return `<g ${t}><rect x="-22" y="-16" width="44" height="32" rx="11" fill="#7a4220"/><rect x="-22" y="-16" width="44" height="12" rx="6" fill="#9a5a2c"/><rect x="-18" y="-13" width="18" height="6" rx="3" fill="#c98a4e" opacity=".7"/></g>`;
    case "beefstew":
      return `<g ${t}><rect x="-21" y="-17" width="42" height="34" rx="12" fill="#4e2414"/><path d="M-18 -4 h36" stroke="#7a3e22" stroke-width="5" stroke-linecap="round"/><rect x="-16" y="-14" width="14" height="5" rx="2.5" fill="#9c5a32" opacity=".7"/></g>`;
    case "slice":
      return `<g ${t}><path d="M-34 -14 q 34 -14 68 0 q 6 14 0 28 q -34 12 -68 0 q -6 -14 0 -28z" fill="#c98c78"/><path d="M-28 -6 q 28 -8 56 0" stroke="#efd2c4" stroke-width="4" fill="none" opacity=".8"/></g>`;
    case "beefslice":
      return `<g ${t}><path d="M-36 -14 q 36 -16 72 0 q 6 14 0 28 q -36 12 -72 0 q -6 -14 0 -28z" fill="#a53a32"/><path d="M-28 -4 q 12 -6 24 2 q 12 6 26 -2" stroke="#f0c9be" stroke-width="3" fill="none" opacity=".75"/><path d="M-20 8 q 10 -3 22 2" stroke="#f0c9be" stroke-width="2" fill="none" opacity=".6"/></g>`;
    case "softpork":
      return `<g ${t}><ellipse rx="30" ry="18" fill="#e6b9a6"/><ellipse rx="22" ry="11" fill="#f2cdbd"/></g>`;
    case "liver":
      return `<g ${t}><path d="M-30 -12 q 30 -12 60 0 q 4 12 0 24 q -30 10 -60 0 q -4 -12 0 -24z" fill="#5a2418"/><path d="M-22 -6 q 20 -6 40 0" stroke="#8a3e2c" stroke-width="3" fill="none"/></g>`;
    case "ball":
      return `<g ${t}><circle r="18" fill="#d9c6a6"/><circle r="18" fill="url(#gloss)"/><circle cx="5" cy="6" r="2" fill="#b29a74"/><circle cx="-6" cy="2" r="1.6" fill="#b29a74"/></g>`;
    case "beefball":
      return `<g ${t}><circle r="18" fill="#8a6650"/><circle r="18" fill="url(#gloss)"/><circle cx="5" cy="6" r="2" fill="#5e4232"/><circle cx="-6" cy="1" r="1.6" fill="#5e4232"/></g>`;
    case "tripe":
      return `<g ${t}><path d="M-34 -10 q 8 -10 17 0 q 8 10 17 0 q 8 -10 17 0 q 8 10 17 0 v 20 q -8 10 -17 0 q -8 -10 -17 0 q -8 10 -17 0 q -8 -10 -17 0z" fill="#e8dcc4"/><path d="M-30 0 h60" stroke="#c9b894" stroke-width="2" stroke-dasharray="3 4"/></g>`;
    case "belly":
      return `<g ${t}><rect x="-32" y="-16" width="64" height="32" rx="6" fill="#f3e3d0"/><rect x="-32" y="-7" width="64" height="9" fill="#c98c78"/><rect x="-32" y="-16" width="64" height="6" rx="3" fill="#b06a46"/></g>`;
    case "minced":
      return `<g ${t}><circle r="7" fill="#6b3820"/><circle cx="9" cy="4" r="6" fill="#7e4426"/><circle cx="-7" cy="6" r="5" fill="#5a2e18"/></g>`;
  }
}

function greens(r: R, x: number, y: number) {
  const rot = f(r() * 360);
  const pick = r();
  if (pick < 0.4)
    // scallion rings
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><circle r="6" fill="none" stroke="#7fbf4f" stroke-width="3"/></g>`;
  if (pick < 0.75)
    // cilantro / basil leaf
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><path d="M0 0 q 10 -14 22 0 q -10 14 -22 0z" fill="#5f9e3a"/><path d="M2 0 h18" stroke="#8cc46a" stroke-width="1.2"/></g>`;
  // bean sprout
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><path d="M0 0 q 14 6 30 0" stroke="#f3ecd6" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="30" cy="0" r="3.5" fill="#e9d98e"/></g>`;
}

const garlic = (r: R, x: number, y: number) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(2 + r() * 2)}" fill="#e3b55c"/>`;
const chili = (r: R, x: number, y: number) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.5 + r() * 2)}" fill="#d23a22"/>`;

function noodleStrands(r: R, cx: number, cy: number, rad: number, color = "#f1e3c0", width = 6, n = 26, inner = 0) {
  // a curly nest: wobbly arcs around the centre, each with a darker under-stroke for depth
  const r0 = inner || rad * 0.12;
  let under = "";
  let over = "";
  const count = Math.round(n * 1.6);
  for (let i = 0; i < count; i++) {
    const rr = r0 + r() * (rad * 0.92 - r0);
    const a0 = r() * Math.PI * 2;
    const span = 0.7 + r() * 1.9;
    const phase = r() * 6;
    const amp = 5 + r() * 9;
    const steps = 18;
    let d = "";
    for (let k = 0; k <= steps; k++) {
      const ang = a0 + (span * k) / steps;
      const rk = rr + Math.sin(k * 1.1 + phase) * amp;
      d += `${k ? "L" : "M"}${f(cx + Math.cos(ang) * rk)} ${f(cy + Math.sin(ang) * rk)}`;
    }
    under += `<path d="${d}" transform="translate(1.6 2)" stroke="#000" stroke-opacity=".22" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    over += `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return under + over;
}

/* ---------- dishes ---------- */
type Broth = "clear" | "beef" | "dark";
const BROTH: Record<Broth, [string, string]> = {
  clear: ["#d8a35a", "#9a5f26"],
  beef: ["#9a4a24", "#5a2412"],
  dark: ["#6a3418", "#2e140a"],
};

function bowl(seed: string, o: { broth: Broth; meats: Meat[]; noodle?: { color: string; width: number } | null; nMeat?: number }) {
  const r = rng(seed);
  const cx = 300;
  const cy = 300;
  const [b0, b1] = BROTH[o.broth];
  const clip = `bc${Math.floor(r() * 1e6)}`;
  let inner = "";
  if (o.noodle) inner += noodleStrands(r, cx, cy, 150, o.noodle.color, o.noodle.width, 26);
  const n = o.nMeat ?? 9;
  for (let i = 0; i < n; i++) {
    const [x, y] = inRing(r, cx, cy, 30, 150);
    inner += meat(r, o.meats[i % o.meats.length], x, y, 1.45);
  }
  for (let i = 0; i < 16; i++) inner += greens(r, ...inRing(r, cx, cy, 0, 150));
  for (let i = 0; i < 22; i++) inner += garlic(r, ...inRing(r, cx, cy, 0, 160));
  for (let i = 0; i < 6; i++) inner += chili(r, ...inRing(r, cx, cy, 0, 160));
  return frame(`
    ${shadow(cx, cy, 235, 235)}
    <circle cx="${cx}" cy="${cy}" r="236" fill="url(#ceramic)"/>
    <circle cx="${cx}" cy="${cy}" r="222" fill="none" stroke="#2f4a73" stroke-width="5" opacity=".85"/>
    <circle cx="${cx}" cy="${cy}" r="214" fill="none" stroke="#2f4a73" stroke-width="1.5" stroke-dasharray="2 7" opacity=".7"/>
    <circle cx="${cx}" cy="${cy}" r="198" fill="#cdbfa6"/>
    <clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="192"/></clipPath>
    <radialGradient id="${clip}g" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="${b0}"/><stop offset="1" stop-color="${b1}"/></radialGradient>
    <g clip-path="url(#${clip})"><circle cx="${cx}" cy="${cy}" r="192" fill="url(#${clip}g)"/>${inner}<circle cx="${cx}" cy="${cy}" r="192" fill="url(#gloss)" opacity=".5"/></g>
    ${steam(r, cx, cy)}`);
}

function hotpot(seed: string, meats: Meat[], withNoodles = false) {
  const r = rng(seed);
  const cx = 300;
  const cy = 300;
  let ring = "";
  if (withNoodles) ring += noodleStrands(r, cx, cy, 200, "#f1e3c0", 6, 14, 105);
  // cabbage / greens
  for (let i = 0; i < 6; i++) {
    const [x, y] = inRing(r, cx, cy, 105, 175);
    ring += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)})"><path d="M-26 -12 q 26 -20 52 0 q 4 16 -10 22 q -16 6 -32 0 q -14 -6 -10 -22z" fill="#a9cf7a"/><path d="M-18 -2 q 18 -8 36 0" stroke="#e3f0c8" stroke-width="3" fill="none"/></g>`;
  }
  for (let i = 0; i < 10; i++) {
    const [x, y] = inRing(r, cx, cy, 108, 178);
    ring += meat(r, meats[i % meats.length], x, y, 1.25);
  }
  // mushrooms
  for (let i = 0; i < 4; i++) {
    const [x, y] = inRing(r, cx, cy, 110, 175);
    ring += `<g transform="translate(${f(x)} ${f(y)})"><circle r="13" fill="#8a6a48"/><circle r="6" fill="#c8a983"/></g>`;
  }
  for (let i = 0; i < 18; i++) ring += greens(r, ...inRing(r, cx, cy, 100, 185));
  const clip = `hp${Math.floor(r() * 1e6)}`;
  return frame(`
    ${shadow(cx, cy, 250, 250)}
    <rect x="22" y="282" width="40" height="36" rx="10" fill="url(#brass)"/><rect x="538" y="282" width="40" height="36" rx="10" fill="url(#brass)"/>
    <circle cx="${cx}" cy="${cy}" r="248" fill="url(#brass)"/>
    <circle cx="${cx}" cy="${cy}" r="232" fill="none" stroke="#f6e2b6" stroke-width="2" opacity=".5"/>
    <clipPath id="${clip}"><circle cx="${cx}" cy="${cy}" r="214"/></clipPath>
    <g clip-path="url(#${clip})">
      <circle cx="${cx}" cy="${cy}" r="214" fill="#7a3a1c"/>
      <circle cx="${cx}" cy="${cy}" r="214" fill="url(#gloss)" opacity=".4"/>
      ${ring}
    </g>
    <circle cx="${cx}" cy="${cy}" r="92" fill="url(#brass)"/>
    <circle cx="${cx}" cy="${cy}" r="70" fill="#1a0e08"/>
    <circle cx="${cx}" cy="${cy}" r="58" fill="url(#coal)" opacity=".95"/>
    <circle cx="${cx - 14}" cy="${cy - 10}" r="9" fill="#2a120a" opacity=".6"/><circle cx="${cx + 18}" cy="${cy + 12}" r="11" fill="#2a120a" opacity=".55"/><circle cx="${cx + 6}" cy="${cy - 22}" r="7" fill="#2a120a" opacity=".5"/>
    ${steam(r, cx, cy - 80)}`);
}

function plate(seed: string, o: { meats: Meat[]; style: "blanch" | "yum"; n?: number }) {
  const r = rng(seed);
  const cx = 280;
  const cy = 320;
  let food = "";
  if (o.style === "yum") {
    // lettuce bed, onion, tomato, celery, chili, dressing glaze
    for (let i = 0; i < 9; i++) {
      const [x, y] = inRing(r, cx, cy, 30, 160);
      food += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)}) scale(1.4)"><path d="M-40 0 q 40 -40 80 0 q -40 34 -80 0z" fill="${r() < 0.5 ? "#9fcb6a" : "#b8db86"}" opacity=".95"/><path d="M-34 0 h68" stroke="#e3f0c8" stroke-width="2"/></g>`;
    }
    food += `<ellipse cx="${cx}" cy="${cy}" rx="150" ry="120" fill="#d06a3a" opacity=".22"/>`;
  }
  const n = Math.round((o.n ?? 9) * 1.5);
  for (let i = 0; i < n; i++) {
    const [x, y] = inRing(r, cx, cy, 0, 125);
    food += meat(r, o.meats[i % o.meats.length], x, y, 1.6);
  }
  if (o.style === "yum") {
    for (let i = 0; i < 7; i++) {
      const [x, y] = inRing(r, cx, cy, 10, 140);
      food += `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)}) scale(1.4)" d="M-20 0 a 20 20 0 0 1 40 0" stroke="#9b5a9a" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    }
    for (let i = 0; i < 5; i++) {
      const [x, y] = inRing(r, cx, cy, 10, 140);
      food += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)}) scale(1.5)"><path d="M0 0 l 26 -10 a 28 28 0 0 1 0 20z" fill="#d8402e"/><path d="M6 0 l 16 -5" stroke="#f3a08f" stroke-width="2"/></g>`;
    }
    for (let i = 0; i < 8; i++) {
      const [x, y] = inRing(r, cx, cy, 0, 140);
      food += `<rect transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)}) scale(1.5)" x="-14" y="-3" width="28" height="6" rx="3" fill="#7fbf4f"/>`;
    }
    for (let i = 0; i < 14; i++) food += chili(r, ...inRing(r, cx, cy, 0, 150));
  } else {
    for (let i = 0; i < 6; i++) {
      const [x, y] = inRing(r, cx, cy, 60, 150);
      food = `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)}) scale(1.5)"><path d="M-36 0 q 36 -22 72 0 q -36 22 -72 0z" fill="${r() < 0.5 ? "#5f9e3a" : "#7fbf4f"}"/><path d="M-30 0 h60" stroke="#c7e3a0" stroke-width="2"/></g>` + food;
    }
    for (let i = 0; i < 14; i++) food += greens(r, ...inRing(r, cx, cy, 0, 140));
    for (let i = 0; i < 20; i++) food += garlic(r, ...inRing(r, cx, cy, 0, 140));
  }
  // dipping sauce cup
  const sauce = `
    ${shadow(470, 140, 70, 70)}
    <circle cx="470" cy="140" r="72" fill="url(#ceramic)"/>
    <circle cx="470" cy="140" r="56" fill="#c3402a"/>
    <circle cx="470" cy="140" r="56" fill="url(#gloss)" opacity=".6"/>
    ${Array.from({ length: 16 }, () => {
      const [x, y] = inRing(r, 470, 140, 0, 48);
      return r() < 0.5 ? garlic(r, x, y) : chili(r, x, y);
    }).join("")}
    ${Array.from({ length: 4 }, () => greens(r, ...inRing(r, 470, 140, 0, 40))).join("")}`;
  return frame(`
    ${shadow(cx, cy, 230, 200)}
    <ellipse cx="${cx}" cy="${cy}" rx="232" ry="206" fill="url(#ceramic)"/>
    <ellipse cx="${cx}" cy="${cy}" rx="196" ry="170" fill="none" stroke="#d8ccb4" stroke-width="3"/>
    ${food}
    ${o.style === "blanch" ? sauce : ""}`);
}

function rice(seed: string, o: { topping: "stew" | "beefstew" | "mixpork" | "mixbeef" | "kaprao" | "kapraobeef"; base: "rice" | "noodle" }) {
  const r = rng(seed);
  const cx = 300;
  const cy = 305;
  let base = "";
  if (o.base === "rice") {
    base += `<ellipse cx="${cx - 40}" cy="${cy + 10}" rx="140" ry="128" fill="#f7f2e6"/>`;
    for (let i = 0; i < 140; i++) {
      const [x, y] = inRing(r, cx - 40, cy + 10, 0, 125);
      base += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="5" ry="2.4" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="#e6dcc6"/>`;
    }
  } else {
    base += `<circle cx="${cx - 30}" cy="${cy}" r="140" fill="#d9b35c" opacity=".35"/>` + noodleStrands(r, cx - 30, cy, 160, "#e8c25a", 6, 34);
  }
  let top = "";
  const kaprao = o.topping.startsWith("kaprao");
  if (kaprao) {
    top += `<ellipse cx="${cx + 60}" cy="${cy}" rx="120" ry="105" fill="#4a2414" opacity=".55"/>`;
    for (let i = 0; i < 40; i++) top += meat(r, "minced", ...inRing(r, cx + 60, cy, 0, 100));
    for (let i = 0; i < 8; i++) top += meat(r, o.topping === "kaprao" ? "stew" : "beefstew", ...inRing(r, cx + 60, cy, 0, 90), 0.8);
    for (let i = 0; i < 14; i++) {
      const [x, y] = inRing(r, cx + 60, cy, 0, 110);
      top += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)})"><path d="M0 0 q 14 -16 30 0 q -14 16 -30 0z" fill="#2f6b2a"/><path d="M3 0 h24" stroke="#5f9e3a" stroke-width="1.5"/></g>`;
    }
    for (let i = 0; i < 10; i++) top += chili(r, ...inRing(r, cx + 60, cy, 0, 110));
  } else {
    const beef = o.topping === "beefstew" || o.topping === "mixbeef";
    top += `<ellipse cx="${cx + 60}" cy="${cy}" rx="125" ry="110" fill="${beef ? "#5a2412" : "#8a4a1c"}" opacity=".75"/>`;
    const meats: Meat[] =
      o.topping === "stew" ? ["stew"] : o.topping === "beefstew" ? ["beefstew"] : o.topping === "mixpork" ? ["stew", "liver", "ball", "softpork"] : ["beefstew", "beefslice", "beefball", "tripe"];
    for (let i = 0; i < 11; i++) top += meat(r, meats[i % meats.length], ...inRing(r, cx + 60, cy, 0, 95), 1.35);
    for (let i = 0; i < 8; i++) top += greens(r, ...inRing(r, cx + 60, cy, 0, 110));
    top += `<g transform="translate(${cx + 150} ${cy - 120})"><path d="M0 0 q 30 -20 60 0 q -30 22 -60 0z" fill="#7fbf4f"/><path d="M8 18 q 24 -14 50 0 q -26 16 -50 0z" fill="#6aa83f"/></g>`;
  }
  return frame(`
    ${shadow(cx, cy, 240, 240)}
    <circle cx="${cx}" cy="${cy}" r="240" fill="url(#ceramic)"/>
    <circle cx="${cx}" cy="${cy}" r="205" fill="none" stroke="#d8ccb4" stroke-width="3"/>
    ${base}${top}`);
}

/* ---------- drinks (side view) ---------- */
function glass(seed: string, o: { liquid: string; liquid2?: string; ice?: boolean; extra?: "longan" | "lime" | "bubbles" | "milk" | "foam"; straw?: boolean }) {
  const r = rng(seed);
  const top = 150;
  const bottom = 500;
  const lx = 200;
  const rx = 400;
  const blx = 218;
  const brx = 382;
  const fill = top + 40;
  const gid = `g${Math.floor(r() * 1e6)}`;
  let inside = `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.liquid}"/><stop offset="1" stop-color="${o.liquid2 ?? o.liquid}"/></linearGradient>`;
  inside += `<path d="M${lx + 4} ${fill} L${blx + 3} ${bottom - 6} Q300 ${bottom + 2} ${brx - 3} ${bottom - 6} L${rx - 4} ${fill}z" fill="url(#${gid})"/>`;
  if (o.extra === "milk") inside += `<path d="M${lx + 4} ${fill} L${rx - 4} ${fill} L${rx - 8} ${fill + 70} q -50 30 -100 0 t -92 6z" fill="#f3e6cf" opacity=".55"/>`;
  if (o.extra === "foam") inside += `<path d="M${lx + 2} ${fill - 30} h ${rx - lx - 4} v 34 h -${rx - lx - 4}z" fill="#fbf3dc"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="${lx + 16 + i * 21}" cy="${fill - 30}" r="13" fill="#fbf3dc"/>`).join("");
  if (o.ice)
    for (let i = 0; i < 6; i++) {
      const x = 225 + (i % 3) * 52 + r() * 10;
      const y = fill + 10 + Math.floor(i / 3) * 60 + r() * 14;
      inside += `<rect x="${f(x)}" y="${f(y)}" width="46" height="44" rx="9" fill="#fff" opacity=".22" transform="rotate(${f((r() - 0.5) * 30)} ${f(x + 23)} ${f(y + 22)})"/>`;
    }
  if (o.extra === "longan") for (let i = 0; i < 7; i++) inside += `<circle cx="${f(235 + r() * 130)}" cy="${f(bottom - 30 - r() * 120)}" r="15" fill="#f4ead2" opacity=".75"/>`;
  if (o.extra === "bubbles") for (let i = 0; i < 26; i++) inside += `<circle cx="${f(230 + r() * 140)}" cy="${f(fill + 10 + r() * 280)}" r="${f(2 + r() * 3)}" fill="#fff" opacity=".35"/>`;
  const lime = o.extra === "lime" ? `<g transform="translate(372 ${fill - 8}) rotate(20)"><circle r="38" fill="#7fbf4f"/><circle r="32" fill="#d9eea0"/>${Array.from({ length: 8 }, (_, i) => `<path d="M0 0 L${f(Math.cos((i * Math.PI) / 4) * 30)} ${f(Math.sin((i * Math.PI) / 4) * 30)}" stroke="#a7cf6a" stroke-width="2"/>`).join("")}</g>` : "";
  const straw = o.straw ? `<path d="M330 ${fill + 120} L370 70" stroke="#e8d3a8" stroke-width="12" stroke-linecap="round"/><path d="M330 ${fill + 120} L370 70" stroke="#c9a36a" stroke-width="12" stroke-linecap="round" stroke-dasharray="14 14" opacity=".6"/>` : "";
  return frame(`
    <ellipse cx="310" cy="${bottom + 14}" rx="130" ry="20" fill="#000" opacity=".5" filter="url(#shadow)"/>
    ${straw}
    ${inside}
    <path d="M${lx} ${top} L${blx} ${bottom} Q300 ${bottom + 10} ${brx} ${bottom} L${rx} ${top}" fill="#fff" fill-opacity=".06" stroke="#fff" stroke-opacity=".45" stroke-width="4"/>
    <ellipse cx="300" cy="${top}" rx="${(rx - lx) / 2}" ry="12" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>
    <path d="M${lx + 18} ${top + 20} L${blx + 14} ${bottom - 30}" stroke="#fff" stroke-opacity=".25" stroke-width="8" stroke-linecap="round"/>
    ${lime}`);
}

function beer(seed: string, bottle: string) {
  return glass(seed, { liquid: "#f0b43a", liquid2: "#c27a14", extra: "foam" }).replace(
    "</svg>",
    `<g transform="translate(430 120)"><ellipse cx="45" cy="392" rx="50" ry="10" fill="#000" opacity=".45" filter="url(#shadow)"/><path d="M30 0 h30 v70 q 30 30 30 80 v 230 q 0 12 -12 12 h-66 q -12 0 -12 -12 v-230 q 0 -50 30 -80z" fill="${bottle}"/><path d="M14 170 v200" stroke="#fff" stroke-opacity=".25" stroke-width="8" stroke-linecap="round"/><rect x="28" y="-8" width="34" height="14" rx="4" fill="#c9a36a"/><rect x="8" y="200" width="74" height="90" rx="6" fill="#f2eadb" opacity=".85"/><path d="M22 232 h46 M22 252 h34" stroke="#8e6f43" stroke-width="4" stroke-linecap="round"/></g></svg>`,
  );
}

function smallBowl(seed: string, kind: "rice" | "noodle" | "crackling" | "sauce" | "greens") {
  const r = rng(seed);
  const cx = 300;
  const cy = 300;
  let c = "";
  const R0 = kind === "sauce" ? 120 : 170;
  if (kind === "rice") {
    c += `<circle cx="${cx}" cy="${cy}" r="${R0 - 20}" fill="#f7f2e6"/>`;
    for (let i = 0; i < 160; i++) {
      const [x, y] = inRing(r, cx, cy, 0, R0 - 26);
      c += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="5" ry="2.4" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="#e6dcc6"/>`;
    }
  } else if (kind === "noodle") {
    c += `<circle cx="${cx}" cy="${cy}" r="${R0 - 20}" fill="#cdb98e"/>` + noodleStrands(r, cx, cy, R0 - 20, "#f1e3c0", 6, 30);
    for (let i = 0; i < 10; i++) c += greens(r, ...inRing(r, cx, cy, 0, R0 - 40));
  } else if (kind === "crackling") {
    c += `<circle cx="${cx}" cy="${cy}" r="${R0 - 20}" fill="#3a2414"/>`;
    for (let i = 0; i < 16; i++) {
      const [x, y] = inRing(r, cx, cy, 0, R0 - 50);
      c += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)})"><path d="M-30 -10 q 10 -18 30 -10 q 22 -8 30 12 q 4 18 -14 22 q -18 8 -34 -2 q -18 -4 -12 -22z" fill="#e2a64a"/><path d="M-30 -10 q 10 -18 30 -10 q 22 -8 30 12" fill="none" stroke="#f6d28a" stroke-width="3"/><circle cx="-6" cy="2" r="3" fill="#c4802c"/><circle cx="10" cy="6" r="2" fill="#c4802c"/></g>`;
    }
  } else if (kind === "sauce") {
    c += `<circle cx="${cx}" cy="${cy}" r="${R0 - 18}" fill="#c3402a"/><circle cx="${cx}" cy="${cy}" r="${R0 - 18}" fill="url(#gloss)" opacity=".6"/>`;
    for (let i = 0; i < 30; i++) {
      const [x, y] = inRing(r, cx, cy, 0, R0 - 30);
      c += r() < 0.5 ? garlic(r, x, y) : chili(r, x, y);
    }
    for (let i = 0; i < 6; i++) c += greens(r, ...inRing(r, cx, cy, 0, R0 - 40));
  } else {
    c += `<circle cx="${cx}" cy="${cy}" r="${R0 - 20}" fill="#4a6b2a"/>`;
    for (let i = 0; i < 22; i++) {
      const [x, y] = inRing(r, cx, cy, 0, R0 - 40);
      c += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r() * 360)})"><path d="M-36 0 q 36 -22 72 0 q -36 22 -72 0z" fill="${r() < 0.5 ? "#5f9e3a" : "#7fbf4f"}"/><path d="M-30 0 h60" stroke="#c7e3a0" stroke-width="2"/></g>`;
    }
    for (let i = 0; i < 12; i++) c += garlic(r, ...inRing(r, cx, cy, 0, R0 - 40));
  }
  return frame(`
    ${shadow(cx, cy, R0, R0)}
    <circle cx="${cx}" cy="${cy}" r="${R0}" fill="url(#ceramic)"/>
    <circle cx="${cx}" cy="${cy}" r="${R0 - 12}" fill="none" stroke="#2f4a73" stroke-width="3" opacity=".7"/>
    ${c}`);
}

/* ---------- the menu ---------- */
const PORK_MIX: Meat[] = ["stew", "liver", "softpork", "ball"];
const BEEF_MIX: Meat[] = ["beefstew", "tripe", "beefslice", "beefball"];

const ART: Record<string, () => string> = {
  "pork-noodle": () => bowl("pork-noodle", { broth: "clear", meats: PORK_MIX, noodle: { color: "#f1e3c0", width: 5 } }),
  "beef-noodle": () => bowl("beef-noodle", { broth: "beef", meats: BEEF_MIX, noodle: { color: "#f1e3c0", width: 5 } }),
  "hotpot-pork": () => hotpot("hotpot-pork", ["slice", "ball", "softpork", "liver"]),
  "hotpot-beef": () => hotpot("hotpot-beef", ["beefslice", "beefball", "tripe", "beefstew"]),
  "hotpot-mix": () => hotpot("hotpot-mix", ["slice", "beefslice", "ball", "beefball", "tripe"]),
  "hotpot-set-pork": () => hotpot("hotpot-set-pork", ["slice", "ball", "softpork", "liver"], true),
  "hotpot-set-beef": () => hotpot("hotpot-set-beef", ["beefslice", "beefball", "tripe", "beefstew"], true),
  "hotpot-set-mix": () => hotpot("hotpot-set-mix", ["slice", "beefslice", "ball", "beefball", "tripe"], true),
  "blanch-beef-stew": () => plate("blanch-beef-stew", { meats: ["beefstew"], style: "blanch" }),
  "blanch-beef-mix": () => plate("blanch-beef-mix", { meats: BEEF_MIX, style: "blanch" }),
  "blanch-beef-fresh": () => plate("blanch-beef-fresh", { meats: ["beefslice"], style: "blanch", n: 8 }),
  "blanch-tripe": () => plate("blanch-tripe", { meats: ["tripe"], style: "blanch", n: 8 }),
  "blanch-pork-stew": () => plate("blanch-pork-stew", { meats: ["stew"], style: "blanch" }),
  "blanch-pork-mix": () => plate("blanch-pork-mix", { meats: PORK_MIX, style: "blanch" }),
  "blanch-pork-soft": () => plate("blanch-pork-soft", { meats: ["softpork"], style: "blanch" }),
  "blanch-liver": () => plate("blanch-liver", { meats: ["liver"], style: "blanch", n: 8 }),
  "blanch-pork-ball": () => plate("blanch-pork-ball", { meats: ["ball"], style: "blanch", n: 11 }),
  "blanch-beef-ball": () => plate("blanch-beef-ball", { meats: ["beefball"], style: "blanch", n: 11 }),
  "blanch-belly": () => plate("blanch-belly", { meats: ["belly"], style: "blanch", n: 8 }),
  "rice-pork-stew": () => rice("rice-pork-stew", { topping: "stew", base: "rice" }),
  "rice-pork-mix": () => rice("rice-pork-mix", { topping: "mixpork", base: "rice" }),
  "rice-beef-stew": () => rice("rice-beef-stew", { topping: "beefstew", base: "rice" }),
  "rice-beef-mix": () => rice("rice-beef-mix", { topping: "mixbeef", base: "rice" }),
  "kaprao-pork": () => rice("kaprao-pork", { topping: "kaprao", base: "rice" }),
  "kaprao-beef": () => rice("kaprao-beef", { topping: "kapraobeef", base: "rice" }),
  "kaprao-noodle-pork": () => rice("kaprao-noodle-pork", { topping: "kaprao", base: "noodle" }),
  "kaprao-noodle-beef": () => rice("kaprao-noodle-beef", { topping: "kapraobeef", base: "noodle" }),
  "yum-beef-stew": () => plate("yum-beef-stew", { meats: ["beefstew"], style: "yum", n: 7 }),
  "yum-beef-mix": () => plate("yum-beef-mix", { meats: BEEF_MIX, style: "yum", n: 7 }),
  "yum-beef-fresh": () => plate("yum-beef-fresh", { meats: ["beefslice"], style: "yum", n: 6 }),
  "yum-tripe": () => plate("yum-tripe", { meats: ["tripe"], style: "yum", n: 6 }),
  "yum-pork-stew": () => plate("yum-pork-stew", { meats: ["stew"], style: "yum", n: 7 }),
  "yum-pork-mix": () => plate("yum-pork-mix", { meats: PORK_MIX, style: "yum", n: 7 }),
  "yum-pork-soft": () => plate("yum-pork-soft", { meats: ["softpork"], style: "yum", n: 7 }),
  "yum-belly": () => plate("yum-belly", { meats: ["belly"], style: "yum", n: 6 }),
  "yum-liver": () => plate("yum-liver", { meats: ["liver"], style: "yum", n: 6 }),
  "yum-pork-ball": () => plate("yum-pork-ball", { meats: ["ball"], style: "yum", n: 9 }),
  "yum-beef-ball": () => plate("yum-beef-ball", { meats: ["beefball"], style: "yum", n: 9 }),
  "side-noodle": () => smallBowl("side-noodle", "noodle"),
  "side-greens": () => smallBowl("side-greens", "greens"),
  "side-rice": () => smallBowl("side-rice", "rice"),
  "side-crackling": () => smallBowl("side-crackling", "crackling"),
  "side-sauce": () => smallBowl("side-sauce", "sauce"),
  "side-ice": () => glass("side-ice", { liquid: "#b9d6e6", liquid2: "#8fb6cc", ice: true }),
  "drink-longan": () => glass("drink-longan", { liquid: "#d9b27a", liquid2: "#a8773e", ice: true, extra: "longan", straw: true }),
  "drink-roselle": () => glass("drink-roselle", { liquid: "#b8243a", liquid2: "#6a0f1e", ice: true, straw: true }),
  "drink-oliang": () => glass("drink-oliang", { liquid: "#3a2418", liquid2: "#140a06", ice: true, straw: true }),
  "drink-black-tea": () => glass("drink-black-tea", { liquid: "#b8661c", liquid2: "#6a3208", ice: true, straw: true }),
  "drink-thai-tea": () => glass("drink-thai-tea", { liquid: "#e8873a", liquid2: "#b8561a", ice: true, extra: "milk", straw: true }),
  "drink-lemon-tea": () => glass("drink-lemon-tea", { liquid: "#d68a28", liquid2: "#8a4a0e", ice: true, extra: "lime", straw: true }),
  "drink-soda": () => glass("drink-soda", { liquid: "#4a2014", liquid2: "#1a0806", ice: true, extra: "bubbles", straw: true }),
  "drink-water": () => glass("drink-water", { liquid: "#cfe6f0", liquid2: "#9cc6d8", ice: false, extra: "bubbles" }),
  "beer-green": () => beer("beer-green", "#2f5a2a"),
  "beer-amber": () => beer("beer-amber", "#6a3a12"),
  "beer-brown": () => beer("beer-brown", "#4a2a10"),
};

const out = path.join(process.cwd(), "public", "menu-art");
fs.mkdirSync(out, { recursive: true });
const used = new Set(Object.values(MENU_ART));
for (const key of used) {
  const make = ART[key];
  if (!make) throw new Error(`No artwork for ${key}`);
  fs.writeFileSync(path.join(out, `${key}.svg`), make().replace(/\n\s*/g, ""));
}
console.log(`wrote ${used.size} illustrations to public/menu-art`);
