// Original NaraMotion signature and background composition.
(function () {
  'use strict';
  const signature = document.getElementById('nara-signature');
  const ambient = document.getElementById('nara-ambient');
  const control = document.getElementById('sound-control');
  const settings = document.getElementById('sound-settings');
  const panel = document.getElementById('sound-panel');
  const mute = document.getElementById('sound-mute');
  const slider = document.getElementById('sound-volume');
  const value = document.getElementById('sound-volume-value');
  const status = document.getElementById('sound-status');
  const state = document.getElementById('sound-state');
  let enabled = true, volume = 0.35, phase = 'site', blocked = false;
  const timers = new Map();
  try {
    enabled = localStorage.getItem('naramotion.sound.enabled') !== '0';
    const saved = localStorage.getItem('naramotion.sound.volume');
    if (saved !== null && Number.isFinite(Number(saved))) volume = Math.min(1, Math.max(0, Number(saved)));
  } catch { /* Browser storage may be disabled. */ }
  slider.value = String(Math.round(volume * 100));
  signature.volume = ambient.volume = 0;

  function persist() {
    try {
      localStorage.setItem('naramotion.sound.enabled', enabled ? '1' : '0');
      localStorage.setItem('naramotion.sound.volume', String(volume));
    } catch { /* The current session can still use sound. */ }
  }
  function updateControls() {
    const on = enabled && !blocked;
    state.textContent = on ? ' On' : ' Off';
    settings.setAttribute('aria-label', 'Sound settings (' + (on ? 'on' : 'off') + ')');
    mute.textContent = on ? 'Mute' : 'Enable sound';
    mute.setAttribute('aria-pressed', String(!enabled));
    value.textContent = Math.round(volume * 100) + '%';
    slider.setAttribute('aria-valuetext', value.textContent);
    status.textContent = blocked ? 'Select Enable sound to start audio.' :
      !enabled ? 'Sound muted.' : 'Original NaraMotion music';
  }
  function fade(track, target, duration = 500, stop = false) {
    clearInterval(timers.get(track));
    const start = track.volume, time = performance.now();
    if (track.paused) { track.volume = target; return; }
    const timer = setInterval(() => {
      const progress = Math.min(1, (performance.now() - time) / duration);
      track.volume = Math.min(1, Math.max(0, start + (target - start) * progress));
      if (progress === 1) {
        clearInterval(timer); timers.delete(track);
        if (stop) track.pause();
      }
    }, 30);
    timers.set(track, timer);
  }
  function targetVolume(track) {
    if (track === signature) return volume;
    const product = document.getElementById('product-video');
    const speaking = product && !product.paused && !product.muted && product.volume > 0;
    return volume * (phase === 'opening' ? 0.18 : speaking ? 0.10 : 0.62);
  }
  function playTrack(track) {
    if (track === signature && track.ended) return;
    if (!track.paused) {
      if (track === ambient) blocked = false;
      fade(track, targetVolume(track), 300); updateControls(); return;
    }
    track.volume = targetVolume(track) * 0.05;
    track.play().then(() => {
      if (!enabled || document.hidden || (track === signature && phase !== 'opening')) { track.pause(); return; }
      if (track === ambient) blocked = false;
      fade(track, targetVolume(track), 650); updateControls();
    }).catch(() => {
      if (track === ambient && enabled && !document.hidden) { blocked = true; updateControls(); }
    });
  }
  function refresh() {
    if (!enabled || document.hidden) {
      fade(ambient, 0, 250, true); fade(signature, 0, 250, true); updateControls(); return;
    }
    playTrack(ambient);
    if (phase === 'opening') playTrack(signature);
    else fade(signature, 0, 450, true);
  }
  function closePanel() { panel.hidden = true; settings.setAttribute('aria-expanded', 'false'); }
  settings.addEventListener('click', () => {
    if (panel.hidden) { panel.hidden = false; settings.setAttribute('aria-expanded', 'true'); }
    else closePanel();
  });
  document.addEventListener('click', (event) => {
    if (!control.contains(event.target)) closePanel();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) { closePanel(); settings.focus(); }
  });
  mute.addEventListener('click', () => {
    enabled = !enabled || blocked;
    blocked = false; persist(); refresh(); updateControls();
  });
  slider.addEventListener('input', () => {
    volume = Number(slider.value) / 100; persist();
    if (!blocked) refresh();
    updateControls();
  });
  // Browsers may require a gesture before audible playback. Continue on the
  // first ordinary interaction when the visitor has kept sound enabled.
  function tryAfterGesture(event) {
    if (event.isTrusted && enabled && (blocked || ambient.paused || (phase === 'opening' && signature.paused && !signature.ended))) refresh();
  }
  document.addEventListener('pointerdown', tryAfterGesture, { passive: true });
  document.addEventListener('click', tryAfterGesture);
  document.addEventListener('keydown', tryAfterGesture);
  for (const eventName of ['play', 'pause', 'ended', 'volumechange']) {
    document.addEventListener(eventName, (event) => {
      if (event.target.id === 'product-video' && enabled && !blocked) refresh();
    }, true);
  }
  document.addEventListener('visibilitychange', refresh);
  window.NaraAudio = {
    opening() { phase = 'opening'; signature.currentTime = 0; refresh(); },
    site() { phase = 'site'; refresh(); },
  };
  updateControls();
})();
