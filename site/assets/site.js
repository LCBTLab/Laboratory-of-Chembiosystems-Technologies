import { publication } from './publication.js';

const filter = document.querySelector('[data-filter]');
const featured = document.querySelector('[data-publication-featured]');
const apiOrigin = document.querySelector('meta[name="publications-api-origin"]')?.content ?? '';
const live = Boolean(document.querySelector('meta[name="publications-live"]'));

async function fetchPublications() {
  const response = await fetch(apiOrigin + '/api/publications', { cache: 'no-store', signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw new Error('Publication service unavailable.');
  const { publications } = await response.json();
  if (!Array.isArray(publications)) throw new Error('Invalid publication response.');
  return publications;
}

if (filter) {
  const controls = filter.querySelector('.filters');
  const input = controls.querySelector('input');
  const select = controls.querySelector('select');
  const list = filter.querySelector('[data-publication-list]');
  const indexRows = () => [...list.querySelectorAll('[data-group]')].map(element => ({
    element,
    text: (element.textContent + ' ' + (element.dataset.keywords ?? '')).toLocaleLowerCase().replace(/\s+/g, ' ')
  }));
  let items = indexRows();
  const status = filter.querySelector('.catalog-state');
  const countStatus = filter.querySelector('.result-count');
  const empty = filter.querySelector('.empty');

  function update() {
    const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { element, text } of items) {
      element.hidden = Boolean(select?.value && element.dataset.group !== select.value) ||
        !terms.every(term => text.includes(term));
      if (!element.hidden) count += 1;
    }
    countStatus.textContent = count + (count === 1 ? ' publication' : ' publications');
    empty.hidden = count !== 0;
  }

  controls.hidden = live;
  input.addEventListener('input', update);
  select?.addEventListener('change', update);
  if (!live) update();

  async function refreshCatalog() {
    status.hidden = false;
    status.textContent = 'Checking for the latest publications…';
    try {
      const papers = await fetchPublications();
      const html = papers.map(paper => publication(paper)).join('');
      const years = [...new Set(papers.map(paper => paper.year))];
      const selected = select.value;
      list.innerHTML = html;
      select.replaceChildren(new Option('All years', ''), ...years.map(year => new Option(year, year)));
      select.value = years.some(year => String(year) === selected) ? selected : '';
      items = indexRows();
      controls.hidden = false;
      status.hidden = true;
      update();
    } catch {
      status.textContent = live ? 'Publications are temporarily unavailable. Refresh to try again.' :
        'Live publications are temporarily unavailable. Showing the archived catalog.';
    }
  }
  refreshCatalog();
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshCatalog();
  });
}

if (featured) {
  if (live) featured.textContent = 'Loading publications…';
  fetchPublications().then(papers => {
    featured.innerHTML = papers.length ? papers.slice(0, 3).map(paper => publication(paper, false)).join('') :
      '<p>No publications have been published.</p>';
  }).catch(() => {
    if (live) featured.textContent = 'Publications are temporarily unavailable.';
  });
}

const dialog = document.querySelector('dialog');
if (dialog?.showModal) {
  const image = dialog.querySelector('img');
  const caption = dialog.querySelector('p');
  let opener;
  for (const link of document.querySelectorAll('[data-photo]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      image.src = link.href;
      const title = link.closest('figure').querySelector('figcaption').textContent;
      caption.textContent = title;
      image.alt = title;
      dialog.showModal();
    });
  }
  dialog.addEventListener('close', () => opener?.focus());
}
