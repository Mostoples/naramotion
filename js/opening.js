// The opening and its background video are independent of the app's online services.
(function () {
  'use strict';
  const opening = document.getElementById('cinematic-opening');
  const video = document.getElementById('intro-vid');
  const playButton = document.getElementById('intro-pause');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tall = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
  const videoBase = tall ? 'assets/hero/hero_9x16' : 'assets/hero/hero_16x9';

  video.poster = videoBase + '.jpg';
  function prepareVideo() {
    if (!video.getAttribute('src')) video.src = videoBase + '.mp4';
  }
  function playVideo() {
    prepareVideo();
    video.play().catch(() => { playButton.textContent = 'Play video'; });
  }
  video.addEventListener('play', () => { playButton.textContent = 'Pause video'; });
  video.addEventListener('pause', () => { playButton.textContent = 'Play video'; });
  video.addEventListener('error', () => { playButton.textContent = 'Play video'; });
  playButton.textContent = 'Play video';
  playButton.addEventListener('click', () => {
    if (video.paused) playVideo();
    else video.pause();
  });

  // Start only on a fresh visit to the homepage. The preview URL allows a replay.
  function shouldPlayOpening() {
    const url = new URL(window.location.href);
    const replay = url.searchParams.get('intro') === '1';
    if (replay) {
      url.searchParams.delete('intro');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    if (!opening?.showModal || reducedMotion.matches || url.hash.length > 1) return false;

    try {
      const sessionKey = 'naramotion.opening.v1';
      if (!replay && sessionStorage.getItem(sessionKey)) return false;
      sessionStorage.setItem(sessionKey, 'seen');
      return true;
    } catch {
      return replay;
    }
  }

  if (shouldPlayOpening()) {
    const header = document.querySelector('.topbar');
    const body = document.body;
    const navigationEvents = new AbortController();
    let navigationTimer;

    // Overlap the navbar with the full-height video so its entrance never
    // changes the size or vertical position of the hero.
    function syncHeaderHeight() {
      body.style.setProperty('--cinematic-nav-height', header.offsetHeight + 'px');
    }
    syncHeaderHeight();
    body.classList.add('cinematic-home', 'cinematic-nav-pending');
    header.inert = true;
    if ('ResizeObserver' in window) new ResizeObserver(syncHeaderHeight).observe(header);
    else window.addEventListener('resize', syncHeaderHeight);

    function revealNavigation() {
      clearTimeout(navigationTimer);
      navigationEvents.abort();
      header.inert = false;
      body.classList.remove('cinematic-nav-pending');
    }

    function beginHero() {
      window.NaraAudio?.site();
      if (!reducedMotion.matches) playVideo();
      if (navigationEvents.signal.aborted) return;
      if (reducedMotion.matches || location.hash.length > 1 || window.scrollY > 4 || document.hidden) {
        revealNavigation();
        return;
      }
      const signal = navigationEvents.signal;
      window.addEventListener('scroll', () => {
        if (window.scrollY > 4) revealNavigation();
      }, { passive: true, signal });
      window.addEventListener('hashchange', revealNavigation, { signal });
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Tab') revealNavigation();
      }, { capture: true, signal });
      window.addEventListener('pagehide', revealNavigation, { once: true, signal });
      reducedMotion.addEventListener('change', (event) => {
        if (event.matches) revealNavigation();
      }, { signal });
      navigationTimer = window.setTimeout(() => {
        body.classList.add('cinematic-nav-fade');
        revealNavigation();
      }, 1500);
    }

    let fallback;
    function finish(event) {
      clearTimeout(fallback);
      reducedMotion.removeEventListener('change', onMotionPreference);
      window.removeEventListener('hashchange', finish);
      window.removeEventListener('pagehide', finish);
      if (event?.type === 'pagehide') revealNavigation();
      if (event?.isTrusted && ['click', 'keydown', 'cancel'].includes(event.type)) window.NaraAudio?.site();
      if (opening.open) opening.close();
    }
    function onMotionPreference(event) {
      if (event.matches) finish();
    }

    opening.addEventListener('click', finish);
    opening.addEventListener('keydown', (event) => {
      if (event.target === opening && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        finish(event);
      }
    });
    opening.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(event);
    });
    opening.addEventListener('animationend', (event) => {
      if (event.target === opening && event.animationName === 'cinematic-exit') finish();
    });
    window.addEventListener('hashchange', finish);
    window.addEventListener('pagehide', finish);
    reducedMotion.addEventListener('change', onMotionPreference);

    opening.addEventListener('close', beginHero, { once: true });
    opening.showModal();
    opening.focus({ preventScroll: true });
    window.NaraAudio?.opening();
    // Safety fallback shortly after the 7.6-second CSS animation.
    fallback = window.setTimeout(finish, 8000);
    prepareVideo();
  } else {
    window.NaraAudio?.site();
    if (!reducedMotion.matches) playVideo();
  }
})();
