// Writes the finished site to dist/: English at the root, Chinese in zh/.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { page } from './src/page.mjs';
import en from './src/text/en.mjs';
import zh from './src/text/zh.mjs';

const src = new URL('src/', import.meta.url);
const dist = new URL('dist/', import.meta.url);

// What the browser loads besides the pages.
export const files = ['style.css', 'icon.svg', 'fonts/overpass-latin.woff2', 'fonts/OFL.txt', 'app.mjs', 'calc.mjs', 'fields.mjs', 'rules.mjs', 'view.mjs', 'market.mjs', 'decisions.mjs'];

// They go in a folder named after their contents. A browser that kept an old app.mjs can then
// never run it with a new calc.mjs: a change to any of them gives every one of them a new address.
const mark = createHash('sha256');
for (const file of files) mark.update(await readFile(new URL(file, src)));
export const assets = `a-${mark.digest('hex').slice(0, 8)}/`;

export const pages = {
  'index.html': page(en, { root: assets, otherHref: 'zh/' }),
  'zh/index.html': page(zh, { root: `../${assets}`, otherHref: '../' }),
};

export async function build() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(new URL('zh/', dist), { recursive: true });
  await mkdir(new URL(`${assets}fonts/`, dist), { recursive: true });
  for (const [path, html] of Object.entries(pages)) await writeFile(new URL(path, dist), html);
  for (const file of files) await cp(new URL(file, src), new URL(assets + file, dist));
}

if (import.meta.main) await build();
