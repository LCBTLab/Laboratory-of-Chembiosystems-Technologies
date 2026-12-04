import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { publication } from '../site/assets/publication.js';

test('public catalog, same-origin CMS authentication, and versioned publication changes', async () => {
  const archive = JSON.parse(await readFile(new URL('../content/lab.json', import.meta.url), 'utf8'));
  const records = new Map(archive.publications.map(paper => [paper.id, { ...paper, version: '1' }]));
  const password = 'local-test-password-123456789';
  let id = 55;
  let version = 1;
  const catalog = {
    list: async admin => [...records.values()].map(({ version, ...paper }) => admin ? { ...paper, version } : paper),
    create: async paper => {
      const record = { ...paper, id: ++id, version: String(++version) };
      records.set(id, record);
      return record;
    },
    update: async (target, previous, paper) => {
      if (records.get(target)?.version !== previous) return;
      const record = { ...paper, id: target, version: String(++version) };
      records.set(target, record);
      return record;
    },
    remove: async (target, previous) => records.get(target)?.version === previous && records.delete(target)
  };
  const origin = 'https://preview.example.test';
  const frontend = 'https://lcbtiitbhu.netlify.app';
  const directory = fileURLToPath(new URL('../dist/', import.meta.url));
  const server = createServer(createApp({ catalog, directory, origin, password, publicOrigins: [frontend] }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  const call = (path, method = 'GET', data, from = origin) => fetch(base + path, {
    method,
    headers: { Origin: from, Cookie: cookie, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined
  });

  try {
    assert.equal((await call('/api/health')).status, 200);
    const initial = await call('/api/publications', 'GET', undefined, frontend);
    assert.equal(initial.headers.get('access-control-allow-origin'), frontend);
    const papers = (await initial.json()).publications;
    assert.equal(papers.length, 55);
    assert.ok(papers.every(paper => !Object.hasOwn(paper, 'version')));
    assert.equal((await call('/api/publications', 'GET', undefined, 'https://other.example')).headers.get('access-control-allow-origin'), null);
    assert.match(await (await call('/publications/')).text(), /data-publication-list/);
    assert.equal((await call('/assets/publication.js')).status, 200);
    assert.equal((await call('/_headers')).status, 404);
    if (process.env.BUILD_CMS === '1') {
      const adminPage = await call('/admin/');
      assert.equal(adminPage.headers.get('x-robots-tag'), 'noindex');
      assert.match(await adminPage.text(), /Publication CMS/);
    }

    const admin = '/api/admin/publications';
    const session = '/api/admin/session';
    assert.equal((await call(admin)).status, 401);
    assert.equal((await call(session, 'POST', { password }, frontend)).status, 403);
    assert.equal((await call(session, 'POST', { password: 'wrong' })).status, 401);
    const signedIn = await call(session, 'POST', { password });
    assert.equal(signedIn.status, 200);
    const setCookie = signedIn.headers.get('set-cookie');
    assert.match(setCookie, /__Host-lcbt-cms=.*HttpOnly; SameSite=Strict; Max-Age=28800; Secure/);
    cookie = setCookie.split(';')[0];
    assert.equal((await (await call(session)).json()).authenticated, true);
    assert.equal((await call(admin, 'POST', { ...papers[0], year: 1800 })).status, 400);

    const input = { ...papers[0], title: 'Temporary <em>review</em>' };
    const created = await call(admin, 'POST', input);
    assert.equal(created.status, 201);
    const added = (await created.json()).publication;
    assert.equal((await (await call('/api/publications')).json()).publications.length, 56);
    assert.match(publication(added), /Temporary &lt;em&gt;review&lt;\/em&gt;/);
    const recordPath = admin + '/' + added.id;
    const changed = await call(recordPath, 'PUT', { ...added, title: 'Updated review' });
    assert.equal(changed.status, 200);
    const saved = (await changed.json()).publication;
    assert.equal(saved.title, 'Updated review');
    assert.equal((await call(recordPath, 'DELETE', { version: added.version })).status, 409);
    assert.equal((await call(recordPath, 'DELETE', { version: saved.version }, frontend)).status, 403);
    assert.equal((await call(recordPath, 'DELETE', { version: saved.version })).status, 200);
    assert.equal((await (await call('/api/publications')).json()).publications.length, 55);
    const signedOut = await call(session, 'DELETE');
    assert.match(signedOut.headers.get('set-cookie'), /Max-Age=0/);
    cookie = signedOut.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(admin)).status, 401);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
