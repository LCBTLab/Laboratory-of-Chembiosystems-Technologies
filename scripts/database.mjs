import { readFile } from 'node:fs/promises';

export async function database() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before connecting to PostgreSQL.');
  const { Client } = await import('pg');
  const ca = process.env.DATABASE_CA ?? (process.env.DATABASE_CA_FILE && await readFile(process.env.DATABASE_CA_FILE, 'utf8'));
  const connectionString = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(connectionString.protocol)) throw new Error('DATABASE_URL must use PostgreSQL.');
  if (ca) {
    for (const option of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'ssl', 'uselibpqcompat']) connectionString.searchParams.delete(option);
  }
  return new Client({
    connectionString: connectionString.href,
    ssl: ca ? { ca: ca.replaceAll('\\n', '\n'), rejectUnauthorized: true } : undefined,
    connectionTimeoutMillis: 10000,
    query_timeout: 15000
  });
}
