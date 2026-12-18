(() => {
  if (globalThis.hideElementsPage) return;

  const blurAttribute = 'data-hide-elements-blur';
  const editableSelector = 'input, textarea, [contenteditable]';
  const textInputTypes = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number']);
  const masks = new Map();
  const fieldIds = new WeakMap();
  let listedFields = new Map();
  let nextFieldId = 0;
  let editor;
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
    return (label || `Campo ${index + 1}`).slice(0, 110);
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
          masked: masks.has(element),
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
        if (!element.hasAttribute(blurAttribute)) element.setAttribute(blurAttribute, '');
        continue;
      }
      if (!mask.selector || mask.page !== pageKey()) continue;
      const matches = document.querySelectorAll(mask.selector);
      const replacement = matches.length === 1 ? matches[0] : null;
      if (!replacement || replacement.localName !== element.localName ||
          replacement.getAttribute('type') !== element.getAttribute('type')) continue;
      element.removeAttribute(blurAttribute);
      masks.delete(element);
      mask.element = replacement;
      if (mask.fieldId) {
        fieldIds.set(replacement, mask.fieldId);
        listedFields.set(mask.fieldId, replacement);
      }
      replacement.setAttribute(blurAttribute, '');
      if (!masks.has(replacement)) masks.set(replacement, mask);
      else mask.outline?.remove();
    }
  });

  function setBlur(element, enabled) {
    if (enabled && !masks.has(element)) {
      element.setAttribute(blurAttribute, '');
      masks.set(element, {
        element,
        selector: uniqueSelector(element),
        page: pageKey(),
        fieldId: fieldIds.get(element),
      });
      if (masks.size === 1) {
        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: [blurAttribute],
        });
      }
    } else if (!enabled && masks.has(element)) {
      masks.get(element).outline?.remove();
      masks.delete(element);
      element.removeAttribute(blurAttribute);
      if (!masks.size) observer.disconnect();
    }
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
    const rectangles = [...masks.values()].map(mask => [mask, mask.element.getBoundingClientRect()]);
    for (const [mask, rect] of rectangles) {
      if (!mask.outline) {
        mask.outline = document.createElement('div');
        mask.outline.className = 'outline';
        editor.shadow.append(mask.outline);
      }
      positionOutline(mask.outline, rect);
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
    cancelAnimationFrame(frameRequest);
    editor.host.remove();
    editor = undefined;
    for (const mask of masks.values()) delete mask.outline;
  }

  function clearMasks() {
    for (const element of masks.keys()) setBlur(element, false);
    finishEditing();
  }

  function state() {
    return { total: masks.size, editing: Boolean(editor) };
  }

  function setField({ id, enabled }) {
    const field = listedFields.get(id);
    if (!field?.isConnected) {
      return { ...state(), fields: listFields(), error: 'A página mudou. Selecione o campo novamente.' };
    }
    setBlur(field, enabled === true);
    if (masks.size) startEditing();
    else finishEditing();
    return state();
  }

  function onEscape(event) {
    if (event.key !== 'Escape' || !editor) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    finishEditing();
  }

  globalThis.hideElementsPage = true;
  window.addEventListener('keydown', onEscape, true);
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || message?.source !== 'hide-elements') return;
    switch (message.action) {
      case 'list':
        respond({ ...state(), fields: listFields() });
        break;
      case 'set-field':
        respond(setField(message));
        break;
      case 'finish':
        finishEditing();
        respond(state());
        break;
      case 'clear':
        clearMasks();
        respond({ ...state(), fields: listFields() });
        break;
    }
  });
})();
