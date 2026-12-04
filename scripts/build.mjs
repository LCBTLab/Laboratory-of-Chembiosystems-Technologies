import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { database } from './database.mjs';

const root = new URL('../', import.meta.url);
const archive = JSON.parse(await readFile(new URL('content/lab.json', root)));
const institute = 'https://www.iitbhu.ac.in/dept/bce/people/prodyutbce';
const email = 'prodyut.bce@iitbhu.ac.in';
const lab = 'Laboratory of ChemBiosystems and Technologies';
const links = [['/research/', 'Research'], ['/publications/', 'Publications'], ['/team/', 'People'], ['/news/', 'News'], ['/gallery/', 'Gallery']];
const address = 'School of Biochemical Engineering<br>IIT (BHU) Varanasi, Uttar Pradesh 221005';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const safeLink = value => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? escape(url.href) : '';
  } catch {
    return '';
  }
};
const photo = (src, alt, cls = '') => {
  const url = src?.startsWith('/assets/') ? escape(src) : safeLink(src);
  return url ? '<img class="' + cls + '" src="' + url + '" alt="' + escape(alt) + '" loading="lazy" decoding="async">' : '';
};
const button = (href, label, secondary = false) => '<a class="button' + (secondary ? ' outline' : '') + '" href="' + href + '">' + label + '</a>';
const mark = '<span class="mark" aria-hidden="true"><i></i><i></i><i></i></span>';
const brand = '<a class="brand" href="/" aria-label="LCBT home">' + mark + '<span>LCBT<small>IIT (BHU) VARANASI</small></span></a>';
const navigation = page => links.map(([href, label]) => '<a href="' + href + '"' + (page === href ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
const capabilities = [
  ['Biopolymers & nanocellulose', 'We investigate how cellulose and other renewable polymers can be engineered into functional materials.'],
  ['Circular materials & packaging', 'We develop uses for agricultural residues and campus biomass, including packaging and other alternatives to petroleum-derived materials.'],
  ['Biomaterials & devices', 'We study hydrogels and biodegradable materials for applications such as wound care, sensing and medical devices.']
];
const dateLabel = value => value && /^\d{4}-\d{2}-\d{2}$/.test(value)
  ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value))
  : escape(value);

