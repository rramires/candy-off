const mirror = document.querySelector('#mirror');
const mirrorHint = document.querySelector('#mirror-hint');
const errorMessage = document.querySelector('#error');

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

async function configureMirror(tab) {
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

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
try {
  await configureMirror(tab);
} catch {
  showError('Não foi possível carregar o ajuste de espelhamento.');
}
