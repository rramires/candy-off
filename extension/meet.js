(() => {
  function applyMirror(enabled) {
    document.documentElement.toggleAttribute('data-hide-elements-meet-mirror', enabled === true);
  }

  let preferenceChanged = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.mirrorMeet) return;
    preferenceChanged = true;
    applyMirror(changes.mirrorMeet.newValue);
  });

  chrome.storage.local.get('mirrorMeet').then(({ mirrorMeet }) => {
    if (!preferenceChanged) applyMirror(mirrorMeet);
  }).catch(() => {});
})();
