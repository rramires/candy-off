(() => {
  if (globalThis.hideElementsPage) return;

  const { pageUrl, storageKey, read } = candyOffSavedPages;
  const writer = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const blurAttribute = 'data-hide-elements-blur';
  const defaultBlurStrength = 4;
  const maxBlurStrength = 10;
  const identifierAttributes = ['id', 'data-testid', 'data-test', 'data-cy', 'name'];
  const editableSelector = 'input, textarea, [contenteditable]';
  const textInputTypes = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number']);
  const masks = new Map();
  const missingMasks = new Set();
  const fieldIds = new WeakMap();
  let listedFields = new Map();
  let nextFieldId = 0;
  let nextItemId = 0;
  let blurStrength = defaultBlurStrength;
  let currentUrl;
  let routeVersion = 0;
  let routeReady = Promise.resolve();
  let stylesReady;
  let remembered = false;
  let persistenceError = '';
  let extensionEnabled = false;
  let enabledChanged = false;
  let editor;
  let picker;
  let frameRequest = 0;

  function isEditable(element) {
    if (element.matches(':disabled')) return false;
    if (element instanceof HTMLInputElement) {
      return !element.readOnly && textInputTypes.has(element.type);
    }
    if (element instanceof HTMLTextAreaElement) return !element.readOnly;
    return element.isContentEditable && !element.parentElement?.isContentEditable;
  }

  function isVisible(element) {
    const { width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 && getComputedStyle(element).visibility === 'visible';
  }

  function fieldLabel(element) {
    const referencedLabels = (element.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map(id => document.getElementById(id)?.textContent || '')
      .join(' ');
    const labels = Array.from(element.labels || [], label => label.textContent).join(' ');
    const label = [element.getAttribute('aria-label'), referencedLabels, labels,
      element.getAttribute('placeholder'), element.getAttribute('name'), element.id]
      .map(text => text?.replace(/\s+/g, ' ').trim())
      .find(Boolean);
    return label?.slice(0, 110) ?? '';
  }

  function listFields() {
    listedFields = new Map();
    return [...document.querySelectorAll(editableSelector)]
      .filter(element => isEditable(element) && isVisible(element))
      .map((element, index) => {
        if (!fieldIds.has(element)) fieldIds.set(element, ++nextFieldId);
        const id = fieldIds.get(element);
        listedFields.set(id, element);
        if (masks.has(element)) masks.get(element).fieldId = id;
        return {
          id,
          label: fieldLabel(element) || chrome.i18n.getMessage('unnamedField', String(index + 1)),
          masked: masks.get(element)?.enabled === true,
        };
      });
  }

  function elementName(element) {
    return (element.getAttribute('name')?.trim() || element.id.trim()).slice(0, 110);
  }

  function uniqueSelector(element) {
    for (const attribute of identifierAttributes) {
      const value = element.getAttribute(attribute);
      if (!value) continue;
      const selector = attribute === 'id' ? '#' + CSS.escape(value) :
        `${CSS.escape(element.localName)}[${attribute}="${CSS.escape(value)}"]`;
      const matches = document.querySelectorAll(selector);
      if (matches.length === 1 && matches[0] === element) return selector;
    }
    return null;
  }

  function locateElement(element) {
    const direct = uniqueSelector(element);
    if (direct) return { selector: direct, structural: false };

    const path = [];
    for (let node = element; node?.parentElement; node = node.parentElement) {
      const anchor = node === document.body ? 'body' : uniqueSelector(node);
      if (anchor) return { selector: [anchor, ...path].join(' > '), structural: true };
      let position = 1;
      for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.localName === node.localName) position++;
      }
      path.unshift(`${CSS.escape(node.localName)}:nth-of-type(${position})`);
    }
    return { selector: ['html', ...path].join(' > '), structural: true };
  }

  function findElement(mask) {
    const matches = document.querySelectorAll(mask.selector);
    const element = matches.length === 1 ? matches[0] : null;
    if (!element || element.localName !== mask.tag ||
        (element instanceof HTMLInputElement ? element.type : '') !== mask.inputType) return null;
    const label = mask.itemId ? elementName(element) : fieldLabel(element);
    return mask.structural && mask.label && mask.label !== label ? null : element;
  }

  function setMaskEnabled(mask, enabled) {
    mask.enabled = enabled;
    mask.element?.toggleAttribute(blurAttribute, enabled);
    if (!enabled) {
      mask.outline?.remove();
      delete mask.outline;
    }
  }

  function bindMask(element, mask) {
    document.documentElement.toggleAttribute('data-candy-off-active', extensionEnabled);
    mask.element = element;
    if (mask.fieldId) {
      fieldIds.set(element, mask.fieldId);
      listedFields.set(mask.fieldId, element);
    }
    masks.set(element, mask);
    setMaskEnabled(mask, mask.enabled);
  }

  function reconcileMasks() {
    for (const [element, mask] of masks) {
      if (element.isConnected) {
        element.toggleAttribute(blurAttribute, mask.enabled);
        continue;
      }
      element.removeAttribute(blurAttribute);
      mask.outline?.remove();
      delete mask.outline;
      delete mask.element;
      masks.delete(element);
      missingMasks.add(mask);
    }
    for (const mask of missingMasks) {
      const element = findElement(mask);
      if (!element || masks.has(element)) continue;
      applyStrength();
      bindMask(element, mask);
      missingMasks.delete(mask);
    }
  }

  const observer = new MutationObserver(reconcileMasks);

  function observeMasks() {
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [...identifierAttributes, 'type', 'aria-label', 'placeholder', blurAttribute],
    });
  }

  function addMask(element) {
    const existing = masks.get(element);
    if (existing) {
      setMaskEnabled(existing, true);
      return;
    }
    const isField = element.matches('input, textarea, select') || isEditable(element);
    bindMask(element, {
      ...locateElement(element),
      tag: element.localName,
      inputType: element instanceof HTMLInputElement ? element.type : '',
      label: isField ? fieldLabel(element) : elementName(element),
      fieldId: fieldIds.get(element),
      itemId: isField ? null : ++nextItemId,
      enabled: true,
    });
    observeMasks();
  }

  function removeMask(element) {
    const mask = masks.get(element);
    if (!mask) return;
    setMaskEnabled(mask, false);
    masks.delete(element);
    if (!masks.size && !missingMasks.size) observer.disconnect();
  }

  function createEditor() {
    const host = document.createElement('div');
    host.setAttribute('data-hide-elements-editor', '');
    host.style.cssText = 'all: initial !important; position: fixed !important; inset: 0 !important; ' +
      'pointer-events: none !important; z-index: 2147483647 !important;';
    const shadow = host.attachShadow({ mode: 'closed' });
    const stylesheet = new CSSStyleSheet();
    stylesheet.replaceSync(`
      .outline {
        position: absolute;
        pointer-events: none;
        box-sizing: border-box;
        border: 2px dashed #19bca1;
        border-radius: 4px;
        filter: drop-shadow(0 0 1px #163a34);
      }
      .preview {
        border-color: #f8bb49;
      }
      .toolbar {
        pointer-events: auto;
        position: absolute;
        left: 50%;
        bottom: 16px;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 12px;
        box-sizing: border-box;
        width: max-content;
        max-width: calc(100% - 32px);
        padding: 8px 10px 8px 13px;
        border: 1px solid #d8e3e2;
        border-radius: 10px;
        color: #173435;
        background: white;
        box-shadow: 0 3px 18px #17343529;
        font: 13px/1.4 system-ui, sans-serif;
        cursor: default;
      }
      button {
        flex: none;
        padding: 6px 9px;
        border: 0;
        border-radius: 6px;
        color: white;
        background: #00675c;
        font: 600 13px/1.4 system-ui, sans-serif;
        cursor: pointer;
      }
      button:hover { background: #005449; }
      button:focus-visible { outline: 2px solid #00675c; outline-offset: 2px; }
    `);
    shadow.adoptedStyleSheets = [stylesheet];
    document.documentElement.append(host);
    return { host, shadow };
  }

  function positionOutline(outline, rect) {
    const { left, top, width, height } = rect;
    outline.hidden = !width || !height;
    const bounds = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
    if (outline.dataset.bounds !== bounds) {
      outline.style.cssText = bounds;
      outline.dataset.bounds = bounds;
    }
  }

  function drawOutlines() {
    const rectangles = [...masks.values()].filter(mask => mask.enabled)
      .map(mask => [mask, mask.element.getBoundingClientRect()]);
    const preview = picker?.candidates[picker.level]?.getBoundingClientRect();
    for (const [mask, rect] of rectangles) {
      if (!mask.outline) {
        mask.outline = document.createElement('div');
        mask.outline.className = 'outline';
        editor.shadow.append(mask.outline);
      }
      positionOutline(mask.outline, rect);
    }
    if (picker) {
      if (preview) positionOutline(picker.preview, preview);
      else picker.preview.hidden = true;
    }
    frameRequest = requestAnimationFrame(drawOutlines);
  }

  function startEditing() {
    if (editor || !extensionEnabled) return;
    editor = createEditor();
    drawOutlines();
  }

  function finishEditing() {
    if (!editor) return;
    if (picker) {
      picker.listeners.abort();
      document.documentElement.removeAttribute('data-hide-elements-picking');
      picker = undefined;
    }
    cancelAnimationFrame(frameRequest);
    editor.host.remove();
    editor = undefined;
    for (const mask of masks.values()) delete mask.outline;
  }

  function clearMasks() {
    missingMasks.clear();
    for (const [element, mask] of masks) {
      if (mask.itemId) setMaskEnabled(mask, false);
      else removeMask(element);
    }
    if (!masks.size) observer.disconnect();
    finishEditing();
  }

  function resetMasks() {
    missingMasks.clear();
    for (const element of masks.keys()) removeMask(element);
    observer.disconnect();
    listedFields.clear();
    finishEditing();
  }

  function listSelectedItems() {
    return [...masks.values()]
      .filter(mask => mask.itemId && mask.element.isConnected)
      .sort((left, right) => left.itemId - right.itemId)
      .map(({ itemId, element, enabled }) => ({
        id: itemId,
        name: elementName(element),
        masked: enabled,
      }));
  }

  function state() {
    const total = [...masks.values()].filter(mask => mask.enabled && mask.element.isConnected).length;
    return {
      total,
      editing: Boolean(editor),
      remembered,
      canRemember: Boolean(currentUrl),
      missing: [...missingMasks].filter(mask => mask.enabled).map((mask, index) =>
        mask.label || chrome.i18n.getMessage(mask.itemId ? 'unnamedItem' : 'unnamedField', String(mask.itemId ?? index + 1))),
      error: persistenceError,
    };
  }

  function pageState() {
    return {
      ...state(),
      fields: listFields(),
      selectedItems: listSelectedItems(),
      blurStrength,
      maxBlurStrength,
    };
  }

  function updateEditing() {
    if ([...masks.values()].some(mask => mask.enabled)) startEditing();
    else finishEditing();
    return state();
  }

  function setField({ id, enabled }) {
    const field = listedFields.get(id);
    if (!field?.isConnected) {
      return { ...pageState(), error: chrome.i18n.getMessage('fieldChanged') };
    }
    if (enabled === true) addMask(field);
    else removeMask(field);
    return updateEditing();
  }

  function setItem({ id, enabled }) {
    const mask = [...masks.values()].find(mask => mask.itemId === id);
    if (!mask?.element.isConnected) {
      return { ...pageState(), error: chrome.i18n.getMessage('itemChanged') };
    }
    setMaskEnabled(mask, enabled === true);
    return updateEditing();
  }

  function setBlurStrength({ level }) {
    if (Number.isInteger(level) && level >= 1 && level <= maxBlurStrength) {
      blurStrength = level;
      applyStrength();
    }
    return state();
  }

  function applyStrength() {
    const style = document.documentElement?.style;
    if (!style) return;
    if (blurStrength === defaultBlurStrength) style.removeProperty('--candy-off-blur-radius');
    else style.setProperty('--candy-off-blur-radius', `${blurStrength}px`, 'important');
  }

  async function savedPagesCommand(action, data) {
    const reply = await chrome.runtime.sendMessage({ source: 'candy-off-saved-pages', action, ...data });
    if (!reply?.ok) throw new Error('Saved pages command failed');
    return reply;
  }

  function ensureStyles() {
    stylesReady ??= savedPagesCommand('styles').catch(error => {
      stylesReady = undefined;
      throw error;
    });
    return stylesReady;
  }

  function useProfile(profile) {
    resetMasks();
    remembered = Boolean(profile);
    persistenceError = '';
    blurStrength = profile?.blurStrength ?? defaultBlurStrength;
    applyStrength();
    if (!profile) return;
    for (const record of profile.masks) {
      const mask = { ...record };
      nextItemId = Math.max(nextItemId, mask.itemId ?? 0);
      missingMasks.add(mask);
    }
    reconcileMasks();
    if (masks.size || missingMasks.size) observeMasks();
    void ensureStyles().catch(() => {
      persistenceError = chrome.i18n.getMessage('restoreError');
    });
  }

  function setExtensionEnabled(enabled) {
    extensionEnabled = enabled;
    document.documentElement?.toggleAttribute('data-candy-off-active', enabled);
    if (!enabled) finishEditing();
  }

  const enabledReady = chrome.storage.local.get({ extensionEnabled: true }).then(settings => {
    if (!enabledChanged) setExtensionEnabled(settings.extensionEnabled !== false);
  }).catch(() => {
    if (!enabledChanged) setExtensionEnabled(true);
  });

  function refreshLocation() {
    const url = pageUrl(location.href);
    if (url === currentUrl) return routeReady;
    currentUrl = url;
    const version = ++routeVersion;
    useProfile(null);
    routeReady = url ? enabledReady.then(read).then(pages => {
      if (version === routeVersion && pages[url]) useProfile(pages[url]);
    }).catch(() => {
      if (version === routeVersion) persistenceError = chrome.i18n.getMessage('savedPagesLoadError');
    }) : Promise.resolve();
    return routeReady;
  }

  function snapshot() {
    return {
      writer,
      blurStrength,
      masks: [...masks.values(), ...missingMasks].map(mask => ({
        selector: mask.selector,
        structural: mask.structural,
        tag: mask.tag,
        inputType: mask.inputType,
        label: mask.label,
        itemId: mask.itemId,
        enabled: mask.enabled,
      })),
    };
  }

  async function storeProfile(action) {
    if (!currentUrl) return;
    const url = currentUrl;
    const reply = await savedPagesCommand(action, { url, config: snapshot() });
    if (url === currentUrl) {
      remembered = reply.remembered;
      persistenceError = '';
    }
  }

  function reportSaveError() {
    persistenceError = chrome.i18n.getMessage('savedPageWriteError');
  }

  function getPointedElement(event) {
    const element = event.target;
    if (!(element instanceof Element) || element === editor.host ||
        element === document.body || element === document.documentElement) return null;
    return element;
  }

  function updateCandidates(event) {
    const element = getPointedElement(event);
    if (element === picker.pointedElement) return;
    picker.pointedElement = element;
    picker.candidates = [];
    picker.level = 0;
    for (let ancestor = element; ancestor && ancestor !== document.body &&
        ancestor !== document.documentElement; ancestor = ancestor.parentElement) {
      if (isVisible(ancestor)) picker.candidates.push(ancestor);
    }
  }

  function suppressPageAction(event) {
    if (event.target === editor.host) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function pickElement(event) {
    if (event.target === editor.host) return;
    suppressPageAction(event);
    updateCandidates(event);
    const element = picker.candidates[picker.level];
    if (!element?.isConnected) return;
    if (masks.has(element)) removeMask(element);
    else addMask(element);
    if (remembered) void storeProfile('save').catch(reportSaveError);
  }

  function startPicking() {
    if (picker) return;
    startEditing();
    document.documentElement.setAttribute('data-hide-elements-picking', '');
    const preview = document.createElement('div');
    preview.className = 'outline preview';
    preview.hidden = true;
    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';
    toolbar.lang = chrome.i18n.getMessage('documentLanguage');
    const hint = document.createElement('span');
    hint.textContent = chrome.i18n.getMessage('pickerHint');
    const done = document.createElement('button');
    done.type = 'button';
    done.textContent = chrome.i18n.getMessage('pickerDone');
    done.addEventListener('click', finishEditing);
    toolbar.append(hint, done);
    editor.shadow.append(preview, toolbar);

    const listeners = new AbortController();
    picker = { listeners, preview, candidates: [], level: 0 };
    const options = { capture: true, signal: listeners.signal };
    window.addEventListener('pointermove', updateCandidates, options);
    window.addEventListener('click', pickElement, options);
    for (const type of ['pointerdown', 'pointerup', 'contextmenu', 'auxclick', 'dragstart']) {
      window.addEventListener(type, suppressPageAction, options);
    }
  }

  function onEditorKey(event) {
    if (!editor) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      finishEditing();
    } else if (picker?.candidates.length && event.altKey &&
        (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const step = event.key === 'ArrowUp' ? 1 : -1;
      picker.level = Math.max(0, Math.min(picker.level + step, picker.candidates.length - 1));
    }
  }

  async function handleCommand(message) {
    await enabledReady;
    await refreshLocation();
    if (!extensionEnabled && ['remember', 'set-field', 'set-item', 'set-strength', 'pick'].includes(message.action)) {
      return pageState();
    }
    if (message.action !== 'list') persistenceError = '';
    let result;
    switch (message.action) {
      case 'list':
        await ensureStyles();
        reconcileMasks();
        return pageState();
      case 'remember':
        if (message.url !== currentUrl) return { ...pageState(), error: chrome.i18n.getMessage('connectionChanged') };
        await storeProfile('remember');
        return pageState();
      case 'set-field':
        result = setField(message);
        break;
      case 'set-item':
        result = setItem(message);
        break;
      case 'set-strength':
        result = setBlurStrength(message);
        break;
      case 'pick':
        startPicking();
        return state();
      case 'finish':
        finishEditing();
        return state();
      case 'clear':
        if (remembered) await savedPagesCommand('forget', { url: currentUrl });
        remembered = false;
        clearMasks();
        return pageState();
      default:
        return state();
    }
    if (remembered && !result.error) await storeProfile('save');
    return result;
  }

  globalThis.hideElementsPage = true;
  void refreshLocation();
  window.addEventListener('keydown', onEditorKey, true);
  window.navigation?.addEventListener('currententrychange', refreshLocation);
  window.addEventListener('popstate', refreshLocation);
  window.addEventListener('hashchange', refreshLocation);
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      currentUrl = undefined;
      void refreshLocation();
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.extensionEnabled) {
      enabledChanged = true;
      setExtensionEnabled(changes.extensionEnabled.newValue !== false);
    }
    if (!changes[storageKey] || !currentUrl) return;
    const previous = changes[storageKey].oldValue?.[currentUrl];
    const profile = changes[storageKey].newValue?.[currentUrl];
    if (JSON.stringify(previous) === JSON.stringify(profile) || profile?.writer === writer) return;
    routeVersion++;
    if (profile) {
      useProfile(profile);
    } else {
      remembered = false;
      clearMasks();
    }
  });
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || message?.source !== 'hide-elements') return;
    handleCommand(message).then(respond).catch(() => {
      reportSaveError();
      respond(pageState());
    });
    return true;
  });
})();
