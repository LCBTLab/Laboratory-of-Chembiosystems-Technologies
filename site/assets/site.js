for (const filter of document.querySelectorAll('[data-filter]')) {
  const controls = filter.querySelector('.filters');
  const input = controls.querySelector('input');
  const select = controls.querySelector('select');
  const items = [...filter.querySelectorAll('[data-group]')].map(element => ({
    element,
    text: (element.textContent + ' ' + (element.dataset.keywords ?? '')).toLocaleLowerCase().replace(/\s+/g, ' ')
  }));
  const status = filter.querySelector('[role="status"]');
  const empty = filter.querySelector('.empty');

  function update() {
    const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { element, text } of items) {
      element.hidden = Boolean(select?.value && element.dataset.group !== select.value) ||
        !terms.every(term => text.includes(term));
      if (!element.hidden) count += 1;
    }
    status.textContent = count + (count === 1 ? ' publication' : ' publications');
    empty.hidden = count !== 0;
  }

  controls.hidden = false;
  input.addEventListener('input', update);
  select?.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();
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
