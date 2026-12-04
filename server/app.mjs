import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { validatePaper } from './publications.mjs';

const lifetime = 8 * 60 * 60;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const hash = value => createHash('sha256').update(value).digest();

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function body(req) {
  if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') {
    throw new RequestError(415, 'Send a JSON request.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 128_000) {
      req.resume();
      throw new RequestError(413, 'Request too large.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, 'Invalid JSON.');
  }
}

export function createApp({ catalog, directory, origin, password, publicOrigins = [], logger = console }) {
  if (typeof password !== 'string' || password.length < 20) throw new Error('Set a CMS password of at least 20 characters.');
  const adminOrigin = new URL(origin);
  if (adminOrigin.origin !== origin || !['http:', 'https:'].includes(adminOrigin.protocol)) throw new Error('Provide a canonical CMS origin.');
  const root = resolve(directory);
  const secure = adminOrigin.protocol === 'https:';
  const cookie = secure ? '__Host-lcbt-cms' : 'lcbt-cms';
  const signingKey = createHmac('sha256', password).update('lcbt-cms/session/v1').digest();
  const expected = hash(password);
  const sign = payload => createHmac('sha256', signingKey).update(payload).digest('hex');
  const attempts = new Map();
  const activeOrigins = new Set(publicOrigins);
  const same = (a, b) => timingSafeEqual(hash(a), hash(b));

  function authenticated(req) {
    const prefix = cookie + '=';
    const token = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(prefix))?.slice(prefix.length);
    if (!token || !/^\d{10,12}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)) return false;
    const [until, nonce, signature] = token.split('.');
    return Number(until) > Date.now() / 1000 && same(signature, sign(until + '.' + nonce));
  }

  function session(res, token, age) {
    res.setHeader('Set-Cookie', cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (secure ? '; Secure' : ''));
  }

  function limit(req) {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    // Keep the limiter bounded even when the proxy receives arbitrary client IP values.
    const address = req.headers['x-forwarded-for']?.split(',').at(-1)?.trim() || req.socket.remoteAddress;
    const key = attempts.has(address) || attempts.size >= 1024 ? (attempts.has(address) ? address : 'overflow') : address;
    const entry = attempts.get(key) ?? { count: 0, until: now + 15 * 60_000 };
    if (entry.count >= 8) throw new RequestError(429, 'Too many sign-in attempts. Try again later.');
    entry.count++;
    attempts.set(key, entry);
    return key;
  }

  async function api(req, res, path) {
    const method = req.method;
    res.setHeader('Cache-Control', 'no-store');
    if (path === '/api/health' && method === 'GET') return json(res, 200, { status: 'ok' });
    if (path === '/api/publications' && method === 'GET') {
      res.setHeader('Vary', 'Origin');
      if (activeOrigins.has(req.headers.origin)) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      return json(res, 200, { publications: await catalog.list() });
    }
    if (!path.startsWith('/api/admin/')) throw new RequestError(404, 'Endpoint not found.');
    if (method !== 'GET' && req.headers.origin !== origin) throw new RequestError(403, 'Request origin not allowed.');

    if (path === '/api/admin/session') {
      if (method === 'GET') return json(res, 200, { authenticated: authenticated(req) });
      if (method === 'DELETE') {
        session(res, '', 0);
        return json(res, 200, { authenticated: false });
      }
      if (method === 'POST') {
        const key = limit(req);
        const input = await body(req);
        if (typeof input?.password !== 'string' || !timingSafeEqual(hash(input.password), expected)) {
          throw new RequestError(401, 'Incorrect CMS password.');
        }
        attempts.delete(key);
        const payload = (Math.floor(Date.now() / 1000) + lifetime) + '.' + randomBytes(16).toString('hex');
        session(res, payload + '.' + sign(payload), lifetime);
        return json(res, 200, { authenticated: true });
      }
    }

    if (!authenticated(req)) throw new RequestError(401, 'Sign in to manage publications.');
    if (path === '/api/admin/publications' && method === 'GET') return json(res, 200, { publications: await catalog.list(true) });
    if (path === '/api/admin/publications' && method === 'POST') {
      const paper = validatePaper(await body(req));
      if (typeof paper === 'string') throw new RequestError(400, paper);
      return json(res, 201, { publication: await catalog.create(paper) });
    }

    const match = /^\/api\/admin\/publications\/([1-9]\d{0,9})$/.exec(path);
    if (match && Number(match[1]) <= 2147483647 && ['PUT', 'DELETE'].includes(method)) {
      const id = Number(match[1]);
      const input = await body(req);
      if (typeof input?.version !== 'string' || !/^\d{1,10}$/.test(input.version)) throw new RequestError(400, 'Publication version required.');
      if (method === 'DELETE') {
        if (!await catalog.remove(id, input.version)) throw new RequestError(409, 'Publication changed or was removed. Refresh and try again.');
        return json(res, 200, { deleted: true });
      }
      const paper = validatePaper(input);
      if (typeof paper === 'string') throw new RequestError(400, paper);
      const saved = await catalog.update(id, input.version, paper);
      if (!saved) throw new RequestError(409, 'Publication changed or was removed. Refresh and try again.');
      return json(res, 200, { publication: saved });
    }
    throw new RequestError(404, 'Endpoint not found.');
  }

  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https://raw.githubusercontent.com https://www.iitbhu.ac.in; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path.startsWith('/api/')) return await api(req, res, path);
      if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
      if (path === '/about/awards-honours' || path === '/about/awards-honours/') {
        res.writeHead(301, { Location: '/awards/' }).end();
        return;
      }
      // Only publish generated pages and assets. Netlify’s private config files stay off the HTTP surface.
      if (!/^\/(?:[a-z0-9-]+\/?)*$/.test(path) && !/^\/assets\/[a-z0-9-]+\.(?:webp|svg|js|css)$/.test(path)) {
        throw new RequestError(404, 'Page not found.');
      }
      let target = resolve(root, '.' + path);
      if (target !== root && !target.startsWith(root + sep)) throw new RequestError(404, 'Page not found.');
      if (!extname(target)) target = join(target, 'index.html');
      const info = await stat(target).catch(() => null);
      if (!info?.isFile()) throw new RequestError(404, 'Page not found.');
      if (path.startsWith('/admin')) res.setHeader('X-Robots-Tag', 'noindex');
      res.setHeader('Content-Type', types[extname(target)] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=3600' : 'no-cache');
      res.end(req.method === 'HEAD' ? undefined : await readFile(target));
    } catch (error) {
      if (error instanceof RequestError) {
        if (error.status === 404 && path && !path.startsWith('/api/')) {
          const html = await readFile(join(root, '404.html')).catch(() => null);
          if (html) {
            res.writeHead(404, { 'Content-Type': types['.html'] }).end(req.method === 'HEAD' ? undefined : html);
            return;
          }
        }
        return json(res, error.status, { error: error.message });
      }
      if (error instanceof URIError) return json(res, 400, { error: 'Invalid URL.' });
      // Do not log PostgreSQL error text, which can include input data or connection details.
      logger.error('Request failed', error?.code ?? error?.name);
      return json(res, 503, { error: 'Service temporarily unavailable.' });
    }
  };
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}
