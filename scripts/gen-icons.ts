/**
 * Renders the app icons (PWA, Apple touch icon, favicon, Android notification badge) with sharp.
 *   npx tsx scripts/gen-icons.ts
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BRASS = `<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0d39a"/><stop offset=".5" stop-color="#c9a36a"/><stop offset="1" stop-color="#8e6f43"/></linearGradient>`;

/** The hot-pot mark centred in a 512 box; `pad` shrinks it for maskable safe zones. */
function mark(pad: number, fill = "url(#b)", knock = "#15120f") {
  const s = (512 - pad * 2) / 512;
  return `<g transform="translate(${pad} ${pad}) scale(${s})">
    <path d="M196 120c-17 17 17 34 0 51M256 104c-17 17 17 34 0 51M316 120c-17 17 17 34 0 51" stroke="${fill}" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M118 236h276c0 80-62 140-138 140s-138-60-138-140z" fill="${fill}"/>
    <path d="M88 236h336" stroke="${fill}" stroke-width="16" stroke-linecap="round"/>
    <text x="256" y="330" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="78" font-style="italic" font-weight="700" fill="${knock}">Indy</text>
    <path d="M190 404h132" stroke="${fill}" stroke-width="12" stroke-linecap="round"/>
  </g>`;
}

const appIcon = (pad: number, rounded: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>${BRASS}<radialGradient id="bg" cx="35%" cy="25%" r="90%"><stop offset="0" stop-color="#2d241c"/><stop offset="1" stop-color="#0e0c0a"/></radialGradient></defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#bg)"/>
  ${rounded ? `<rect x="14" y="14" width="484" height="484" rx="100" fill="none" stroke="#c9a36a" stroke-opacity=".35" stroke-width="4"/>` : ""}
  ${mark(pad)}
</svg>`;

/** Android status-bar badge: white silhouette on transparent. */
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${mark(40, "#ffffff", "transparent")}</svg>`;

async function main() {
  const out = path.join(process.cwd(), "public", "icons");
  fs.mkdirSync(out, { recursive: true });
  const jobs: [string, string, number][] = [
    ["icon-192.png", appIcon(56, false), 192],
    ["icon-512.png", appIcon(56, false), 512],
    ["maskable-512.png", appIcon(110, false), 512],
    ["apple-touch-icon.png", appIcon(70, false), 180],
    ["badge-96.png", badge, 96],
  ];
  for (const [name, svg, size] of jobs) {
    await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(out, name));
  }
  // favicon & Apple icon picked up automatically by Next.js
  await sharp(Buffer.from(appIcon(40, true))).resize(64, 64).png().toFile(path.join(process.cwd(), "src", "app", "icon.png"));
  await sharp(Buffer.from(appIcon(70, false))).resize(180, 180).png().toFile(path.join(process.cwd(), "src", "app", "apple-icon.png"));
  console.log("icons written");
}

main();
