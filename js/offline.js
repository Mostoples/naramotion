(function () {
  'use strict';
  const button = document.getElementById('offline-prepare');
  const status = document.getElementById('offline-status');
  const progress = document.getElementById('offline-progress');
  let worker;
  let ready = false;
  let older = false;
  let preparing = false;
  let errorMessage = '';
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const downloadNote = 'Download the presentation, videos, 3D assets and AI models (about ' + (isLocal ? '270–290' : '230–250') + ' MB) before going offline.';

  function updateConnection() {
    button.disabled = !worker || !navigator.onLine || ready || preparing;
    button.setAttribute('aria-busy', String(preparing));
    if (preparing) { button.textContent = 'Preparing…'; return; }
    progress.hidden = true;
    if (ready) {
      button.textContent = 'Saved for offline';
      status.textContent = navigator.onLine ? 'Presentation assets are saved on this device.' : 'Offline · presentation assets ready. Recordings stay on this device.';
      return;
    }
    button.textContent = errorMessage ? 'Retry offline download' : older ? 'Update offline copy' : 'Save for offline';
    if (!navigator.onLine) {
      status.textContent = older ? 'Offline · the previously saved presentation is available.' : 'Connect to the internet once to prepare the offline presentation.';
    } else if (errorMessage) {
      status.textContent = errorMessage;
    } else if (older) {
      status.textContent = 'An earlier offline copy is available. Download the latest version.';
    } else status.textContent = downloadNote;
  }

  if (!('serviceWorker' in navigator) || !('caches' in window)) {
    status.textContent = 'Offline downloads require a supported browser on HTTPS or localhost.';
    return;
  }

  navigator.serviceWorker.addEventListener('message', ({ data, source }) => {
    if (source !== worker) return;
    if (data.type === 'offline-status') {
      ready = data.ready; older = data.older; preparing = data.preparing;
      if (preparing) status.textContent = 'Downloading presentation files…';
      updateConnection();
    } else if (data.type === 'offline-progress') {
      preparing = true; updateConnection();
      progress.hidden = false; progress.max = data.total; progress.value = data.done;
      status.textContent = `Saved ${data.done} of ${data.total} files${data.failed ? ` · ${data.failed} need retry` : ''}. Keep this page open.`;
    } else if (data.type === 'offline-ready') {
      ready = true; older = false; preparing = false; errorMessage = '';
      updateConnection();
    } else if (data.type === 'offline-error') {
      preparing = false; errorMessage = data.message;
      updateConnection();
    }
  });

  function connectWorker() {
    navigator.serviceWorker.ready.then((registration) => {
      const active = navigator.serviceWorker.controller || registration.active;
      if (worker !== active) { worker = active; errorMessage = ''; }
      worker?.postMessage({ type: 'offline-status' });
    });
  }
  navigator.serviceWorker.addEventListener('controllerchange', connectWorker);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(connectWorker).catch(() => {
    status.textContent = 'Offline preparation could not start. Refresh the page and try again.';
  });
  button.addEventListener('click', () => {
    if (!worker || preparing) return;
    preparing = true; errorMessage = ''; updateConnection();
    status.textContent = 'Downloading presentation files…';
    worker.postMessage({ type: 'offline-prepare' });
  });
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
})();
