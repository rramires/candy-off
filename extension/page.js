(() => {
  if (globalThis.hideElementsPage) return;

  const blurAttribute = 'data-hide-elements-blur';
  const maxBlurStrength = 14;
  const editableSelector = 'input, textarea, [contenteditable]';
  const textInputTypes = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number']);
  const masks = new Map();
  const fieldIds = new WeakMap();
  let listedFields = new Map();
  let nextFieldId = 0;
  let nextItemId = 0;
  let blurStrength = maxBlurStrength;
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

  function describeField(element, index) {
    const referencedLabels = (element.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map(id => document.getElementById(id)?.textContent || '')
      .join(' ');
    const labels = Array.from(element.labels || [], label => label.textContent).join(' ');
    const label = [element.getAttribute('aria-label'), referencedLabels, labels,
      element.getAttribute('placeholder'), element.getAttribute('name'), element.id]
      .map(text => text?.replace(/\s+/g, ' ').trim())
      .find(Boolean);
    return (label || chrome.i18n.getMessage('unnamedField', String(index + 1))).slice(0, 110);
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
          label: describeField(element, index),
          masked: masks.get(element)?.enabled === true,
        };
      });
  }

  function pageKey() {
    return location.pathname + location.search + location.hash;
  }

  function uniqueSelector(element) {
    if (element.id) {
      const selector = '#' + CSS.escape(element.id);
      if (document.querySelectorAll(selector).length === 1) return selector;
    }
    const name = element.getAttribute('name');
    if (name && isEditable(element)) {
      const selector = `${element.localName}[name="${CSS.escape(name)}"]`;
      if (document.querySelectorAll(selector).length === 1) return selector;
    }
    return null;
  }

  const observer = new MutationObserver(() => {
    for (const [element, mask] of masks) {
      if (element.isConnected) {
        element.toggleAttribute(blurAttribute, mask.enabled);
        continue;
      }
      if (!mask.selector || mask.page !== pageKey()) continue;
      const matches = document.querySelectorAll(mask.selector);
      const replacement = matches.length === 1 ? matches[0] : null;
      if (!replacement || replacement.localName !== element.localName ||
          replacement.getAttribute('type') !== element.getAttribute('type')) continue;
      element.removeAttribute(blurAttribute);
      masks.delete(element);
      if (masks.has(replacement)) {
        mask.outline?.remove();
        continue;
      }
      mask.element = replacement;
      if (mask.fieldId) {
        fieldIds.set(replacement, mask.fieldId);
        listedFields.set(mask.fieldId, replacement);
      }
      replacement.toggleAttribute(blurAttribute, mask.enabled);
      masks.set(replacement, mask);
    }
  });

  function setMaskEnabled(mask, enabled) {
    mask.enabled = enabled;
    mask.element.toggleAttribute(blurAttribute, enabled);
    if (!enabled) {
      mask.outline?.remove();
      delete mask.outline;
    }
  }

  function addMask(element) {
    const existing = masks.get(element);
    if (existing) {
      setMaskEnabled(existing, true);
      return;
    }
    const isField = element.matches('input, textarea, select') || isEditable(element);
    const mask = {
      element,
      selector: uniqueSelector(element),
      page: pageKey(),
      fieldId: fieldIds.get(element),
      itemId: isField ? null : ++nextItemId,
    };
    masks.set(element, mask);
    setMaskEnabled(mask, true);
    if (masks.size === 1) {
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: [blurAttribute],
      });
    }
  }

  function removeMask(element) {
    const mask = masks.get(element);
    if (!mask) return;
    setMaskEnabled(mask, false);
    masks.delete(element);
    if (!masks.size) observer.disconnect();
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
    if (editor) return;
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
    for (const [element, mask] of masks) {
      if (mask.itemId) setMaskEnabled(mask, false);
      else removeMask(element);
    }
    finishEditing();
  }

  function listSelectedItems() {
    return [...masks.values()]
      .filter(mask => mask.itemId && mask.element.isConnected)
      .sort((left, right) => left.itemId - right.itemId)
      .map(({ itemId, element, enabled }) => ({
        id: itemId,
        name: element.getAttribute('name')?.trim() || element.id.trim(),
        masked: enabled,
      }));
  }

  function state() {
    const total = [...masks.values()].filter(mask => mask.enabled).length;
    return { total, editing: Boolean(editor) };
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
      document.documentElement.style.setProperty('--candy-off-blur-radius', `${level}px`, 'important');
    }
    return state();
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

  globalThis.hideElementsPage = true;
  window.addEventListener('keydown', onEditorKey, true);
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || message?.source !== 'hide-elements') return;
    switch (message.action) {
      case 'list':
        respond(pageState());
        break;
      case 'set-field':
        respond(setField(message));
        break;
      case 'set-item':
        respond(setItem(message));
        break;
      case 'set-strength':
        respond(setBlurStrength(message));
        break;
      case 'pick':
        startPicking();
        respond(state());
        break;
      case 'finish':
        finishEditing();
        respond(state());
        break;
      case 'clear':
        clearMasks();
        respond(pageState());
        break;
    }
  });
})();
