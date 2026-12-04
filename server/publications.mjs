export const fields = 'id, title, authors, journal, year, category, doi, volume, pages, keywords';
const editFields = ['title', 'authors', 'journal', 'year', 'category', 'doi', 'volume', 'pages', 'keywords'];
const limits = { title: 1000, journal: 300, category: 200, doi: 500, volume: 100, pages: 100 };

export function validatePaper(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'Enter a publication.';
  for (const [key, length] of Object.entries(limits)) {
    if (input[key] == null && ['doi', 'volume', 'pages'].includes(key)) continue;
    if (typeof input[key] !== 'string' || input[key].length > length) return 'Check the ' + key + ' field.';
  }
  const paper = Object.fromEntries(Object.keys(limits).map(key => [key, input[key]?.trim() || null]));
  if (!paper.title || !paper.journal || !paper.category) return 'Title, journal, and category are required.';
  if (paper.doi) {
    paper.doi = paper.doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
    if (!/^10\.\d{4,}\/\S+$/i.test(paper.doi)) return 'Enter a valid DOI.';
  }
  if (!Number.isInteger(input.year) || input.year < 1900 || input.year > 2100) return 'Year must be between 1900 and 2100.';
  paper.year = input.year;
  for (const key of ['authors', 'keywords']) {
    const values = input[key];
    if (!Array.isArray(values) || values.length > 100 || values.some(value => typeof value !== 'string' || value.length > 220)) {
      return 'Check the ' + key + ' list.';
    }
    paper[key] = values.map(value => value.trim()).filter(Boolean);
  }
  if (!paper.authors.length) return 'Enter at least one author.';
  return paper;
}

const args = paper => editFields.map(key => paper[key]);
const placeholders = editFields.map((_, index) => '$' + (index + 1)).join(', ');
const assignments = editFields.map((key, index) => key + ' = $' + (index + 1)).join(', ');

export function catalog(pool) {
  return {
    async list(admin = false) {
      const status = admin ? ', xmin::text AS version' : '';
      const { rows } = await pool.query('SELECT ' + fields + status + ' FROM publications ORDER BY year DESC, id DESC');
      return rows;
    },

    async create(paper) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Serialize ID allocation against other writers using the existing integer primary key.
        await client.query('LOCK TABLE publications IN SHARE ROW EXCLUSIVE MODE');
        const { rows } = await client.query(
          'INSERT INTO publications (id, ' + editFields.join(', ') + ') ' +
          'SELECT COALESCE(MAX(id), 0) + 1, ' + placeholders + ' FROM publications RETURNING ' + fields + ', xmin::text AS version',
          args(paper)
        );
        await client.query('COMMIT');
        return rows[0];
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },

    async update(id, version, paper) {
      const { rows } = await pool.query(
        'UPDATE publications SET ' + assignments + ' WHERE id = $10 AND xmin::text = $11 RETURNING ' + fields + ', xmin::text AS version',
        [...args(paper), id, version]
      );
      return rows[0];
    },

    async remove(id, version) {
      const { rowCount } = await pool.query('DELETE FROM publications WHERE id = $1 AND xmin::text = $2', [id, version]);
      return rowCount === 1;
    }
  };
}
