# LCBT · IIT (BHU) Varanasi

The public website for the Laboratory of ChemBiosystems and Technologies. The build generates complete HTML pages. Publication search and the gallery viewer are progressive enhancements.

## Local preview

Requires Node 22. For a preview using the repository’s publication snapshot:

```sh
npm run build
npm run check
npx serve dist
```

Edit people, projects, news, photos, awards, and patents in `content/lab.json`. The public site uses research records from the lab’s website source and photos from the lab archive. The cellulose illustration was generated for the redesign.

Hero artwork in `site/assets/hero.webp` and `site/assets/hero-mobile.webp` was created with built-in ImageGen. The generation prompt was:

> Landscape fine-art editorial macro photograph for a sustainable materials university laboratory homepage. Intersecting ultra-thin translucent amber and honey-gold cellulose sheets with natural branching wood-fibre grain, sculptural curling forms, extremely detailed microstructure, against a deep near-black forest green background. Main sculpture on the right two-thirds, dark negative space toward left. Directional backlight, restrained deep olive shadows, candid material texture, subtle photographic grain, premium contemporary scientific journal cover. Photograph only, no text, no graphics, no people, no lab equipment.

## Railway PostgreSQL

1. Provision a PostgreSQL service on Railway. Use private connectivity for services within Railway and the TLS-enabled public connection for Netlify’s build runner. Follow your service’s TLS instructions and provide its CA as `DATABASE_CA` or `DATABASE_CA_FILE` if the certificate is self-signed. Keep certificate and hostname verification enabled.
2. Install dependencies with `npm install`. Set `DATABASE_URL` in your environment and run `npm run db:seed` with a database role that can create tables. The seed inserts missing IDs in one transaction and preserves edits to existing records.
3. Grant a dedicated build role `USAGE` on the schema and `SELECT` on `publications`. Put that role’s connection URL and any required CA in Netlify’s build-scoped environment variables. The credentials stay with the build process. Deploy again after publication changes.

Local and preview builds can use the checked-in publication snapshot by leaving `DATABASE_URL` unset. A database-configured build fails if the connection fails or the catalog is empty.

## Netlify

Point the project at this directory. The provided `netlify.toml` runs `npm run build` and publishes `dist`. The published directory includes Netlify response headers and a redirect for the former awards URL. Use a deploy preview to check the result before promoting it to the existing domain.

If the redesign lives at the root of the selected GitHub branch, leave the Netlify base directory blank. If you add this directory to the existing codebase, set the base directory to its path. The public redesign uses the PostgreSQL publication catalog and repository-managed content. The existing Supabase CMS and any live-only records remain with the existing site and require a separate migration before replacing that workflow.
