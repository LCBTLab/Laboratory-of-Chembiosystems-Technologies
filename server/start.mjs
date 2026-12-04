import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseOptions } from '../scripts/database.mjs';
import { createApp } from './app.mjs';
import { catalog } from './publications.mjs';

const port = Number(process.env.PORT ?? 10000);
const origin = process.env.CMS_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + port;
const pool = new pg.Pool({ ...await databaseOptions(), max: 5, query_timeout: 12000 });
pool.on('error', error => console.error('PostgreSQL idle connection failed', error.code ?? error.name));
const server = createServer(createApp({
  catalog: catalog(pool),
  directory: fileURLToPath(new URL('../dist/', import.meta.url)),
  origin,
  password: process.env.CMS_ADMIN_PASSWORD,
  publicOrigins: (process.env.PUBLIC_SITE_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean)
}));
server.listen(port, '0.0.0.0', () => console.log('LCBT publication service listening on port ' + port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => pool.end().catch(() => { process.exitCode = 1; })));
}
