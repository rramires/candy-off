const { pageUrl, storageKey, read } = candyOffSavedPages;
const extensionSwitch = document.querySelector('#extension-enabled');
const pausedMessage = document.querySelector('#paused-message');
const blurSetup = document.querySelector('#blur-setup');
const mirror = document.querySelector('#mirror');
const mirrorHint = document.querySelector('#mirror-hint');
const errorMessage = document.querySelector('#error');
const blurSection = document.querySelector('#blur-section');
const blurControls = document.querySelector('#blur-controls');
const pageMessage = document.querySelector('#page-message');
const blurredItemList = document.querySelector('#blurred-items');
const strength = document.querySelector('#blur-strength');
const strengthValue = document.querySelector('#blur-strength-value');
const search = document.querySelector('#field-search');
const fieldList = document.querySelector('#fields');
const emptyFields = document.querySelector('#empty-fields');
const finish = document.querySelector('#finish');
const clear = document.querySelector('#clear');
const remember = document.querySelector('#remember-page');
const missingSelections = document.querySelector('#missing-selections');
const missingElements = document.querySelector('#missing-elements');
const savedPages = document.querySelector('#saved-pages');
const savedPageList = document.querySelector('#saved-page-list');
const noSavedPages = document.querySelector('#no-saved-pages');
const clearSavedPages = document.querySelector('#clear-saved-pages');

document.documentElement.lang = chrome.i18n.getMessage('documentLanguage');
for (const element of document.querySelectorAll('[data-i18n]')) {
  const message = chrome.i18n.getMessage(element.dataset.i18n);
  const attribute = element.dataset.i18nAttribute;
  if (attribute) element.setAttribute(attribute, message);
  else element.textContent = message;
}

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
let fields = [];
let commands = Promise.resolve();
let editing = false;
let mirrorAvailable = false;
let switchChanged = false;

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function renderExtensionEnabled(enabled) {
  extensionSwitch.checked = enabled;
  pausedMessage.hidden = enabled;
  blurSetup.disabled = !enabled;
  finish.disabled = !enabled || !editing;
  mirror.disabled = !enabled || !mirrorAvailable;
}

async function configureExtensionSwitch() {
  try {
    const { extensionEnabled } = await chrome.storage.local.get({ extensionEnabled: true });
    if (!switchChanged) renderExtensionEnabled(extensionEnabled !== false);
    extensionSwitch.disabled = false;
  } catch {
    showError(chrome.i18n.getMessage('extensionSwitchError'));
  }
}

extensionSwitch.addEventListener('change', async () => {
  const enabled = extensionSwitch.checked;
  extensionSwitch.disabled = true;
  try {
    await chrome.storage.local.set({ extensionEnabled: enabled });
    renderExtensionEnabled(enabled);
    if (!blurControls.hidden) await runCommand('list');
  } catch {
    renderExtensionEnabled(!enabled);
    showError(chrome.i18n.getMessage('extensionSwitchError'));
  } finally {
    extensionSwitch.disabled = false;
  }
});

async function configureMirror() {
  if (!tab?.url || new URL(tab.url).origin !== 'https://meet.google.com') return;

  const { mirrorMeet = false } = await chrome.storage.local.get('mirrorMeet');
  mirror.checked = mirrorMeet;
  mirrorAvailable = true;
  mirror.disabled = !extensionSwitch.checked;
  mirrorHint.textContent = chrome.i18n.getMessage('mirrorEffect');

  mirror.addEventListener('change', async () => {
    const checked = mirror.checked;
    mirror.disabled = true;
    try {
      await chrome.storage.local.set({ mirrorMeet: checked });
      showError('');
    } catch {
      mirror.checked = !checked;
      showError(chrome.i18n.getMessage('mirrorSaveError'));
    } finally {
      mirror.disabled = !extensionSwitch.checked;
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
    await chrome.scripting.executeScript({ target, files: ['saved-pages.js', 'page.js'] });
    return send('list');
  }
}

function searchText(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase(document.documentElement.lang);
}

function createBlurOption({ id, label, masked }) {
  const item = document.createElement('li');
  const control = document.createElement('label');
  const checkbox = document.createElement('input');
  const text = document.createElement('span');
  control.className = 'blur-option';
  checkbox.type = 'checkbox';
  checkbox.defaultChecked = masked;
  checkbox.dataset.id = id;
  text.textContent = label;
  control.append(checkbox, text);
  item.append(control);
  return item;
}

function renderFields() {
  const query = searchText(search.value.trim());
  const visibleFields = fields.filter(field => searchText(field.label).includes(query));
  fieldList.replaceChildren(...visibleFields.map(createBlurOption));
  emptyFields.hidden = visibleFields.length > 0;
  emptyFields.textContent = chrome.i18n.getMessage(fields.length ? 'noMatchingFields' : 'noEditableFields');
}

function renderSelectedItems(items) {
  blurredItemList.replaceChildren(...items.map(({ id, name, masked }, index) => {
    const number = String(index + 1);
    const label = name ? chrome.i18n.getMessage('namedItem', [number, name]) :
      chrome.i18n.getMessage('unnamedItem', number);
    return createBlurOption({ id, label, masked });
  }));
  blurredItemList.hidden = items.length === 0;
}

function renderState(state) {
  if (state.selectedItems) renderSelectedItems(state.selectedItems);
  editing = state.editing;
  finish.disabled = !extensionSwitch.checked || !editing;
  clear.disabled = !state.total && !state.remembered && !state.missing.length;
  remember.hidden = !state.canRemember;
  remember.disabled = state.remembered;
  remember.textContent = chrome.i18n.getMessage(state.remembered ? 'pageRemembered' : 'rememberPage');
  missingSelections.hidden = !state.missing.length;
  missingElements.replaceChildren(...state.missing.map(name => {
    const item = document.createElement('li');
    item.textContent = name;
    return item;
  }));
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
      showError(chrome.i18n.getMessage('connectionChanged'));
    }
  });
  return commands;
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

