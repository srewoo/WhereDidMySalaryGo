// Rasterizes the brand logo (public/logo.svg) into the MV3 icon sizes.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(here, '../public');
const outDir = resolve(publicDir, 'icons');
mkdirSync(outDir, { recursive: true });

const svg = readFileSync(resolve(publicDir, 'logo.svg'));

for (const size of [16, 48, 128]) {
  const png = await sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();
  writeFileSync(resolve(outDir, `icon${size}.png`), png);
}
console.log('icons rasterized from logo.svg → public/icons');
