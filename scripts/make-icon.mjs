// Génère l'icône Windows du raccourci (apps/web/public/icone.ico) à partir du logo favicon.svg.
//
// Le navigateur Chromium de Playwright dessine le SVG aux tailles 16 à 256 px. Format standard :
// petites tailles en bitmap 32 bits (BGRA + masque), 256 px en PNG (accepté depuis Windows Vista).
// À relancer seulement si le logo change : npm run make-icon
/* global Image, document -- code exécuté dans la page Chromium (page.evaluate) */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'apps', 'web', 'public', 'favicon.svg'), 'utf8');
const SIZES = [16, 24, 32, 48, 64, 256];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<html><body></body></html>');

/** Pixels RGBA du logo dessiné à la taille demandée. */
const rgba = async (size) =>
  Buffer.from(
    await page.evaluate(
      async ({ svg, size }) => {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, size, size);
        return Array.from(g.getImageData(0, 0, size, size).data);
      },
      { svg, size },
    ),
  );

/** Image PNG (pour 256 px). */
async function png(size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  const out = await page.locator('svg').screenshot({ omitBackground: true });
  await page.setContent('<html><body></body></html>');
  return out;
}

/** Bitmap DIB 32 bits : en-tête, pixels BGRA de bas en haut, masque de transparence 1 bit. */
function dib(size, px) {
  const head = Buffer.alloc(40);
  head.writeUInt32LE(40, 0);
  head.writeInt32LE(size, 4);
  head.writeInt32LE(size * 2, 8); // hauteur doublée (image + masque)
  head.writeUInt16LE(1, 12);
  head.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = (y * size + x) * 4;
      const d = ((size - 1 - y) * size + x) * 4;
      pixels[d] = px[s + 2]; // B
      pixels[d + 1] = px[s + 1]; // G
      pixels[d + 2] = px[s]; // R
      pixels[d + 3] = px[s + 3]; // A
    }
  }
  const rowBytes = Math.ceil(size / 32) * 4;
  const mask = Buffer.alloc(rowBytes * size); // 0 = opaque (l'alpha 32 bits fait foi)
  return Buffer.concat([head, pixels, mask]);
}

const images = [];
for (const size of SIZES) images.push(size >= 256 ? await png(size) : dib(size, await rgba(size)));
await browser.close();

// En-tête ICO (6 octets) + une entrée de 16 octets par image + les données.
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2); // type : icône
header.writeUInt16LE(SIZES.length, 4);
const entries = [];
let offset = 6 + 16 * SIZES.length;
SIZES.forEach((size, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size >= 256 ? 0 : size, 0); // largeur (0 = 256)
  e.writeUInt8(size >= 256 ? 0 : size, 1); // hauteur
  e.writeUInt16LE(1, 4); // plans
  e.writeUInt16LE(32, 6); // bits par pixel
  e.writeUInt32LE(images[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  entries.push(e);
});
const out = join(root, 'apps', 'web', 'public', 'icone.ico');
writeFileSync(out, Buffer.concat([header, ...entries, ...images]));
console.log(`✔ ${out} (${SIZES.join(', ')} px)`);
