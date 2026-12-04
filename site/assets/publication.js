export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function row({meta, title, copy, action, group, keywords}) {
  return '<article class="row"' + (group !== undefined ? ' data-group="' + escape(group) + '" data-keywords="' + escape(keywords?.join(' ')) + '"' : '') + '><p class="row-meta">' + meta +
    '</p><div><h3>' + escape(title) + '</h3>' + (copy ? '<p>' + copy + '</p>' : '') + '</div>' + (action || '') + '</article>';
}
export function publication(paper, searchable = true) {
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