function shell(page, title, description, body) {
  const fullTitle = page === '/' ? 'LCBT · IIT (BHU) Varanasi' : title + ' · LCBT';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(fullTitle) + '</title><meta name="description" content="' + escape(description) +
    '"><meta name="theme-color" content="#18251d"><meta property="og:type" content="website"><meta property="og:title" content="' +
    escape(fullTitle) + '"><meta property="og:description" content="' + escape(description) +
    '"><link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/style.css"><script src="/assets/site.js" defer></script></head><body>' +
    '<a class="skip" href="#content">Skip to content</a><header class="header"><div class="wrap top">' + brand +
    '<nav aria-label="Primary">' + navigation(page) + '</nav><a class="visit" href="/contact/">Get in touch</a></div></header><main id="content">' +
    body + '</main><footer><div class="wrap footer"><div>' + brand + '<p>' + lab + '</p></div><div><p>' + address +
    '</p><a href="mailto:' + email + '">' + email + '</a></div><div class="foot-links"><a href="/about/">About</a><a href="/awards/">Awards</a><a href="/patents/">Patents</a><a href="/opportunities/">Opportunities</a><a href="/contact/">Contact</a></div></div></footer></body></html>';
}
function intro(label, title, description) {
  return '<section class="intro"><div class="wrap"><p class="eyebrow">' + label + '</p><h1>' + title + '</h1><p class="lede">' + description + '</p></div></section>';
}
const listing = (body, extra = '') => '<section class="wrap listing ' + extra + '">' + body + '</section>';
function row({meta, title, copy, action, group, keywords}) {
  return '<article class="row"' + (group !== undefined ? ' data-group="' + escape(group) + '" data-keywords="' + escape(keywords?.join(' ')) + '"' : '') + '><p class="row-meta">' + meta +
    '</p><div><h3>' + escape(title) + '</h3>' + (copy ? '<p>' + copy + '</p>' : '') + '</div>' + (action || '') + '</article>';
}
function publication(paper, searchable = true) {
  const doi = String(paper.doi ?? '').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  const href = /^10\.\d{4,}\/\S+$/i.test(doi) ? 'https://doi.org/' + escape(doi) : '';
  const citation = [paper.journal, paper.volume, paper.pages].filter(Boolean).map(escape).join(' · ');
  return row({
    meta: escape(paper.year) + '<span>' + escape(paper.category) + '</span>',
    title: paper.title, copy: citation + '<br>' + paper.authors.map(escape).join(', '),
    action: href ? '<a class="text-link paper-link" href="' + href + '" aria-label="' +
      escape('Read paper: ' + paper.title) + '">Read paper</a>' : '',
    group: searchable ? paper.year : undefined, keywords: paper.keywords
  });
}
function searchList(items, label, choices = [], choiceLabel = '') {
  const select = choices.length ? '<label>' + choiceLabel + '<select><option value="">All ' +
    choiceLabel.toLowerCase() + 's</option>' + choices.map(value => '<option>' + escape(value) + '</option>').join('') + '</select></label>' : '';
  return '<div data-filter><div class="filters" hidden><label>' + label +
    '<input type="search" placeholder="Search by keyword"></label>' + select +
    '</div><p class="result-count" role="status"></p><div>' + items +
    '</div><p class="empty" hidden>No matching records.</p></div>';
}
function person(p) {
  const initials = p.name.split(/\s+/).filter(Boolean).map(part => part.charAt(0)).slice(0, 2).join('');
  const profile = safeLink(p.linkedin);
  return '<article class="person">' + (photo(p.image, '') || '<div class="initials" aria-hidden="true">' + escape(initials) + '</div>') +
    '<p class="eyebrow">' + escape(p.degree) + '</p><h3>' + escape(p.name) + '</h3>' +
    (p.specialization ? '<p>' + escape(p.specialization) + '</p>' : '') +
    (p.placed_in ? '<p>' + escape(p.placed_in) + '</p>' : '') +
    (profile ? '<a class="text-link" href="' + profile + '">LinkedIn<span class="sr-only"> for ' + escape(p.name) + '</span></a>' : '') + '</article>';
}
const themes = capabilities.map(([name, summary], i) => '<article class="theme"><span class="glyph glyph-' + i +
  '" aria-hidden="true"></span><h3>' + name + '</h3><p>' + summary + '</p></article>').join('');
const principal = '<div class="principal"><div><p class="eyebrow">Principal investigator</p><h2>Dr. Prodyut Dhar</h2>' +
  '<p>Associate Professor, School of Biochemical Engineering</p><a class="text-link" href="' + institute + '">IIT (BHU) faculty profile</a></div>' +
  photo('https://www.iitbhu.ac.in/sites/default/files/styles/medium/public/pictures/2022-11/WhatsApp%20Image%202022-10-28%20at%201.30.17%20PM.jpeg?itok=4pE8AbrA', '') + '</div>';

let papers = archive.publications;
if (process.env.DATABASE_URL) {
  const client = await database();
  try {
    await client.connect();
    ({ rows: papers } = await client.query('SELECT id, title, authors, journal, year, category, doi, volume, pages, keywords FROM publications ORDER BY year DESC, id DESC'));
    if (papers.length === 0) throw new Error('Publications table is empty. Run npm run db:seed.');
  } finally {
    await client.end();
  }
}
papers.sort((a, b) => b.year - a.year || b.id - a.id);

