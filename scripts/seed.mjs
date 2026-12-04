import { readFile } from 'node:fs/promises';
import { database } from './database.mjs';

const { publications } = JSON.parse(await readFile(new URL('../content/lab.json', import.meta.url)));
const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
const client = await database();
try {
  await client.connect();
  await client.query('BEGIN');
  await client.query(schema);
  for (const paper of publications) {
    await client.query(
      `INSERT INTO publications (id, title, authors, journal, year, category, doi, volume, pages, keywords)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (id) DO NOTHING`,
      [paper.id, paper.title, paper.authors, paper.journal, paper.year, paper.category, paper.doi, paper.volume, paper.pages, paper.keywords ?? []]
    );
  }
  await client.query('COMMIT');
  console.log('Publication catalog initialized.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end();
}
