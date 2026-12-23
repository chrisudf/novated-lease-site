// Writes the finished site to dist/: English at the root, Chinese in zh/.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { page } from './src/page.mjs';
import en from './src/text/en.mjs';
import zh from './src/text/zh.mjs';

const src = new URL('src/', import.meta.url);
const dist = new URL('dist/', import.meta.url);

export const pages = {
  'index.html': page(en, { root: '', otherHref: 'zh/' }),
  'zh/index.html': page(zh, { root: '../', otherHref: '../' }),
};

// What the browser loads besides the pages.
export const files = ['style.css', 'icon.svg', 'app.mjs', 'calc.mjs', 'fields.mjs', 'rules.mjs', 'view.mjs'];

export async function build() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(new URL('zh/', dist), { recursive: true });
  for (const [path, html] of Object.entries(pages)) await writeFile(new URL(path, dist), html);
  for (const file of files) await cp(new URL(file, src), new URL(file, dist));
}

if (import.meta.main) await build();
