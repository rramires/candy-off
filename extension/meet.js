(() => {
  const defaults = { extensionEnabled: true, mirrorMeet: false };
  const changesSeen = {};
  let settings;

  function applyMirror() {
    document.documentElement?.toggleAttribute(
      'data-hide-elements-meet-mirror',
      settings?.extensionEnabled !== false && settings?.mirrorMeet === true,
    );
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const key of Object.keys(defaults)) {
      if (changes[key]) changesSeen[key] = changes[key].newValue ?? defaults[key];
    }
    if (!settings) return;
    Object.assign(settings, changesSeen);
    applyMirror();
  });

  chrome.storage.local.get(defaults).then(initial => {
    settings = { ...initial, ...changesSeen };
    applyMirror();
  }).catch(() => {});
  document.addEventListener('DOMContentLoaded', applyMirror, { once: true });
})();
