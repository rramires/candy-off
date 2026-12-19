importScripts('saved-pages.js');

const { storageKey, pageUrl, hostPattern, read } = candyOffSavedPages;
const scriptId = 'saved-blur-pages';
let mutations = Promise.resolve();

function serialize(task) {
  const result = mutations.then(task);
  mutations = result.catch(() => {});
  return result;
}

async function updateRegistration(pages) {
  const hosts = [...new Set(Object.keys(pages).map(hostPattern))];
  const matches = [];
  for (const host of hosts) {
    if (await chrome.permissions.contains({ origins: [host] })) matches.push(host);
  }
  const [registered] = await chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] });
  if (!matches.length) {
    if (registered) await chrome.scripting.unregisterContentScripts({ ids: [scriptId] });
  } else if (registered) {
    if (matches.length !== registered.matches.length || matches.some(host => !registered.matches.includes(host))) {
      await chrome.scripting.updateContentScripts([{ id: scriptId, matches }]);
    }
  } else {
    await chrome.scripting.registerContentScripts([{
      id: scriptId,
      matches,
      js: ['saved-pages.js', 'page.js'],
      css: ['page.css'],
      runAt: 'document_start',
      persistAcrossSessions: true,
    }]);
  }
}

async function save(url, config, remember) {
  const pages = await read();
  if (!remember && !Object.hasOwn(pages, url)) return { remembered: false };
  const previousPages = { ...pages };
  pages[url] = config;
  if (remember) {
    if (!await chrome.permissions.contains({ origins: [hostPattern(url)] })) throw new Error('Site permission required');
    await updateRegistration(pages);
  }
  try {
    await chrome.storage.local.set({ [storageKey]: pages });
  } catch (error) {
    if (remember) await updateRegistration(previousPages).catch(() => {});
    throw error;
  }
  return { remembered: true };
}

async function forget(url) {
  const pages = await read();
  if (url && !Object.hasOwn(pages, url)) return;
  if (url) delete pages[url];
  await chrome.storage.local.set({ [storageKey]: url ? pages : {} });
  await updateRegistration(url ? pages : {});
}

chrome.runtime.onInstalled.addListener(() => {
  void serialize(async () => updateRegistration(await read())).catch(console.error);
});
chrome.permissions.onAdded.addListener(() => {
  void serialize(async () => updateRegistration(await read())).catch(console.error);
});
chrome.permissions.onRemoved.addListener(() => {
  void serialize(async () => updateRegistration(await read())).catch(console.error);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.source !== 'candy-off-saved-pages') return;

  const currentUrl = pageUrl(sender.url);
  const fromExtensionPage = sender.url?.startsWith(chrome.runtime.getURL(''));
  let operation;
  if (message.action === 'styles' && sender.tab && sender.frameId === 0) {
    operation = chrome.scripting.insertCSS({
      target: { tabId: sender.tab.id, documentIds: [sender.documentId] },
      files: ['page.css'],
      origin: 'USER',
    });
  } else if (message.action === 'request-remember' && fromExtensionPage &&
      message.url && pageUrl(message.url) === message.url && Number.isInteger(message.tabId)) {
    // The permission prompt closes the toolbar popup. Complete the save here after the user grants access.
    operation = chrome.permissions.request({ origins: [hostPattern(message.url)] }).then(async granted => {
      if (!granted) return { granted };
      const state = await chrome.tabs.sendMessage(message.tabId, {
        source: 'hide-elements',
        action: 'remember',
        url: message.url,
      }, { frameId: 0 });
      return { granted, state };
    });
  } else if ((message.action === 'remember' || message.action === 'save') &&
      currentUrl && currentUrl === message.url && sender.frameId === 0) {
    operation = serialize(() => save(currentUrl, message.config, message.action === 'remember'));
  } else if (message.action === 'forget' && currentUrl && currentUrl === message.url && sender.frameId === 0) {
    operation = serialize(() => forget(currentUrl));
  } else if (message.action === 'forget' && fromExtensionPage && message.url && pageUrl(message.url) === message.url) {
    operation = serialize(() => forget(message.url));
  } else if (message.action === 'forget-all' && fromExtensionPage) {
    operation = serialize(() => forget());
  }
  if (!operation) return;
  operation.then(result => respond({ ok: true, ...result })).catch(error => {
    console.error(error);
    respond({ ok: false });
  });
  return true;
});