const pages = new Map();
function page(path, title, description, body) {
  pages.set(path, shell(path, title, description, body));
}
page('/', lab, 'A sustainable materials and biochemical engineering research laboratory at IIT (BHU) Varanasi.',
  '<section class="hero"><picture><source media="(max-width: 650px)" srcset="/assets/hero-mobile.webp"><img src="/assets/hero.webp" width="1600" height="900" alt="" fetchpriority="high"></picture><div class="wrap hero-content">' +
  '<p class="eyebrow">' + lab + '</p><h1>Materials with<br><em>a second life.</em></h1>' +
  '<p class="hero-summary">We turn renewable biomass into materials for packaging, healthcare, and a more circular economy.</p><div class="button-row">' +
  button('/research/', 'Explore our research') + button('/publications/', 'Browse publications', true) +
  '</div></div><div class="wrap hero-caption">Cellulose-inspired material illustration</div></section>' +
  '<section class="wrap focus"><div class="heading-row"><div><p class="eyebrow">Research at LCBT</p><h2>What we work on</h2></div><a class="text-link" href="/research/">Research projects</a></div><div class="themes">' +
  themes + '</div></section><section class="paper-section"><div class="wrap focus"><div class="heading-row"><div><p class="eyebrow">Research archive</p><h2>Selected publications</h2></div>' +
  '<a class="text-link" href="/publications/">Browse all publications</a></div>' + papers.slice(0, 3).map(p => publication(p, false)).join('') + '</div></section>' +
  '<section class="wrap focus team-feature"><figure>' + photo('/assets/team-2024.webp', 'LCBT lab members together in June 2024') +
  '<figcaption>Lab gathering · June 2024</figcaption></figure><div><p class="eyebrow">The lab</p><h2>Meet the people behind the work.</h2><p>LCBT is based in the School of Biochemical Engineering at IIT (BHU) Varanasi.</p>' +
  button('/team/', 'Meet the team') + '</div></section>');
page('/publications/', 'Publications', 'Search publications from the LCBT research archive.',
  intro('Research archive', 'Publications', 'Find journal articles by title, author, topic, or year.') + listing(searchList(
    papers.map(p => publication(p)).join(''), 'Search publications', [...new Set(papers.map(p => p.year))], 'Year')));
page('/research/', 'Research', 'Research themes and funded projects in sustainable materials and biochemical engineering.',
  intro('Our work', 'Research', 'We study how renewable materials can be designed for specific uses, from everyday packaging to biomedical devices.') +
  listing('<div class="themes">' + themes + '</div>' + [
    ['Funded research', archive.projects], ['Industry projects', archive.industrial]
  ].map(([name, projects]) => '<section class="subsection"><h2>' + name + '</h2>' + projects.map(p => row({
    meta: escape(p.year) + '<span>' + escape(p.role) + '</span>', title: p.project, copy: escape(p.awardingAgency)
  })).join('') + '</section>').join('')));
page('/team/', 'People', 'Meet the principal investigator, researchers, and alumni of LCBT.',
  intro('Laboratory members', 'People', 'Meet the research group and alumni of LCBT at IIT (BHU) Varanasi.') +
  listing(principal + '<section class="subsection"><h2>Research group</h2><div class="people">' + archive.currentStudents.map(person).join('') +
    '</div></section><section class="subsection"><h2>Alumni</h2><div class="people">' + archive.alumniStudents.map(person).join('') + '</div></section>'));
page('/pi/', 'Principal investigator', 'Dr. Prodyut Dhar, Associate Professor at IIT (BHU) Varanasi.',
  intro('Principal investigator', 'Dr. Prodyut Dhar', 'Associate Professor, School of Biochemical Engineering, IIT (BHU) Varanasi.') +
  listing('<p class="lede">Dr. Dhar’s research spans biodegradable polymers, nanocellulose, renewable materials, and bioengineering.</p>' +
    '<p><a class="text-link" href="' + institute + '">Institutional profile and full research record</a></p>'));
page('/about/', 'About', 'About the Laboratory of ChemBiosystems and Technologies at IIT (BHU) Varanasi.',
  intro('About the lab', lab, 'LCBT brings biochemical engineering and materials science together to develop new uses for renewable resources.') +
  listing('<div class="themes">' + themes + '</div>' + '<div class="subsection">' + principal +
    '<p><a class="text-link" href="/awards/">Awards and honours</a></p></div>'));
