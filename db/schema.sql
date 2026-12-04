CREATE TABLE IF NOT EXISTS publications (
  id integer PRIMARY KEY CHECK (id > 0),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  authors text[] NOT NULL,
  journal text NOT NULL,
  year integer NOT NULL CHECK (year BETWEEN 1900 AND 2100),
  category text NOT NULL,
  doi text,
  volume text,
  pages text,
  keywords text[] NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS publications_year_id_idx ON publications (year DESC, id DESC);
