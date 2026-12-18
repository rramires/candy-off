const mirror = document.querySelector('#mirror');
const mirrorHint = document.querySelector('#mirror-hint');
const errorMessage = document.querySelector('#error');
const blurSection = document.querySelector('#blur-section');
const blurControls = document.querySelector('#blur-controls');
const pageMessage = document.querySelector('#page-message');
const count = document.querySelector('#blur-count');
const blurredItemList = document.querySelector('#blurred-items');
const search = document.querySelector('#field-search');
const fieldList = document.querySelector('#fields');
const emptyFields = document.querySelector('#empty-fields');
const finish = document.querySelector('#finish');
const clear = document.querySelector('#clear');

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
let fields = [];
let commands = Promise.resolve();

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

async function configureMirror() {
  if (!tab?.url || new URL(tab.url).origin !== 'https://meet.google.com') return;

  const { mirrorMeet = false } = await chrome.storage.local.get('mirrorMeet');
  mirror.checked = mirrorMeet;
  mirror.disabled = false;
  mirrorHint.textContent = 'Altera os vídeos exibidos nesta página do Meet.';

  mirror.addEventListener('change', async () => {
    const checked = mirror.checked;
    mirror.disabled = true;
    try {
      await chrome.storage.local.set({ mirrorMeet: checked });
      showError('');
    } catch {
      mirror.checked = !checked;
      showError('Não foi possível salvar o ajuste de espelhamento.');
    } finally {
      mirror.disabled = false;
    }
  });
}

function send(action, data) {
  return chrome.tabs.sendMessage(tab.id, { source: 'hide-elements', action, ...data }, { frameId: 0 });
}

async function connectToPage() {
  try {
    return await send('list');
  } catch {
    const target = { tabId: tab.id };
    await chrome.scripting.insertCSS({ target, files: ['page.css'], origin: 'USER' });
    await chrome.scripting.executeScript({ target, files: ['page.js'] });
    return send('list');
  }
}

function searchText(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
}

function renderFields() {
  const query = searchText(search.value.trim());
  const visibleFields = fields.filter(field => searchText(field.label).includes(query));
  fieldList.replaceChildren(...visibleFields.map(field => {
    const item = document.createElement('li');
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const text = document.createElement('span');
    label.className = 'field-option';
    checkbox.type = 'checkbox';
    checkbox.checked = field.masked;
    checkbox.dataset.id = field.id;
    text.textContent = field.label;
    label.append(checkbox, text);
    item.append(label);
    return item;
  }));
  emptyFields.hidden = visibleFields.length > 0;
  emptyFields.textContent = fields.length ? 'Nenhum campo corresponde à busca.' :
    'Nenhum campo editável visível nesta página.';
}

function renderBlurredItems(items) {
  blurredItemList.replaceChildren(...items.map((name, index) => {
    const item = document.createElement('li');
    const label = `Item ${index + 1}`;
    item.textContent = name ? `${label} (${name})` : label;
    return item;
  }));
  blurredItemList.hidden = items.length === 0;
}

function renderState(state) {
  renderBlurredItems(state.blurredItems);
  count.hidden = false;
  count.textContent = state.total === 1 ? '1 item desfocado' : `${state.total} itens desfocados`;
  finish.disabled = !state.editing;
  clear.disabled = !state.total;
  if (state.fields) {
    fields = state.fields;
    renderFields();
  }
  showError(state.error || '');
}

function runCommand(action, data, onSuccess, onFailure) {
  commands = commands.then(async () => {
    try {
      const state = await send(action, data);
      renderState(state);
      onSuccess?.(state);
    } catch {
      onFailure?.();
      showError('A conexão com a página mudou. Abra o painel novamente.');
    }
  });
}

search.addEventListener('input', renderFields);
fieldList.addEventListener('change', ({ target }) => {
  if (!target.matches('input[data-id]')) return;
  const field = fields.find(item => item.id === Number(target.dataset.id));
  if (!field) return;
  const enabled = target.checked;
  runCommand('set-field', { id: field.id, enabled }, state => {
    if (!state.error) field.masked = enabled;
  }, () => {
    target.checked = field.masked;
  });
});

document.querySelector('#refresh-fields').addEventListener('click', () => runCommand('list'));
document.querySelector('#pick').addEventListener('click', () => runCommand('pick', undefined, () => window.close()));
finish.addEventListener('click', () => runCommand('finish', undefined, () => window.close()));
clear.addEventListener('click', () => runCommand('clear'));

try {
  renderState(await connectToPage());
  pageMessage.hidden = true;
  blurControls.hidden = false;
} catch {
  pageMessage.textContent = 'O Chrome não permite aplicar desfoque nesta página.';
} finally {
  blurSection.removeAttribute('aria-busy');
}

try {
  await configureMirror();
} catch {
  showError('Não foi possível carregar o ajuste de espelhamento.');
}
