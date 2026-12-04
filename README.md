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

## Render backend and CMS

1. Push the `website-redesign` branch to GitHub. In Render, create a Blueprint from that branch and its root `render.yaml`. Review the plan and apply only the single **Free** web service in Oregon. The Blueprint references no database resource.
2. For `DATABASE_URL`, paste the **Internal Database URL** from [lcbt-publications-preview](https://dashboard.render.com/d/dpg-dc96tad9el5s73aqomu0-a) into Render’s secret prompt. This database already contains 55 publications. The service reads and edits the existing table and runs no import or schema changes on launch.
3. Render generates `CMS_ADMIN_PASSWORD`. Retrieve it privately in the web service’s **Environment** settings, save it in a password manager, and use it to sign in at `/admin/` on the Render service URL. The CMS manages publications. The remaining content continues to come from the site repository.
4. Once Render reports **Live**, open `/api/health` and `/api/publications` on the service URL. The first is a process check. The second should return 55 publications from PostgreSQL. Open `/publications/` to verify the live list and filters, then sign in to the CMS. To test edits without touching existing records, add a temporary record, edit it, delete it, and check that the count returns to 55.

For a manual Web Service instead of a Blueprint, use Node, **Free**, and **Oregon**. The build command is `npm install --omit=dev && BUILD_CMS=1 npm run build`, the start command is `npm start`, and the health-check path is `/api/health`. Set `DATABASE_URL`, a securely generated random `CMS_ADMIN_PASSWORD` of at least 20 characters, and `PUBLIC_SITE_ORIGINS=https://lcbtiitbhu.netlify.app` in Render’s Environment page. Add a comma-separated preview origin there only when you need to test a different Netlify URL.

## Netlify

Point Netlify at the redesign branch, leave the base directory blank for this checkout, and set the build variable `PUBLICATIONS_API_ORIGIN` to the verified HTTPS Render service origin without a path. Netlify runs `npm run build` and publishes `dist`. The browser fetches publication data directly from Render. Render allows the configured Netlify origin for the public API. The CMS lives on the Render service, and database credentials are only configured on Render. Use a deploy preview before promoting to the lab domain.

The Netlify build with `PUBLICATIONS_API_ORIGIN` and the Render build with `BUILD_CMS=1` fetch their catalogs at runtime. An unconfigured local build shows the repository’s publication archive. The older site’s Supabase CMS and any records exclusive to it require a separate migration to move to the redesign.
