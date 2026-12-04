import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));

test('published pages have valid internal links, local assets, and one H1', () => {
  const pages = readdirSync(dist, { recursive: true }).filter(path => path.endsWith('.html'));
  assert.equal(pages.length, 13);
  for (const path of pages) {
    const html = readFileSync(join(dist, path), 'utf8');
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, path);
    assert.match(html, /<html lang="en">/);
    assert.match(html, /id="content"/);
    for (const [, url] of html.matchAll(/(?:href|src|srcset)="(\/[^"]*)"/g)) {
      const target = join(dist, url, url.endsWith('/') ? 'index.html' : '');
      assert.ok(existsSync(target), path + ' → ' + url);
    }
  }
});

test('the publications archive has filter data and distinct records', () => {
  const archive = JSON.parse(readFileSync(new URL('../content/lab.json', import.meta.url), 'utf8'));
  assert.equal(new Set(archive.publications.map(p => p.id)).size, archive.publications.length);
  const html = readFileSync(join(dist, 'publications/index.html'), 'utf8');
  const articles = html.match(/<article class="row" data-group="\d{4}"/g) ?? [];
  assert.ok(articles.length > 0);
  if (!process.env.DATABASE_URL) assert.equal(articles.length, archive.publications.length);
  assert.match(html, /https:\/\/doi\.org\/10\./);
  assert.match(html, /type="search"/);
});