blurredItemList.addEventListener('change', ({ target }) => {
  if (!target.matches('input[data-id]')) return;
  const enabled = target.checked;
  runCommand('set-item', { id: Number(target.dataset.id), enabled }, state => {
    if (!state.error) target.defaultChecked = enabled;
  }, () => {
    target.checked = target.defaultChecked;
  });
});

function renderStrength() {
  strengthValue.value = `${strength.value} px`;
  strength.setAttribute('aria-valuetext', strengthValue.value);
}

strength.addEventListener('input', () => {
  renderStrength();
  runCommand('set-strength', { level: strength.valueAsNumber });
});

document.querySelector('#refresh-fields').addEventListener('click', () => runCommand('list'));
document.querySelector('#pick').addEventListener('click', () => runCommand('pick', undefined, () => window.close()));
finish.addEventListener('click', () => runCommand('finish', undefined, () => window.close()));
clear.addEventListener('click', () => runCommand('clear'));

remember.addEventListener('click', async () => {
  const url = pageUrl(tab?.url);
  if (!url) return;
  remember.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({
      source: 'candy-off-saved-pages',
      action: 'request-remember',
      tabId: tab.id,
      url,
    });
    if (!result?.ok) throw new Error('Could not remember the page');
    if (result.granted) {
      renderState(result.state);
    } else {
      remember.disabled = false;
      showError(chrome.i18n.getMessage('siteAccessNeeded'));
    }
  } catch {
    remember.disabled = false;
    showError(chrome.i18n.getMessage('savedPageWriteError'));
  }
});

function renderSavedPages(pages) {
  const urls = Object.keys(pages).sort();
  savedPageList.replaceChildren(...urls.map(url => {
    const item = document.createElement('li');
    item.className = 'saved-page';
    const address = document.createElement('span');
    address.textContent = url;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-button';
    remove.textContent = chrome.i18n.getMessage('removeSavedPage');
    remove.setAttribute('aria-label', chrome.i18n.getMessage('removeSavedPageLabel', url));
    remove.addEventListener('click', () => removeSavedPages('forget', url));
    item.append(address, remove);
    return item;
  }));
  savedPageList.hidden = !urls.length;
  clearSavedPages.hidden = !urls.length;
  noSavedPages.hidden = Boolean(urls.length);
}

async function removeSavedPages(action, url) {
  try {
    const result = await chrome.runtime.sendMessage({ source: 'candy-off-saved-pages', action, url });
    if (!result?.ok) throw new Error('Saved pages command failed');
    if (!blurControls.hidden) await runCommand('list');
  } catch {
    showError(chrome.i18n.getMessage('savedPageWriteError'));
  }
}

savedPages.addEventListener('toggle', async () => {
  if (!savedPages.open) return;
  try {
    renderSavedPages(await read());
  } catch {
    showError(chrome.i18n.getMessage('savedPagesLoadError'));
  }
});
clearSavedPages.addEventListener('click', () => removeSavedPages('forget-all'));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[storageKey]) renderSavedPages(changes[storageKey].newValue ?? {});
  if (changes.extensionEnabled) {
    switchChanged = true;
    renderExtensionEnabled(changes.extensionEnabled.newValue !== false);
  }
});

await configureExtensionSwitch();

try {
  const state = await connectToPage();
  strength.max = state.maxBlurStrength;
  strength.value = state.blurStrength;
  renderStrength();
  renderState(state);
  pageMessage.hidden = true;
  blurControls.hidden = false;
} catch {
  pageMessage.textContent = chrome.i18n.getMessage('unsupportedPage');
} finally {
  blurSection.removeAttribute('aria-busy');
}

try {
  await configureMirror();
} catch {
  showError(chrome.i18n.getMessage('mirrorLoadError'));
}
