// Generates Chrome Web Store image assets from SVG via sharp.
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../store-assets');
mkdirSync(outDir, { recursive: true });

const FONT = "-apple-system, 'Helvetica Neue', Arial, sans-serif";

// Brand coin mark (from logo.svg), scalable via transform.
const coin = (x, y, s) => `
  <g transform="translate(${x},${y}) scale(${s})">
    <rect width="128" height="128" rx="30" fill="#ffffff" opacity="0.12"/>
    <circle cx="50" cy="48" r="31" fill="#ffffff"/>
    <g stroke="#0fa36b" stroke-width="4.5" stroke-linecap="round" fill="none">
      <line x1="40" y1="35" x2="62" y2="35"/><line x1="40" y1="44" x2="62" y2="44"/>
      <path d="M44 35 C60 35 60 53 44 53 L40 53"/><line x1="43" y1="53" x2="61" y2="64"/>
    </g>
    <g fill="#ffffff">
      <path d="M86 74 C86 80 80 82 80 87 a6 6 0 1 0 12 0 C92 82 86 80 86 74 Z"/>
      <circle cx="103" cy="99" r="5.5" opacity="0.85"/><circle cx="114" cy="113" r="3.5" opacity="0.6"/>
    </g>
  </g>`;

const bg = (w, h) => `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="${w}" y2="${h}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#1be08f"/><stop offset="1" stop-color="#0c8f5d"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>`;

// A small faux side-panel card used in promo art.
const panelCard = (x, y) => `
  <g transform="translate(${x},${y})">
    <rect width="300" height="300" rx="22" fill="#ffffff"/>
    <rect x="22" y="26" width="256" height="92" rx="14" fill="#10243d"/>
    <text x="38" y="58" font-family="${FONT}" font-size="13" fill="#9fb6cf">Saved this month</text>
    <text x="38" y="92" font-family="${FONT}" font-size="30" font-weight="800" fill="#ffffff">₹28,000</text>
    <rect x="22" y="132" width="256" height="44" rx="11" fill="#e9faf3"/>
    <text x="38" y="160" font-family="${FONT}" font-size="13" font-weight="700" fill="#0fa36b">↑ 28% savings rate</text>
    <rect x="22" y="190" width="166" height="14" rx="7" fill="#eef1f6"/>
    <rect x="22" y="190" width="96" height="14" rx="7" fill="#f0445a"/>
    <rect x="22" y="218" width="256" height="1" fill="#eef1f6"/>
    <circle cx="38" cy="244" r="10" fill="#ff9f1c"/>
    <text x="60" y="249" font-family="${FONT}" font-size="13" font-weight="600" fill="#0f1729">Food</text>
    <text x="278" y="249" font-family="${FONT}" font-size="13" font-weight="700" fill="#0f1729" text-anchor="end">₹18,400</text>
    <circle cx="38" cy="278" r="10" fill="#6c5ce7"/>
    <text x="60" y="283" font-family="${FONT}" font-size="13" font-weight="600" fill="#0f1729">Subscriptions</text>
    <text x="278" y="283" font-family="${FONT}" font-size="13" font-weight="700" fill="#0f1729" text-anchor="end">₹4,800</text>
  </g>`;

const promoTile = `<svg width="440" height="280" xmlns="http://www.w3.org/2000/svg">
  ${bg(440, 280)} ${coin(24, 30, 0.7)}
  <text x="24" y="150" font-family="${FONT}" font-size="30" font-weight="800" fill="#ffffff">Where Did My</text>
  <text x="24" y="186" font-family="${FONT}" font-size="30" font-weight="800" fill="#ffffff">Salary Go!! 💸</text>
  <text x="24" y="222" font-family="${FONT}" font-size="15" fill="#dafff0">Find where your money is leaking.</text>
</svg>`;

const marquee = `<svg width="1400" height="560" xmlns="http://www.w3.org/2000/svg">
  ${bg(1400, 560)} ${coin(90, 90, 1.4)}
  <text x="90" y="320" font-family="${FONT}" font-size="60" font-weight="800" fill="#ffffff">Where did my salary go?</text>
  <text x="92" y="378" font-family="${FONT}" font-size="24" fill="#dafff0">Subscriptions, money leaks &amp; spending —</text>
  <text x="92" y="412" font-family="${FONT}" font-size="24" fill="#dafff0">straight from your inbox, read-only.</text>
  ${panelCard(1010, 130)}
</svg>`;

const screenshot = `<svg width="1280" height="800" xmlns="http://www.w3.org/2000/svg">
  <rect width="1280" height="800" fill="#0b1220"/>
  ${bg(1280, 800)}
  <rect width="1280" height="800" fill="#0b1220" opacity="0.55"/>
  <text x="110" y="300" font-family="${FONT}" font-size="56" font-weight="800" fill="#ffffff">Stop wondering where</text>
  <text x="110" y="366" font-family="${FONT}" font-size="56" font-weight="800" fill="#16c784">your salary went.</text>
  <text x="112" y="430" font-family="${FONT}" font-size="23" fill="#cfe0d8">Connect Gmail or Outlook once. We read receipts</text>
  <text x="112" y="462" font-family="${FONT}" font-size="23" fill="#cfe0d8">read-only — no budgeting required.</text>
  ${panelCard(840, 250)}
</svg>`;

const jobs = [
  ['promo-tile-440x280.png', promoTile],
  ['marquee-1400x560.png', marquee],
  ['screenshot-1280x800.png', screenshot],
];

for (const [name, svg] of jobs) {
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  writeFileSync(resolve(outDir, name), png);
}
console.log('store assets written to store-assets/');
