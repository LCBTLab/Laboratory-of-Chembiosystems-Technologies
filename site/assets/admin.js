const status = document.querySelector('#cms-status');
const login = document.querySelector('#cms-login');
const editor = document.querySelector('#cms-editor');
const form = document.querySelector('#cms-paper');
const select = document.querySelector('#cms-select');
const save = document.querySelector('#cms-save');
const remove = document.querySelector('#cms-delete');
const logout = document.querySelector('#cms-logout');
const textFields = ['title', 'journal', 'category', 'doi', 'volume', 'pages', 'year'];
const listFields = ['authors', 'keywords'];
let papers = [];
let pending = false;

function showEditor(signedIn) {
  login.hidden = signedIn;
  editor.hidden = !signedIn;
}
async function request(path, method = 'GET', data) {
  const response = await fetch('/api/admin/' + path, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(90000)
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== 'session') showEditor(false);
  if (!response.ok) throw new Error(result.error || 'The CMS is unavailable. Try again.');
  return result;
}
function loadForm() {
  const paper = papers.find(record => String(record.id) === select.value);
  for (const key of textFields) form.elements[key].value = paper?.[key] ?? '';
  for (const key of listFields) form.elements[key].value = paper?.[key]?.join('\n') ?? '';
  remove.hidden = !paper;
  save.textContent = paper ? 'Save changes' : 'Add publication';
  return paper;
}
async function refresh(selected = '') {
  ({ publications: papers } = await request('publications'));
  select.replaceChildren(new Option('Add a new publication', ''), ...papers.map(paper =>
    new Option(paper.year + ' · ' + paper.title, String(paper.id))));
  select.value = selected;
  loadForm();
}
function action(button, handler) {
  return async event => {
    event.preventDefault();
    if (pending) return;
    pending = true;
    button.disabled = true;
    select.disabled = true;
    try {
      await handler();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      select.disabled = false;
      pending = false;
    }
  };
}
select.addEventListener('change', loadForm);
login.addEventListener('submit', action(login.querySelector('button'), async () => {
  status.textContent = 'Signing in…';
  const password = login.elements.password.value;
  login.reset();
  await request('session', 'POST', { password });
  await refresh();
  showEditor(true);
  status.textContent = 'Signed in.';
  requestAnimationFrame(() => select.focus());
}));
logout.addEventListener('click', action(logout, async () => {
  await request('session', 'DELETE');
  papers = [];
  select.replaceChildren(new Option('Add a new publication', ''));
  loadForm();
  showEditor(false);
  status.textContent = 'Signed out.';
  login.elements.password.focus();
}));
form.addEventListener('submit', action(save, async () => {
  const id = select.value;
  const record = papers.find(paper => String(paper.id) === id);
  const data = Object.fromEntries(textFields.map(key => [key, form.elements[key].value]));
  data.year = Number(data.year);
  for (const key of listFields) data[key] = form.elements[key].value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  if (record) data.version = record.version;
  const { publication } = await request('publications' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', data);
  status.textContent = id ? 'Publication updated.' : 'Publication added.';
  await refresh(String(publication.id));
}));
remove.addEventListener('click', action(remove, async () => {
  const record = papers.find(paper => String(paper.id) === select.value);
  if (!record || !window.confirm('Delete “' + record.title + '”?')) return;
  await request('publications/' + record.id, 'DELETE', { version: record.version });
  status.textContent = 'Publication deleted.';
  await refresh();
  requestAnimationFrame(() => select.focus());
}));

try {
  const { authenticated } = await request('session');
  if (authenticated) await refresh();
  showEditor(authenticated);
  status.textContent = authenticated ? 'Signed in.' : 'Sign in to manage publications.';
} catch (error) {
  status.textContent = error.message;
  showEditor(false);
}