page('/opportunities/', 'Opportunities', 'Inquire about research opportunities with LCBT.',
  intro('Work with us', 'Opportunities', 'Interested in graduate research, a project, or a collaboration with LCBT?') +
  listing('<div class="prose"><h2>Research enquiries</h2><p>Email Dr. Prodyut Dhar with your academic background, the research area that interests you, and the kind of opportunity you’re looking for.</p>' +
    button('mailto:' + email + '?subject=LCBT%20research%20enquiry', 'Email the lab') +
    '<p><a class="text-link" href="https://www.iitbhu.ac.in/">IIT (BHU) admissions and institute information</a></p></div>'));
page('/contact/', 'Contact', 'Contact LCBT for research, student, and industry enquiries.',
  intro('IIT (BHU) Varanasi', 'Contact', 'For academic collaborations, industry partnerships, and student research enquiries.') +
  listing('<div class="prose"><h2>Contact the lab</h2><p>' + address + '</p><p><a class="text-link" href="mailto:' + email + '">' +
    email + '</a></p><p><a href="/opportunities/">Student and research opportunities</a></p></div>'));
page('/patents/', 'Patents', 'Patent records in the LCBT archive.',
  intro('Technology development', 'Patents', 'Patent applications and grants from the lab’s records.') +
  listing(archive.patents.map(p => row({meta: escape(p.date) + '<span>' + escape(p.status) + '</span>', title: p.title,
    copy: [p.patentNumber || p.applicationNumber, p.inventors?.join(', '), p.technology].filter(Boolean).map(escape).join(' · ')
  })).join('')));
page('/news/', 'News', 'Media coverage and announcements from the LCBT archive.',
  intro('Lab updates', 'News & media', 'Coverage of the lab’s research and technology development.') +
  listing([...archive.newsItems].sort((a, b) => b.date.localeCompare(a.date)).map(item => row({
    meta: dateLabel(item.date) + '<span>' + escape(item.category) + '</span>', title: item.title,
    copy: [...(item.externalLinks ?? []), ...(item.videoLinks ?? [])].flatMap(link => {
      const url = safeLink(link.url);
      return url ? ['<a href="' + url + '">' + escape(link.title) + '</a>'] : [];
    }).join('<br>')
  })).join('')));
page('/awards/', 'Awards and honours', 'Fellowships and recognition in the LCBT archive.',
  intro('Recognition', 'Awards & honours', 'Selected fellowships, awards, and research recognitions.') +
  listing([['Fellowships', archive.fellowships], ['Research recognition', archive.recentRecognition],
    ['International awards', archive.internationalAwards], ['National awards', archive.nationalAwards]
  ].map(([name, items]) => '<section class="subsection"><h2>' + name + '</h2>' + items.map(item => row({
    meta: escape(item.year), title: item.title, copy: escape(item.organization)
  })).join('') + '</section>').join('')));
page('/gallery/', 'Gallery', 'Photographs from LCBT lab gatherings, events, and facilities.',
  intro('Life at LCBT', 'Gallery', 'Photographs from the lab and its events.') + listing('<div class="gallery">' +
    archive.galleryItems.map(item => '<figure><a href="' + escape(item.image) + '" data-photo aria-label="' +
      escape('Open photo: ' + item.title) + '">' + photo(item.image, '') + '</a><figcaption>' + escape(item.title) + '</figcaption></figure>').join('') +
    '</div><dialog aria-label="Lab photograph"><form method="dialog"><button aria-label="Close photo">Close</button></form><img alt=""><p></p></dialog>'));

const output = new URL('dist/', root);
await mkdir(output, { recursive: true });
await cp(fileURLToPath(new URL('site/', root)), fileURLToPath(output), { recursive: true });
for (const [path, html] of pages) {
  const dir = new URL('.' + path, output);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('index.html', dir), html);
}
await writeFile(new URL('404.html', output), shell('/404/', 'Page not found', 'Page not found.',
  intro('LCBT', 'Page not found', 'The page may have moved.') + listing(button('/', 'Return home'))));
console.log('Built ' + pages.size + ' pages and 404.html with ' + papers.length + ' publications (' +
  (process.env.DATABASE_URL ? 'PostgreSQL' : 'repository snapshot') + ').');
