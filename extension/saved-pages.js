(() => {
  const storageKey = 'savedPages';

  function pageUrl(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (!url || !['http:', 'https:'].includes(url.protocol)) return null;
    const route = /^#!?\//.test(url.hash) ? url.hash : '';
    return url.origin + url.pathname + url.search + route;
  }

  function hostPattern(value) {
    const url = new URL(value);
    return `${url.protocol}//${url.hostname}/*`;
  }

  async function read() {
    return (await chrome.storage.local.get(storageKey))[storageKey] ?? {};
  }

  globalThis.candyOffSavedPages = { storageKey, pageUrl, hostPattern, read };
})();
