// NaraMotion — logika aplikasi: navigasi, Studio Rekam, Kelas Tari, Arsip, sinkronisasi Firebase.
(function () {
  'use strict';
  const M = window.NaraMotion;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const css = getComputedStyle(document.documentElement);
  const tok = (n) => css.getPropertyValue(n).trim();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (v, d) => v.toFixed(d);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PAL = {
    bone: tok('--gold'), boneHi: tok('--gold-bright'), glow: tok('--gold'), ghost: tok('--ghost'),
    ring: tok('--gold-deep'), text: tok('--muted'), node: tok('--gold-bright'), ink: tok('--ink'), sampur: tok('--sogan'), ok: tok('--ok'),
  };
  const danceById = Object.fromEntries(M.DANCES.map((d) => [d.id, d]));
  const DS_LABEL = { putri: 'female', putra: 'male' };   // gaya tari Bali putri/putra
  const FIELD_MOTIFS = { pendet: ['Arm gestures', 'Agem', 'Hand positions'], saman: ['Claps', 'Chest taps', 'Seated sways'], piring: ['Plate swings', 'Steps', 'Low stance'] };
  const poseJoints = (pose) => Object.fromEntries(Object.entries(pose).filter(([, value]) => value.isVector3)
    .map(([name, value]) => [name, value.toArray()]));
  let fieldDances;
  function loadFieldDances() {
    fieldDances ||= import('./dance-motion.mjs?v=20261221-r').then(({ DANCES, dancerPose, studentDancePose, loadClientAvatar, hasClientMotion }) => {
      return Object.entries(DANCES).map(([id, dance]) => {
        const key = 'sim-' + id, motifs = FIELD_MOTIFS[id];
        let pending;
        const entry = danceById[key] = {
          id: key, name: dance.name, region: dance.region, about: dance.description, motifs,
          motionModel: true, motionId: id, motionSource: hasClientMotion(id) ? 'video' : 'unloaded', pose: (t) => dancerPose(id, t),
          studentPose: (t, skill) => studentDancePose(id, t, skill),
          p: { tempo: motifs.length / dance.duration },
          clip: (t) => poseJoints(dancerPose(id, t)),
          prepare() {
            if (hasClientMotion(id)) { entry.motionSource = 'video'; return Promise.resolve(true); }
            if (!pending) {
              entry.motionSource = 'loading';
              pending = loadClientAvatar(id).then((loaded) => {
                entry.motionSource = loaded ? 'video' : 'illustrative';
                pending = null;
                return loaded;
              });
            }
            return pending;
          },
        };
        return entry;
      });
    });
    return fieldDances;
  }
  function addFieldChoices(select, dances) {
    const group = document.createElement('optgroup');
    group.label = 'Field-tested dances · motion references';
    dances.forEach((dance) => group.append(new Option(dance.name + ' · ' + dance.region, dance.id)));
    select.prepend(group);
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // ---------- Autentikasi: Firebase Auth (email/kata sandi + Google) ----------
  const Auth = (() => {
    const cfg = window.NARA_FIREBASE;
    const subs = [];
    let auth = null, user = null, ready = false;
    if (window.firebase && cfg) {
      try {
        firebase.initializeApp(cfg);
        auth = firebase.auth();
        auth.languageCode = 'en';
        auth.onAuthStateChanged((u) => { user = u; ready = true; subs.forEach((f) => f(u)); });
      } catch (e) { auth = null; }
    }
    if (!auth) ready = true;
    const MSG = {
      'auth/invalid-email': 'That email address is not valid.',
      'auth/missing-password': 'Please enter your password.',
      'auth/user-not-found': 'Wrong email or password.',
      'auth/wrong-password': 'Wrong email or password.',
      'auth/invalid-credential': 'Wrong email or password.',
      'auth/invalid-login-credentials': 'Wrong email or password.',
      'auth/email-already-in-use': 'This email is already registered. Please sign in.',
      'auth/weak-password': 'The password needs at least 6 characters.',
      'auth/operation-not-allowed': 'This sign-in method is not enabled in the Firebase Console.',
      'auth/configuration-not-found': 'Sign-in is not enabled in the Firebase Console.',
      'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
      'auth/cancelled-popup-request': 'The Google sign-in window was closed before finishing.',
      'auth/popup-blocked': 'The browser blocked the pop-up. Allow pop-ups for this site and try again.',
      'auth/unauthorized-domain': 'This domain is not authorised in the Firebase Authentication settings.',
      'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
      'auth/network-request-failed': 'Connection failed. Check the internet and try again.',
      'auth/user-disabled': 'This account is disabled. Contact the team admin.',
    };
    // Mode demo: ruang kerja bisa dicoba tanpa akun (misalnya oleh juri). Sesi rekaman hanya disimpan di peramban ini.
    const DKEY = 'naramotion.demo';
    let demo = false;
    try { demo = sessionStorage.getItem(DKEY) === '1'; } catch (e) { /* penyimpanan diblokir */ }
    return {
      get user() { return user; },
      get ready() { return ready; },
      get available() { return !!auth; },
      get demo() { return demo; },
      setDemo(on) { demo = !!on; try { on ? sessionStorage.setItem(DKEY, '1') : sessionStorage.removeItem(DKEY); } catch (e) { /* abaikan */ } },
      onChange(f) { subs.push(f); if (ready) f(user); },
      token() { return user ? user.getIdToken() : Promise.resolve(null); },
      name(u) { u = u || user; return u ? (u.displayName || (u.email || '').split('@')[0] || 'User') : ''; },
      message(err) { return MSG[err && err.code] || 'The request could not be completed (' + ((err && err.code) || 'unknown') + ').'; },
      signIn(email, pass) { return auth.signInWithEmailAndPassword(email, pass); },
      async signUp(name, email, pass) {
        const cred = await auth.createUserWithEmailAndPassword(email, pass);
        if (name) { await cred.user.updateProfile({ displayName: name }); user = auth.currentUser; subs.forEach((f) => f(user)); }
        return cred;
      },
      google() { return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); },
      reset(email) { return auth.sendPasswordResetEmail(email); },
      signOut() { return auth.signOut(); },
    };
  })();

  // ---------- Penyimpanan sesi: Firebase RTDB (REST, dengan token login) dan cadangan lokal ----------
  const Store = (() => {
    const DB = (window.NARA_FIREBASE || {}).databaseURL;
    const LKEY = 'naramotion.sessions.v1';
    let mode = 'checking';
    const local = {
      read() { try { return JSON.parse(localStorage.getItem(LKEY)) || []; } catch (e) { return []; } },
      write(list) {
        try { localStorage.setItem(LKEY, JSON.stringify(list)); return true; }
        catch (e) { return false; }
      },
    };
    async function req(path, opt) {
      const token = await Auth.token();
      const url = DB + path + (token ? (path.includes('?') ? '&' : '?') + 'auth=' + encodeURIComponent(token) : '');
      const r = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opt));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }
    return {
      get mode() { return mode; },
      reset() { mode = 'checking'; },
      async list() {
        if (DB && Auth.user && navigator.onLine && !Auth.demo) {   // basis data hanya bisa dibaca setelah login; mode demo memakai penyimpanan lokal
          try {
            const data = await req('/sessions.json?orderBy=%22createdAt%22&limitToLast=50');
            mode = 'cloud';
            const cloud = Object.entries(data || {}).map(([id, s]) => Object.assign({ id }, s));
            const ids = new Set(cloud.map((s) => s.id));
            const saved = local.read().filter((s) => !ids.has(s.id) && (s.uid === 'lokal' || s.uid === Auth.user.uid));
            return cloud.concat(saved.map(({ frames, ...meta }) => meta)).sort((a, b) => b.createdAt - a.createdAt);
          } catch (e) { mode = 'local'; }
        } else mode = 'local';
        return local.read().map(({ frames, ...meta }) => meta);
      },
      async save(meta, frames, localOnly = false) {
        localOnly = localOnly || !navigator.onLine || Auth.demo;
        if (!localOnly && mode === 'checking') await this.list();
        if (!localOnly && mode === 'cloud') {
          const { id, ...body } = meta;
          let metaSaved = false;
          try {
            // Metadata dulu: aturan database mengizinkan /frames hanya untuk pemilik sesi yang sudah ada.
            await req('/sessions/' + id + '.json', { method: 'PUT', body: JSON.stringify(body) });
            metaSaved = true;
            await req('/frames/' + id + '.json', { method: 'PUT', body: JSON.stringify(JSON.stringify(frames)) });
            return 'cloud';
          } catch (e) {
            // Jangan tinggalkan sesi tanpa data frame di cloud: hapus lagi metadatanya, lalu simpan lokal.
            if (metaSaved) { try { await req('/sessions/' + id + '.json', { method: 'DELETE' }); } catch (e2) { /* abaikan */ } }
            mode = 'local';
          }
        }
        const list = local.read();
        list.unshift(Object.assign({}, meta, { frames }));
        return local.write(list.slice(0, 20)) ? 'local' : 'download';
      },
      async frames(id) {
        const l = local.read().find((s) => s.id === id);
        if (l) return l.frames;
        const s = await req('/frames/' + id + '.json');
        return s ? JSON.parse(s) : [];
      },
      async remove(id) {
        const list = local.read(), next = list.filter((s) => s.id !== id);
        if (next.length !== list.length) {
          if (!local.write(next)) throw new Error('Local storage unavailable');
          return;
        }
        await req('/frames/' + id + '.json', { method: 'DELETE' });
        await req('/sessions/' + id + '.json', { method: 'DELETE' });
      },
    };
  })();

  // ---------- Navigasi ----------
  const APP_VIEWS = { studio: 'Recording Studio', kelas: 'Dance Class', arsip: 'Nusantara Archive', auth: 'Sign in' };
  let view = 'landing', wanted = 'studio';
  function route() {
    const h = location.hash.slice(1);
    let appView = h === 'masuk' ? 'auth' : APP_VIEWS[h] && h !== 'auth' ? h : null;
    // Ruang kerja wajib login (atau mode demo); landing tetap publik.
    if (appView && appView !== 'auth' && Auth.available && !Auth.user && !Auth.demo && navigator.onLine) { wanted = appView; appView = 'auth'; }
    if (appView && !navigator.onLine && !Auth.user) {
      Auth.setDemo(true);
      if (appView === 'auth') {
        appView = wanted;
        history.replaceState(null, '', '#' + appView);
        toast('Sign-in requires an internet connection. The local workspace is available.');
      }
    }
    if (appView === 'auth' && Auth.user) { appView = wanted; history.replaceState(null, '', '#' + appView); }
    if (view === 'studio' && appView !== 'studio') Studio.leave();
    if (view === 'kelas' && appView !== 'kelas') Kelas.leave();   // matikan kamera saat meninggalkan Kelas
    $('#landing').hidden = !!appView;
    $('#app').hidden = !appView;
    if (appView) {
      view = appView;
      $('#app-title').textContent = APP_VIEWS[appView];
      for (const k of Object.keys(APP_VIEWS)) $('#view-' + k).hidden = k !== appView;
      $('#app-tabs').hidden = appView === 'auth';
      $$('.tabs a').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.tab === appView)));
      $$('.bottom-nav a').forEach((a) => (a.dataset.tab === appView ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      window.scrollTo(0, 0);
      if (appView === 'auth') AuthUI.show();
      if (appView === 'studio') Studio.loadClips();   // data rekaman Studio baru diunduh saat Studio dibuka
      if (appView === 'kelas') Kelas.loadField();
      if (appView === 'arsip') Arsip.refresh();
    } else {
      view = 'landing';
      const target = h && document.getElementById(h);
      if (target) requestAnimationFrame(() => target.scrollIntoView());
    }
  }
  window.addEventListener('hashchange', () => { closeMenu(); route(); });

  // Menu seluler
  const menuBtn = $('#menu-btn'), siteNav = $('#site-nav');
  function closeMenu() { siteNav.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => {
    const open = !siteNav.classList.contains('is-open');
    siteNav.classList.toggle('is-open', open); menuBtn.setAttribute('aria-expanded', String(open));
  });
  siteNav.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('#site-nav, #menu-btn')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  // ---------- Form masuk / daftar ----------
  const AuthUI = (() => {
    const form = $('#auth-form'), nameWrap = $('#f-name-wrap'), nameEl = $('#f-name');
    const emailEl = $('#f-email'), passEl = $('#f-pass'), errEl = $('#auth-error');
    const submit = $('#auth-submit'), google = $('#auth-google'), resetBtn = $('#auth-reset'), note = $('#auth-note');
    let mode = 'login';
    function setMode(m) {
      mode = m;
      $$('#auth-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
      nameWrap.hidden = m !== 'signup';
      submit.textContent = m === 'signup' ? 'Create account' : 'Sign in';
      passEl.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
      resetBtn.hidden = m === 'signup';
      error('');
    }
    function error(msg) { errEl.textContent = msg; errEl.hidden = !msg; }
    function busy(on) { [submit, google, resetBtn].forEach((b) => (b.disabled = on)); }
    $('#auth-switch').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = emailEl.value.trim(), pass = passEl.value, name = nameEl.value.trim();
      if (mode === 'signup' && name.length < 2) return error('Enter your full name (at least 2 letters).');
      if (!email) return error('Please enter your email.');
      if (pass.length < 6) return error('The password needs at least 6 characters.');
      busy(true); error('');
      try {
        if (mode === 'signup') await Auth.signUp(name, email, pass);
        else await Auth.signIn(email, pass);
        passEl.value = '';
        toast(mode === 'signup' ? 'Account created. Welcome to NaraMotion.' : 'Signed in.');
      } catch (err) { error(Auth.message(err)); }
      busy(false);
    });
    google.addEventListener('click', async () => {
      busy(true); error('');
      try { await Auth.google(); toast('Signed in with Google.'); } catch (err) { error(Auth.message(err)); }
      busy(false);
    });
    resetBtn.addEventListener('click', async () => {
      const email = emailEl.value.trim();
      if (!email) return error('Enter your email first, then press "Forgot password?" again.');
      busy(true);
      try { await Auth.reset(email); error(''); toast('A password reset link was sent to ' + email + '.'); }
      catch (err) { error(Auth.message(err)); }
      busy(false);
    });
    $('#auth-demo').addEventListener('click', () => {
      Auth.setDemo(true);
      toast('Demo mode: recordings stay in this browser.');
      if (location.hash.slice(1) === wanted) route(); else location.hash = wanted;
    });
    return {
      show() {
        const label = { studio: 'the Recording Studio', kelas: 'the Dance Class', arsip: 'the Nusantara Archive' }[wanted];
        note.textContent = Auth.ready ? `Sign in to open ${label}, or try it first without an account.` : 'Checking sign-in status…';
      },
    };
  })();

  // Bar atas mengikuti status login.
  Auth.onChange((u) => {
    const chip = $('#user-chip');
    chip.hidden = !u; $('#btn-logout').hidden = !u; $('#btn-login').hidden = !!u;
    if (u) {
      Auth.setDemo(false);
      const nm = Auth.name(u);
      chip.innerHTML = `<span class="av" aria-hidden="true">${esc(nm.charAt(0).toUpperCase())}</span><span class="nm">${esc(nm)}</span>`;
      chip.title = u.email || nm;
    }
    Store.reset();
    Promise.resolve().then(route); // tunggu semua modul selesai didefinisikan
  });
  window.addEventListener('online', () => {
    Store.reset();
    if (view === 'arsip') Arsip.refresh();
  });
  window.addEventListener('offline', () => {
    Store.reset();
    if (view === 'arsip') Arsip.refresh();
    if (view === 'auth') route();
  });
  $('#btn-logout').addEventListener('click', async () => { await Auth.signOut(); toast('You are signed out.'); });

  function fillSelect(sel, value) {
    sel.innerHTML = M.DANCES.map((d) => `<option value="${d.id}">${esc(d.name)} · ${esc(d.region)}</option>`).join('');
    sel.value = value;
  }

  // ---------- Osiloskop sensor ----------
  function Scope(canvas, range, readEl) {
    const ctx = canvas.getContext('2d');
    const N = 240, buf = [[], [], []];
    const colors = [tok('--axis-x'), tok('--axis-y'), tok('--axis-z')];
    let w = 0, h = 0, dpr = 1;
    const fit = () => { const r = canvas.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; canvas.width = Math.max(1, w * dpr); canvas.height = Math.max(1, h * dpr); };
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(canvas);
    fit();
    return {
      push(v) {
        for (let i = 0; i < 3; i++) { buf[i].push(v[i]); if (buf[i].length > N) buf[i].shift(); }
        readEl.textContent = v.map((x) => (x >= 0 ? ' ' : '') + x.toFixed(1)).join('  ');
      },
      clear() { buf.forEach((b) => (b.length = 0)); readEl.textContent = '—'; },
      draw() {
        if (!w) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const extent = Math.max(range, ...buf.map((b) => Math.max(0, ...b.map(Math.abs))));
        const axisRange = Math.ceil(extent / range) * range;
        const padL = 42, y = (v) => h / 2 - (v / axisRange) * (h / 2 - 8);
        ctx.font = '400 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        for (const g of [-axisRange, -axisRange / 2, 0, axisRange / 2, axisRange]) {
          ctx.strokeStyle = g === 0 ? 'rgba(212,169,76,.35)' : 'rgba(212,169,76,.1)';
          ctx.beginPath(); ctx.moveTo(padL, y(g)); ctx.lineTo(w, y(g)); ctx.stroke();
          if (g !== axisRange / 2 && g !== -axisRange / 2) { ctx.fillStyle = PAL.text; ctx.fillText(String(g), padL - 6, y(g)); }
        }
        const dx = (w - padL) / (N - 1);
        for (let i = 0; i < 3; i++) {
          const b = buf[i]; if (b.length < 2) continue;
          ctx.strokeStyle = colors[i]; ctx.lineWidth = 1.4;
          ctx.beginPath();
          const off = N - b.length;
          for (let j = 0; j < b.length; j++) {
            const px = padL + (off + j) * dx, py = y(b[j]);
            j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.stroke();
          const last = b[b.length - 1];
          ctx.fillStyle = colors[i];
          ctx.beginPath(); ctx.arc(w - 2, y(last), 2.5, 0, Math.PI * 2); ctx.fill();
        }
      },
    };
  }

  function sessionData(meta, frames) {
    if (meta.source === 'live') return {
      format: 'naramotion-live-v1', order: 'w,x,y,z', session: meta,
      nodes: M.STUDIO_NODES.map((n) => n.id),
      units: { acc: 'm/s²', gyr: 'deg/s', mag: 'µT', t: 's' },
      frames,
    };
    const nodes = meta.nodes === M.STUDIO_NODES.length ? M.STUDIO_NODES : M.NODES;
    return { format: 'naramotion-quat-' + (nodes === M.STUDIO_NODES ? 'v2' : 'v1'),
      nodes: nodes.map((n) => n.id), order: 'w,x,y,z', session: meta, frames };
  }

  function downloadSession(meta, frames) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(sessionData(meta, frames))], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'naramotion-' + meta.id + '.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- Studio ----------
  const Studio = (() => {
    const stage = new M.Stage($('#studio-canvas'), { palette: PAL, yaw: 0.5, autoRotate: 0 });
    stage.zoom = 1;
    const sel = $('#studio-dance'), sourceButtons = $$('#studio-source button');
    const playBtn = $('#studio-play'), camBtn = $('#studio-cam'), connectBtn = $('#studio-connect');
    const recBtn = $('#studio-rec'), recLabel = $('#studio-rec-label'), recInfo = $('#studio-rec-info');
    const badge = $('#studio-badge'), liveStatus = $('#studio-live-status'), liveUrl = $('#studio-live-url');
    const headsetBtn = $('#studio-headset'), list = $('#node-list');
    const modelCanvas = $('#studio-model'), jointCanvas = $('#studio-canvas');
    const renderButtons = $$('#studio-render button');
    const renderLabel = $('#studio-render-label');
    const q = ['w', 'x', 'y', 'z'].map((k) => $('#q-' + k));
    const e = ['r', 'p', 'y'].map((k) => $('#e-' + k));
    const scopes = {
      acc: Scope($('#scope-acc'), 40, $('#r-acc')),
      gyr: Scope($('#scope-gyr'), 250, $('#r-gyr')),
      mag: Scope($('#scope-mag'), 60, $('#r-mag')),
    };
    const scopeStates = Object.fromEntries(Object.keys(scopes).map((key) => [key, $('#scope-' + key + '-state')]));
    const studioNodes = M.STUDIO_NODES;
    const bodyNodes = ['torso', 'abdomen', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR']
      .map((id) => studioNodes.find((node) => node.id === id));
    const nodeById = Object.fromEntries(studioNodes.map((n) => [n.id, n]));
    const st = {
      dance: 'gambyong', userSelected: false, node: 'fArmR', source: 'simulation',
      t: 0, speed: 1, playing: !reduced, record: null, download: null, saving: false,
      live: null, liveState: 'idle', nodes: {}, pose: null, lastPacket: 0, liveStarted: 0, connectionEpoch: 0,
    };
    const liveMessage = {
      idle: 'Start SlimeVR or the Nara Motion client, assign your trackers to body positions and calibrate.',
      connecting: 'Connecting to the tracking server…',
      waiting: 'Server connected. Waiting for a valid tracker data feed…',
      open: 'Receiving the local SolarXR data feed.',
      invalid: 'The server response could not be decoded. Check the address and protocol.',
      error: 'Connection failed. Check that SlimeVR is running and that the address is reachable.',
      closed: 'Connection closed. Reconnect when the server is ready.',
      stale: 'No recent tracker packets. Check the server or tracker Wi-Fi connection.',
    };
    let uiTimer = 1, sampleTimer = 0, plottedPacket = 0, motifShown = '';
    let avatar, avatarLoading = false, renderMode = 'both';
    const renderLabels = { character: 'Character · tracking points', skeleton: 'Skeleton · tracking points', both: 'Character + skeleton · tracking points' };
    function useJointPreview() {
      avatar = null; modelCanvas.hidden = true; jointCanvas.hidden = false;
      renderButtons.forEach((btn) => { btn.disabled = true; });
      renderLabel.textContent = 'Joint preview';
    }
    function loadAvatar() {
      if (avatar || avatarLoading) return;
      avatarLoading = true;
      import('./studio-view.mjs?v=20261221-r').then(({ createStudioView }) =>
        createStudioView(modelCanvas, { nodes: studioNodes, bones: M.BONES, cameraState: stage, onSelectNode: selectNode })
      ).then((instance) => {
        avatar = instance;
        modelCanvas.hidden = false; jointCanvas.hidden = true;
        renderButtons.forEach((btn) => { btn.disabled = false; });
        renderLabel.textContent = renderLabels[renderMode];
        modelCanvas.dataset.ready = 'true';
      }).catch((error) => {
        console.warn('Studio 3D view unavailable.', error);
        useJointPreview();
      });
    }
    $('#studio-render').addEventListener('click', (event) => {
      const button = event.target.closest('[data-render]');
      if (!button || !avatar || button.disabled) return;
      renderMode = button.dataset.render;
      renderButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn === button)));
      renderLabel.textContent = renderLabels[renderMode];
    });
    modelCanvas.addEventListener('webglcontextlost', useJointPreview);
    function clearScopes() {
      Object.values(scopes).forEach((scope) => scope.clear());
      sampleTimer = 0; plottedPacket = 0;
    }
    function clearOrientation() { [...q, ...e].forEach((el) => { el.textContent = '—'; }); }
    function setDance(id, user = true) {
      if (!danceById[id] || st.record) return;
      st.dance = id; st.userSelected ||= user; sel.value = id; st.t = 0;
      stage.trails = {}; clearScopes();
      danceById[id].prepare?.().then(() => { if (st.dance === id) updateControls(); });
      updateControls();
    }
    fillSelect(sel, st.dance);
    sel.addEventListener('change', () => setDance(sel.value));
    // Data rekaman (±6 MB sebelum kompresi) baru diunduh saat Studio pertama kali dibuka, bukan saat halaman depan dimuat.
    let clipsLoaded = false;
    function loadClips() {
      loadAvatar();
      if (clipsLoaded) return;
      clipsLoaded = true;
      // Share the three illustrative dance poses used by the public preview.
      loadFieldDances().then((dances) => {
        addFieldChoices(sel, dances);
        sel.value = st.dance;
        if (!st.userSelected && st.source === 'simulation' && !st.record) setDance('sim-pendet', false);
      }).catch(() => {});
      // Rekaman mocap AIST++ (CC BY 4.0) diputar sebagai sumber gerak nyata: kerangka & sensor sintetis 10 node.
      fetch('assets/ml/studio_clips.json').then((r) => (r.ok ? r.json() : null)).then((data) => {
        if (!data || !data.clips) return;
        const og = document.createElement('optgroup'); og.label = 'Mocap recordings · AIST++ (CC BY 4.0)';
        for (const c of data.clips) {
          const id = 'aist-' + c.name.slice(0, 3);
          danceById[id] = { id, name: c.genre + ' (AIST++)', region: 'AIST++ mocap recording', motifs: ['Genre ' + c.genre, '60 fps recording', 'Professional dancer'],
            p: { tempo: 0.25 }, clip: M.clipSource(c) };
          og.insertAdjacentHTML('beforeend', `<option value="${id}">${esc(c.genre)} — mocap recording</option>`);
        }
        sel.appendChild(og);
      }).catch(() => {});

      // Gerak dasar Bali dalam 3D (SAM 3D Body dari video dataset Mendeley, CC BY 4.0), lengkap dengan jari
      fetch('assets/ml/sam3d_clips.json').then((r) => (r.ok ? r.json() : null)).then((data) => {
        if (!data || !data.clips) return;
        // satu optgroup per kelompok (putri/putra): 24 gerak dasar, masing-masing satu klip representatif
        const groups = {};
        for (const c of data.clips) {
          const id = 'sam3d-' + c.name, ds = c.ds || 'putri', dsl = DS_LABEL[ds] || ds;
          const og = groups[ds] || (groups[ds] = Object.assign(document.createElement('optgroup'), { label: `Balinese basic moves, ${dsl} · 3D from video (SAM 3D Body)` }));
          danceById[id] = { id, name: `${c.gerak} (${dsl}, 3D)`, region: `Bali · ${dsl} basic move · 3D pose from video`, motifs: [c.gerak, '3D pose from video', 'Includes fingers'],
            p: { tempo: 0.25 }, clip: M.positionSource(c) };
          og.insertAdjacentHTML('beforeend', `<option value="${id}">${esc(c.gerak)} — ${dsl}</option>`);
        }
        const first = sel.querySelector('optgroup');
        for (const og of Object.values(groups)) sel.insertBefore(og, first);
      }).catch(() => {});
    }

    list.innerHTML = bodyNodes.map((n) => `<button type="button" class="node-btn" data-node="${n.id}" aria-pressed="${n.id === st.node}"><i></i>${esc(n.label)}</button>`).join('');
    const nodeButtons = [...$$('.node-btn', list), headsetBtn];
    function selectNode(id) {
      st.node = id;
      nodeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.node === id)));
      $('#q-node').textContent = nodeById[id].label;
      stage.trails = {}; clearScopes(); clearOrientation(); uiTimer = 1;
      if (st.source === 'live') updateSensorReadout(st.nodes[id], true);
    }
    list.addEventListener('click', (event) => {
      const b = event.target.closest('[data-node]');
      if (b) selectNode(b.dataset.node);
    });
    headsetBtn.addEventListener('click', () => selectNode('head'));
    $('#studio-speed').addEventListener('click', (event) => {
      const b = event.target.closest('[data-speed]');
      if (!b) return;
      st.speed = parseFloat(b.dataset.speed);
      $$('#studio-speed button').forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
    });
    function setPlaying(on) { st.playing = on; playBtn.textContent = on ? 'Pause' : 'Play'; }
    setPlaying(st.playing);
    playBtn.addEventListener('click', () => setPlaying(!st.playing));
    camBtn.addEventListener('click', () => {
      stage.autoRotate = stage.autoRotate ? 0 : 0.12;
      camBtn.textContent = 'Camera orbit: ' + (stage.autoRotate ? 'on' : 'off');
    });
    function setZoom(value) {
      stage.zoom = Math.min(1.75, Math.max(0.75, value));
      $('#studio-zoom-level').textContent = `${Math.round(stage.zoom * 100)}%`;
      $('#studio-zoom-out').disabled = stage.zoom <= 0.75;
      $('#studio-zoom-in').disabled = stage.zoom >= 1.75;
    }
    $('#studio-zoom-out').addEventListener('click', () => setZoom(stage.zoom - 0.25));
    $('#studio-zoom-in').addEventListener('click', () => setZoom(stage.zoom + 0.25));
    function resetCamera() {
      stage.yaw = 0; stage.pitch = 0.22; stage.autoRotate = 0;
      camBtn.textContent = 'Camera orbit: off';
      setZoom(1);
    }
    $('#studio-front').addEventListener('click', resetCamera);
    [modelCanvas, jointCanvas].forEach((canvas) => canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Home') resetCamera();
      else if (event.key === '+' || event.key === '=') setZoom(stage.zoom + 0.25);
      else if (event.key === '-') setZoom(stage.zoom - 0.25);
      else return;
      event.preventDefault();
    }));

    function liveFresh(now = performance.now()) {
      return st.liveState === 'open' && now - st.lastPacket < 2000;
    }
    function liveCount() { return bodyNodes.filter((n) => st.nodes[n.id]).length; }
    function updateStageSource() {
      const live = st.source === 'live';
      const source = live ? 'SlimeVR · server-solved body pose'
        : st.dance.startsWith('aist-') ? 'AIST++ mocap · synthetic IMU channels'
        : st.dance.startsWith('sam3d-') ? 'SAM 3D Body pose · synthetic IMU channels'
        : danceById[st.dance]?.motionSource === 'loading' ? 'Loading 3D motion reference…'
        : danceById[st.dance]?.motionSource === 'video' ? `Field video pose · simulated IMU channels${st.dance === 'sim-saman' || st.dance === 'sim-piring' ? ' · estimated hand articulation' : ''}`
        : 'Illustrative dance · simulated IMU channels';
      $('#studio-stage-source').textContent = source;
    }
    function updateControls() {
      const live = st.source === 'live';
      const busy = ['connecting', 'waiting', 'open', 'stale', 'invalid'].includes(st.liveState);
      const status = liveMessage[st.liveState] || liveMessage.idle;
      connectBtn.textContent = busy ? 'Disconnect' : 'Connect';
      liveUrl.disabled = busy;
      const liveMessageText = st.liveState === 'open' && !liveCount() ? 'Server connected. Waiting for assigned, online body trackers.' : status;
      if (liveStatus.textContent !== liveMessageText) liveStatus.textContent = liveMessageText;
      sourceButtons.forEach((btn) => { btn.disabled = !!st.record || st.saving; btn.setAttribute('aria-pressed', String(btn.dataset.source === st.source)); });
      sel.disabled = !!st.record || st.saving;
      recBtn.disabled = st.saving || (!st.record && (live ? (!liveFresh() || !liveCount()) : danceById[st.dance]?.motionSource === 'loading'));
      playBtn.hidden = live;
      playBtn.disabled = !!st.record;
      $('#studio-speed-field').hidden = live;
      $$('#studio-speed button').forEach((btn) => { btn.disabled = !!st.record; });
      $('#studio-live-control').hidden = !live;
      $('#studio-motif-panel').hidden = live;
      updateStageSource();
      $('#studio-source-note').textContent = live
        ? 'Connect to a running local SlimeVR server. Physical IMUs are identified separately from the server-solved skeleton.'
        : 'Illustrative 9-axis signals generated from dance motion.';
    }

    function resetLivePose() {
      st.nodes = {}; st.pose = null; st.lastPacket = 0; st.liveStarted = 0;
      stage.trails = {}; clearScopes(); clearOrientation();
      $('#studio-stage-wait').hidden = st.source !== 'live';
    }
    function endConnection() {
      st.connectionEpoch++;
      st.live?.disconnect();
      st.liveState = 'idle';
      if (st.record && st.record.source === 'live') void stopRec();
      resetLivePose(); updateControls();
    }
    function switchSource(source) {
      if (st.source === source || st.record || st.saving) return;
      endConnection();
      st.source = source;
      stage.trails = {}; clearScopes(); clearOrientation(); uiTimer = 1;
      if (source === 'simulation' && !reduced) setPlaying(true);
      updateControls();
    }
    $('#studio-source').addEventListener('click', (event) => {
      const b = event.target.closest('[data-source]');
      if (b) switchSource(b.dataset.source);
    });
    connectBtn.addEventListener('click', async () => {
      if (['connecting', 'waiting', 'open', 'stale', 'invalid'].includes(st.liveState)) { endConnection(); return; }
      const epoch = ++st.connectionEpoch;
      st.liveState = 'connecting'; updateControls();
      try {
        const { LiveTracker } = await import('./studio-live.mjs');
        if (epoch !== st.connectionEpoch || st.source !== 'live') return;
        resetLivePose();
        st.live = new LiveTracker((state) => {
          if (epoch !== st.connectionEpoch) return;
          if (state === 'closed' || state === 'error' || state === 'invalid') {
            if (st.record) void stopRec();
            resetLivePose();
          }
          st.liveState = state; updateControls();
        }, (frame) => {
          if (epoch !== st.connectionEpoch) return;
          const now = performance.now();
          st.lastPacket = now; st.liveState = 'open';
          if (!st.liveStarted) st.liveStarted = now;
          st.nodes = frame.nodes; st.pose = frame.pose;
          if (st.record && liveCount()) captureLiveFrame(now);
          else if (st.record && !liveCount()) void stopRec();
        });
        st.live.connect(liveUrl.value.trim());
      } catch (error) {
        if (epoch !== st.connectionEpoch) return;
        st.liveState = 'error'; updateControls();
        toast(error.message || 'The tracking connection could not be opened.');
      }
    });

    function startRec() {
      const live = st.source === 'live';
      if (live && (!liveFresh() || !liveCount())) { toast('Connect at least one live body tracker before recording.'); return; }
      if (!live && danceById[st.dance]?.motionSource === 'loading') return;
      if (!live) setPlaying(true);
      const now = performance.now();
      st.record = {
        source: st.source, dance: st.dance, sessionId: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        createdAt: Date.now(), started: now, elapsed: 0, frames: [], lastSample: -1, seen: new Set(),
        uid: Auth.user ? Auth.user.uid : 'lokal', ownerName: Auth.name() || 'This device',
      };
      st.download = null; $('#studio-download').hidden = true;
      recBtn.classList.add('is-rec'); recLabel.textContent = 'Stop'; recInfo.textContent = 'REC 0.0 s · 0 frames'; recInfo.hidden = false;
      updateControls();
    }

    function captureLiveFrame(now) {
      const rec = st.record;
      if (!rec || rec.source !== 'live') return;
      const elapsed = (now - rec.started) / 1000;
      if (elapsed - rec.lastSample < 0.045) return;
      if (elapsed >= 60 || rec.frames.length >= 1200) { void stopRec(); return; }
      rec.lastSample = elapsed; rec.elapsed = elapsed;
      const nodes = {};
      for (const [id, sample] of Object.entries(st.nodes)) {
        nodes[id] = sample;
        if (id !== 'head') rec.seen.add(id);
      }
      const frame = { t: Math.round(elapsed * 1000) / 1000, nodes };
      if (st.pose) frame.pose = Object.fromEntries(Object.entries(st.pose).map(([key, point]) =>
        [key, point.map((value) => Math.round(value * 1000) / 1000)]));
      rec.frames.push(frame);
    }

    async function stopRec() {
      const rec = st.record;
      if (!rec) return;
      st.record = null;
      st.saving = true; recBtn.classList.remove('is-rec'); recLabel.textContent = 'Record'; recInfo.hidden = true;
      updateControls();
      try {
        if (rec.elapsed < 0.9 || rec.frames.length < 2) { toast('Record at least one second to save a session.'); return; }
        const d = danceById[rec.dance], live = rec.source === 'live';
        const meta = {
          id: rec.sessionId, dance: live ? 'live-' + rec.dance.replace(/^sim-/, '').slice(0, 26) : d.id,
          danceName: (live ? ('Live · ' + d.name) : d.name).slice(0, 64),
          createdAt: rec.createdAt, duration: Math.round(rec.elapsed * 10) / 10,
          frameCount: rec.frames.length, rate: live ? Math.round(rec.frames.length / rec.elapsed * 10) / 10 : 20,
          nodes: live ? rec.seen.size : studioNodes.length,
          uid: rec.uid, ownerName: rec.ownerName,
        };
        if (live) meta.source = 'live';
        st.download = { meta, frames: rec.frames }; $('#studio-download').hidden = false;
        const where = await Store.save(meta, rec.frames, live || rec.uid !== Auth.user?.uid);
        toast(where === 'cloud' ? 'Session saved to the shared Archive.' :
          where === 'local' ? 'Session saved to the local Archive.' :
            'Browser storage is full or unavailable. Download the recording now.');
      } finally {
        st.saving = false; updateControls();
      }
    }
    recBtn.addEventListener('click', () => st.record ? void stopRec() : startRec());
    $('#studio-download').addEventListener('click', () => {
      if (st.download) downloadSession(st.download.meta, st.download.frames);
    });

    const clock = $('#studio-clock'), motifList = $('#motif-list');
    function renderMotifs(dance, t) {
      const cyc = t * dance.p.tempo, idx = Math.floor(cyc) % dance.motifs.length;
      const frac = cyc - Math.floor(cyc);
      const rows = [dance.motifs[idx], dance.motifs[(idx + 1) % dance.motifs.length], dance.motifs[(idx + 2) % dance.motifs.length]];
      const key = rows.join('|');
      if (key === motifShown) return;
      motifShown = key;
      motifList.innerHTML = rows.map((motif, index) => `<li><span>${esc(motif)}</span><b>${index === 0 ? 'Now' : 'Next'}</b></li>`).join('');
    }

    function updateSensorReadout(s, isLive) {
      const head = st.node === 'head';
      if (s?.q) {
        s.q.forEach((v, i) => (q[i].textContent = v.toFixed(3)));
        M.euler(s.q).forEach((v, i) => (e[i].textContent = Math.round(v) + '°'));
      } else clearOrientation();
      $('#studio-orientation-note').textContent = isLive
        ? head ? 'Headset orientation, when available.' : s?.adjusted ? 'Tracker orientation after SlimeVR reference adjustment.' : s?.q ? 'Fused tracker rotation before reference adjustment.' : 'Waiting for this tracker’s orientation.'
        : head ? 'Illustrative head orientation from the headset reference.' : 'Simulated segment orientation · unit quaternion (w, x, y, z).';
      $('#studio-acc-label').textContent = isLive && s?.accKind === 'linear' ? 'Linear acceleration' : 'Accelerometer';
      for (const key of Object.keys(scopes)) {
        const available = !head && s?.[key];
        scopeStates[key].textContent = head ? 'Headset reference · no body IMU channels' : !available
          ? 'Channel unavailable' : isLive ? 'Received from tracker' : 'Simulated · x, y, z';
        if (!available) scopes[key].clear();
      }
    }

    function updateMotionAngle(J) {
      const selected = st.node, suffix = selected.endsWith('L') ? 'L' : 'R';
      const arm = /^(uArm|fArm)/.test(selected), leg = /^(thigh|shin)/.test(selected);
      const label = arm ? 'Elbow flexion' : leg ? 'Knee flexion' : selected === 'head' ? 'Head tilt' : 'Body tilt';
      $('#studio-angle-label').textContent = label;
      const result = $('#studio-angle-value');
      if (!J) { result.textContent = '—'; return; }
      const difference = (a, b) => a.map((v, i) => v - b[i]);
      let a, b;
      if (arm || leg) {
        const joint = (arm ? 'elbow' : 'knee') + suffix;
        a = difference(J[joint], J[(arm ? 'shoulder' : 'hip') + suffix]);
        b = difference(J[(arm ? 'wrist' : 'ankle') + suffix], J[joint]);
      } else {
        a = [0, 1, 0];
        b = selected === 'head' ? difference(J.head, J.neck) : difference(J.neck, J.pelvis);
      }
      const norm = Math.hypot(...a) * Math.hypot(...b);
      result.textContent = norm > 0.00001
        ? Math.round(Math.acos(Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0) / norm))) * 180 / Math.PI) + '°' : '—';
    }

    function updateStudioUI(s, isLive, now, J) {
      const count = isLive && liveFresh(now) ? liveCount() : isLive ? 0 : bodyNodes.length;
      const rates = Object.entries(st.nodes).filter(([id, n]) => id !== 'head' && n.tps).map(([, n]) => n.tps);
      const rate = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) + ' tracker tps' : 'rate unavailable';
      badge.textContent = isLive ? `Live · ${count}/10 body nodes · ${count ? rate : 'waiting'}` : 'Simulation · 10 body nodes · 20 Hz';
      badge.dataset.connected = String(isLive && count > 0);
      $('#studio-node-count').textContent = isLive ? count + ' / 10 online' : '10 simulated';
      for (const btn of nodeButtons) {
        const id = btn.dataset.node;
        btn.dataset.online = String(!isLive || !!st.nodes[id]);
        btn.title = isLive ? (st.nodes[id] ? 'Receiving tracker orientation' : 'No physical tracker assigned or online') : 'Illustrative pose';
        btn.setAttribute('aria-label', (id === 'head' ? 'Headset reference' : nodeById[id].label) + (isLive ? (st.nodes[id] ? ', online' : ', offline') : ', simulated'));
      }
      const t = isLive ? (st.liveStarted ? (now - st.liveStarted) / 1000 : 0) : st.t;
      clock.textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(1).padStart(4, '0');
      $('#studio-channel-note').textContent = isLive ? 'Available channels are supplied by the tracker and SlimeVR. Linear acceleration excludes gravity. Missing channels are marked unavailable.'
        : 'GY-85 design · 3 × acceleration + 3 × angular velocity + 3 × magnetic field. Simulated values below.';
      updateSensorReadout(s, isLive);
      updateMotionAngle(J);
      if (st.record) recInfo.textContent = 'REC ' + st.record.elapsed.toFixed(1) + ' s · ' + st.record.frames.length + ' frames';
      updateControls();
    }

    updateControls();
    return {
      loadClips,
      setDance,
      leave() {
        if (st.record) void stopRec();
        endConnection();
      },
      tick(dt) {
        const now = performance.now(), isLive = st.source === 'live';
        const d = danceById[st.dance];
        if (!isLive && d.motionSource === 'loading') return;
        stage.tick(dt);
        let s, J;
        if (isLive) {
          if (st.liveState === 'open' && !liveFresh(now)) {
            st.liveState = 'stale';
            if (st.record) void stopRec();
            resetLivePose();
          }
          s = st.nodes[st.node]; J = liveCount() || st.nodes.head ? st.pose : null;
        } else {
          if (st.playing) st.t += dt * st.speed;
          s = M.sensors(d.clip || d.p, st.t, st.node); J = s.J;
        }
        const kneeling = !isLive && st.dance === 'sim-saman';
        stage.opt.centerY = kneeling ? 0.46 : 0.85;
        stage.opt.viewHeight = kneeling ? 1.25 : 1.85;
        const wait = $('#studio-stage-wait');
        wait.hidden = !isLive || !!J;
        if (isLive && !J) { wait.textContent = liveCount() ? 'Waiting for the server’s body pose' : 'Waiting for live body trackers'; }
        const active = !isLive || s ? st.node : '';
        const nodeStates = isLive ? new Set(Object.keys(st.nodes)) : null;
        if (avatar) {
          try {
            avatar.draw({ joints: J, pose: !isLive && d.pose ? d.pose(st.t) : null,
              id: !isLive && d.motionId ? d.motionId : 'tracking', mode: renderMode, active, nodeStates });
          } catch (error) {
            console.warn('Studio switched to the joint preview.', error); useJointPreview();
          }
        }
        if (!avatar && J) {
          const trail = (!isLive && st.playing) || (isLive && s) ? [nodeById[st.node].at] : [];
          stage.draw(J, { trail, active, trackingNodes: studioNodes, nodeStates,
            sampur: !isLive && !d.motionModel && !d.clip });
        } else if (!avatar) {
          stage.ctx.setTransform(stage.dpr, 0, 0, stage.dpr, 0, 0);
          stage.ctx.clearRect(0, 0, stage.w, stage.h);
          if (stage.w) stage.drawGround();
        }
        if (isLive) {
          sampleTimer += dt;
          if (sampleTimer >= 0.05 && st.lastPacket > plottedPacket && liveFresh(now)) {
            sampleTimer %= 0.05; plottedPacket = st.lastPacket;
            if (st.node !== 'head') for (const key of Object.keys(scopes)) if (s?.[key]) scopes[key].push(s[key]);
          }
        } else if (st.playing) {
          // Sample the simulation at 20 Hz even when a device renders fewer
          // than 20 frames per second. The recorder uses the same sample pose.
          sampleTimer += dt;
          while (sampleTimer >= 0.05) {
            sampleTimer -= 0.05;
            const sampleTime = Math.max(0, st.t - sampleTimer * st.speed);
            const sample = sampleTimer < 0.001 ? s : M.sensors(d.clip || d.p, sampleTime, st.node);
            if (st.node !== 'head') for (const key of Object.keys(scopes)) if (sample[key]) scopes[key].push(sample[key]);
            const rec = st.record;
            if (rec) {
              rec.frames.push(studioNodes.map((n) => M.quatFromFrame(M.frameOf(sample.J, n)).map((v) => Math.round(v * 1000) / 1000)));
              rec.elapsed = rec.frames.length / 20;
              if (rec.frames.length >= 1200) void stopRec();
            }
          }
        }
        if (st.record?.source === 'live' && (now - st.record.started) >= 60_000) void stopRec();
        Object.values(scopes).forEach((scope) => scope.draw());
        uiTimer += dt;
        if (uiTimer >= 0.15) {
          uiTimer = 0; updateStudioUI(s, isLive, now, J);
          if (!isLive) renderMotifs(d, st.t);
        }
      },
    };
  })();

  // ---------- Kelas ----------
  const Kelas = (() => {
    const ref = new M.Stage($('#kelas-ref'), { palette: PAL, yaw: 0.45 });
    const stu = new M.Stage($('#kelas-stu'), { palette: PAL, yaw: 0.45 });
    const sel = $('#kelas-dance'), skillEl = $('#kelas-skill'), skillVal = $('#kelas-skill-val');
    const st = { dance: 'gambyong', t: 0, playing: !reduced, skill: 0.55, err: {}, score: null, hist: [], refBuf: [], stuBuf: [], acc: 0, lag: 0, dtw: 0, fbT: 0, sampT: 0, userSelected: false };
    let classViews, classLoading = false, classChoices = false;
    const referenceCanvas = $('#kelas-ref-3d'), studentCanvas = $('#kelas-stu-3d');
    function classFallback() {
      classViews = null; referenceCanvas.hidden = true; studentCanvas.hidden = true;
      $('#kelas-ref').hidden = false; $('#kelas-stu').hidden = false;
    }
    function loadField() {
      if (!classChoices) {
        classChoices = true;
        loadFieldDances().then((dances) => {
          addFieldChoices(sel, dances);
          if (!st.userSelected) selectDance('sim-pendet', false);
          else { sel.value = st.dance; reset(); }
        }).catch(() => {});
      }
      if (classLoading) return;
      classLoading = true;
      import('./studio-view.mjs?v=20261221-r').then(({ createStudioView }) => Promise.all([
        createStudioView(referenceCanvas, { nodes: [], bones: M.BONES, cameraState: ref, classroom: true }),
        createStudioView(studentCanvas, { nodes: M.NODES, bones: M.BONES, cameraState: stu, classroom: true }),
      ])).then((views) => {
        classViews = views;
        referenceCanvas.hidden = false; studentCanvas.hidden = false;
        $('#kelas-ref').hidden = true; $('#kelas-stu').hidden = true;
        referenceCanvas.dataset.ready = 'true';
      }).catch(classFallback);
    }
    [referenceCanvas, studentCanvas].forEach((canvas) => canvas.addEventListener('webglcontextlost', classFallback));
    fillSelect(sel, st.dance);
    function selectDance(id, user = true) {
      st.dance = id; st.userSelected ||= user; st.t = 0; sel.value = id;
      danceById[id].prepare?.().then(() => { if (st.dance === id) reset(); });
      reset();
    }
    sel.addEventListener('change', () => selectDance(sel.value));
    function skillLabel(v) { return v < 0.35 ? 'Beginner' : v < 0.7 ? 'Intermediate' : 'Advanced'; }
    skillEl.addEventListener('input', () => { st.skill = skillEl.value / 100; skillVal.textContent = skillLabel(st.skill); reset(); });
    const playBtn = $('#kelas-play');
    playBtn.textContent = st.playing ? 'Pause' : 'Play';
    playBtn.addEventListener('click', () => { st.playing = !st.playing; playBtn.textContent = st.playing ? 'Pause' : 'Play'; });
    function reset() {
      st.hist = []; st.refBuf = []; st.stuBuf = []; st.err = {};
      st.score = null; st.lag = 0; st.dtw = 0; st.acc = 0; st.sampT = 0; st.fbT = 0;
      ref.trails = {}; stu.trails = {};
      $('#kelas-reference-source').textContent = danceById[st.dance]?.motionSource === 'loading' ? 'loading reference…'
        : danceById[st.dance]?.motionSource === 'video' ? (st.dance === 'sim-saman' || st.dance === 'sim-piring' ? 'video reference · estimated hand articulation' : 'video-derived reference') : 'simulated motion';
    }

    // Mode Kamera AI (js/camera.js): pengenal gerak dasar tari Bali + skor terhadap gerak acuan
    const view = $('#view-kelas'), camBlock = $('#kelas-cam'), badge = $('#kelas-badge');
    st.mode = 'sim';
    const cam = window.NaraCamera ? window.NaraCamera.CameraCoach(camBlock, { palette: PAL, onResult: camResult }) : null;
    $('#kelas-mode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]'); if (!b || !cam) return;
      st.mode = b.dataset.mode;
      $$('#kelas-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const isCam = st.mode === 'cam';
      view.classList.toggle('is-cam', isCam); camBlock.hidden = !isCam;
      badge.textContent = isCam ? 'AI Camera · on-device inference' : 'Sample student · simulated data';
      $('#class-feedback-title').textContent = isCam ? 'Tips from the AI coach' : 'Practice feedback';
      if (isCam) cam.activate(); else { cam.deactivate(); reset(); }
    });
    const camScore = $('#cam-score'), camGrade = $('#cam-grade'), camTop = $('#cam-top');
    function camResult(r) {
      const sc = Math.round(r.score);
      camScore.textContent = sc;
      const hit = r.top[0][0] === r.target;
      camGrade.textContent = (sc >= 85 ? 'Very close to the reference' : sc >= 70 ? 'Good, almost there' : sc >= 50 ? 'Needs practice' : 'Follow the reference move') + (hit ? '' : ' · read as ' + r.top[0][0].replace(/_/g, ' '));
      const cm = $('#cam-mode'); if (cm) cm.textContent = r.mode === '3d' ? '3D score · independent of camera angle' : '2D score · face the camera';
      camTop.innerHTML = r.top.map(([c, p]) => `<li><span>${esc(c.replace(/_/g, ' '))}</span><b>${Math.round(p * 100)}%</b><span class="bar"><span style="width:${(p * 100).toFixed(1)}%"></span></span></li>`).join('');
      for (const n of M.NODES) st.err[n.id] = st.err[n.id] == null ? r.err[n.id] : st.err[n.id] * 0.6 + r.err[n.id] * 0.4;
      st.lag = 0; renderRows(); renderFeedback();
    }

    const rows = $('#joint-rows');
    rows.innerHTML = M.NODES.map((n) => `<tr data-n="${n.id}"><th scope="row">${esc(n.label)}</th><td class="num">0.0°</td><td><div class="ebar"><span></span></div></td><td><span class="chip ok">On target</span></td></tr>`).join('');
    const rowEls = Object.fromEntries($$('tr', rows).map((tr) => [tr.dataset.n, { num: tr.children[1], bar: $('span', tr.children[2]), chip: $('.chip', tr) }]));

    function studentAngles(p, t, skill) {
      const k = 1 - skill;
      const a = M.angles(p, t - k * 0.34);
      a.knee *= 1 - 0.5 * k;
      a.lAb += k * 0.32 * Math.sin(t * 1.3);
      a.rAb -= k * 0.22;
      a.lEl *= 1 - 0.35 * k;
      a.rFl += k * 0.3 * Math.sin(t * 0.9 + 1);
      a.lWr *= 1 - 0.6 * k; a.rWr *= 1 - 0.6 * k;
      a.bend += k * 0.14 * Math.sin(t * 0.7);
      a.head *= 1 - 0.6 * k;
      a.rLift *= 1 - 0.5 * k;
      return a;
    }

    function estimateLag(r, s) {
      let best = 0, bestE = Infinity;
      const n = r.length;
      for (let L = 0; L <= 15; L++) {
        let e = 0;
        for (let i = L; i < n; i++) { const d = r[i - L] - s[i]; e += d * d; }
        e /= Math.max(1, n - L);
        if (e < bestE) { bestE = e; best = L; }
      }
      return best / 30;
    }
    function dtw(a, b) {
      const n = a.length, m = b.length;
      let prev = new Float64Array(m + 1).fill(Infinity), cur = new Float64Array(m + 1);
      prev[0] = 0;
      for (let i = 1; i <= n; i++) {
        cur.fill(Infinity);
        for (let j = 1; j <= m; j++) cur[j] = Math.abs(a[i - 1] - b[j - 1]) + Math.min(prev[j], cur[j - 1], prev[j - 1]);
        [prev, cur] = [cur, prev];
      }
      return prev[m] / (n + m);
    }

    const ADVICE = {
      head: 'Keep your gaze and head movement smooth; the head is not yet following the maestro’s rhythm.',
      torso: 'Straighten your body. The sideways lean is still too large.',
      uArmL: 'Adjust the left upper arm: the shoulder opening does not match the maestro yet.',
      fArmL: 'Watch the left forearm: the elbow position and ukel do not match the maestro yet.',
      uArmR: 'Adjust the right upper arm: lift it a little away from the body like the maestro.',
      fArmR: 'Watch the right forearm: lift it a little and make the ukel clearer.',
      thighL: 'The left thigh is not bent enough; lower your body for a deeper mendhak.',
      shinL: 'Bend the left knee more to keep the mendhak stance stable.',
      thighR: 'The right thigh is not bent enough; keep your balance when shifting weight.',
      shinR: 'Bend the right knee more and control the right foot lift.',
    };
    const fbEl = $('#feedback');
    function renderFeedback() {
      const items = [];
      if (st.lag > 0.08) items.push(['', `You are about ${fmt(st.lag, 2)} s behind the maestro. Listen to the drum beat and start each move a little earlier.`]);
      const worst = M.NODES.map((n) => [n.id, st.err[n.id] || 0]).sort((a, b) => b[1] - a[1]);
      for (const [id, e] of worst.slice(0, 2)) if (e > 12) {
        const advice = st.mode === 'sim' && danceById[st.dance]?.motionModel
          ? 'Match the maestro’s ' + M.nodeById[id].label.toLowerCase() + ' angle and timing.' : ADVICE[id];
        items.push(['', advice + ` (error ${fmt(e, 1)}°)`]);
      }
      const good = worst.filter(([, e]) => e < 8).map(([id]) => M.nodeById[id].label.toLowerCase());
      if (good.length) items.push(['good', `On target: ${good.slice(0, 3).join(', ')}. Keep it up.`]);
      if (!items.length) items.push(['good', 'Your movement is very close to the maestro. Move on to the next motif.']);
      fbEl.innerHTML = items.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
    }

    const arc = $('#gauge-arc'), num = $('#score-num'), grade = $('#score-grade');
    const lagEl = $('#m-lag'), dtwEl = $('#m-dtw');
    const spark = $('#score-spark'), sctx = spark.getContext('2d');
    function drawSpark() {
      const r = spark.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (!r.width) return;
      spark.width = r.width * dpr; spark.height = r.height * dpr;
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = r.width, h = r.height, H = st.hist;
      sctx.strokeStyle = 'rgba(212,169,76,.12)';
      for (const g of [0.25, 0.5, 0.75]) { sctx.beginPath(); sctx.moveTo(0, h * g); sctx.lineTo(w, h * g); sctx.stroke(); }
      if (H.length < 2) return;
      const x = (i) => (i / 59) * (w - 6), y = (v) => h - 4 - (v / 100) * (h - 8);
      const grd = sctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, 'rgba(212,169,76,.35)'); grd.addColorStop(1, 'rgba(212,169,76,0)');
      sctx.beginPath(); sctx.moveTo(x(0), h);
      H.forEach((v, i) => sctx.lineTo(x(i), y(v)));
      sctx.lineTo(x(H.length - 1), h); sctx.closePath(); sctx.fillStyle = grd; sctx.fill();
      sctx.beginPath(); H.forEach((v, i) => (i ? sctx.lineTo(x(i), y(v)) : sctx.moveTo(x(i), y(v))));
      sctx.strokeStyle = PAL.boneHi; sctx.lineWidth = 1.5; sctx.stroke();
      sctx.fillStyle = PAL.boneHi;
      sctx.beginPath(); sctx.arc(x(H.length - 1), y(H[H.length - 1]), 3, 0, Math.PI * 2); sctx.fill();
    }

    const api = {
      loadField,
      setDance(id) {
        if (!danceById[id]) return;
        if (st.mode !== 'sim') $('#kelas-mode [data-mode="sim"]').click();
        selectDance(id);
      },
      leave() { if (cam && st.mode === 'cam') cam.deactivate(); },
      openCam(ds, move) {
        if (!cam) return;
        if (st.mode !== 'cam') $('#kelas-mode [data-mode="cam"]').click();
        cam.select(ds, move);
      },
      tick(dt) {
        if (st.mode === 'cam') { cam.tick(dt, performance.now()); return; }
        const dance = danceById[st.dance], p = dance.p;
        if (dance.motionSource === 'loading') return;
        if (st.playing) st.t += dt;
        const referencePose = dance.pose?.(st.t), studentPose = dance.studentPose?.(st.t, st.skill);
        const Jr = referencePose ? poseJoints(referencePose) : M.skeleton(M.angles(p, st.t));
        const Js = studentPose ? poseJoints(studentPose) : M.skeleton(studentAngles(p, st.t, st.skill));
        if (classViews) {
          try {
            const id = dance.motionId || 'tracking';
            classViews[0].draw({ joints: Jr, pose: referencePose, id, mode: 'character', showSensors: false });
            classViews[1].draw({ joints: Js, pose: studentPose, id, mode: 'character', ghostJoints: Jr, errors: st.err });
          } catch { classFallback(); }
        }
        if (!classViews) {
          ref.opt.centerY = stu.opt.centerY = dance.motionId === 'saman' ? 0.48 : 0.85;
          ref.opt.viewHeight = stu.opt.viewHeight = dance.motionId === 'saman' ? 1.25 : 1.85;
          ref.draw(Jr, { nodes: false, trail: ['handR'] });
          stu.draw(Js, { ghost: Jr, nodes: false, trail: ['handR'] });
        }
        if (!st.playing) return;

        let sum = 0;
        for (const n of M.NODES) {
          const e = M.angleBetween(M.segDir(Jr, n), M.segDir(Js, n));
          st.err[n.id] = st.err[n.id] == null ? e : st.err[n.id] * 0.92 + e * 0.08;
          sum += st.err[n.id];
        }
        const mean = sum / M.NODES.length;
        const target = Math.max(0, Math.min(100, 100 - mean * 2.1));
        st.score = st.score === null ? target : st.score * 0.94 + target * 0.06;

        st.sampT += dt;
        while (st.sampT >= 1 / 30) {
          st.sampT -= 1 / 30;
          st.refBuf.push(Jr.wristR[1]); st.stuBuf.push(Js.wristR[1]);
          if (st.refBuf.length > 90) { st.refBuf.shift(); st.stuBuf.shift(); }
        }

        st.acc += dt;
        if (st.acc >= 0.5) {
          st.acc = 0;
          if (st.refBuf.length > 40) { st.lag = estimateLag(st.refBuf, st.stuBuf); st.dtw = dtw(st.refBuf, st.stuBuf) * 100; }
          st.hist.push(st.score); if (st.hist.length > 60) st.hist.shift();
          const sc = Math.round(st.score);
          const focus = [...M.NODES].sort((a, b) => (st.err[b.id] || 0) - (st.err[a.id] || 0))[0];
          $('#class-focus-joint').textContent = (st.err[focus.id] || 0) < 10 ? 'Keep the rhythm' : focus.label;
          num.textContent = sc;
          arc.style.strokeDashoffset = String(314.16 * (1 - sc / 100));
          arc.style.stroke = sc >= 80 ? tok('--gold-bright') : sc >= 60 ? tok('--gold') : tok('--sogan');
          grade.textContent = sc >= 85 ? 'Very close to the maestro' : sc >= 70 ? 'Good, almost there' : sc >= 50 ? 'Needs practice' : 'Repeat with the maestro';
          lagEl.textContent = fmt(st.lag, 2) + ' s';
          dtwEl.textContent = fmt(st.dtw, 2);
          renderRows();
          drawSpark();
          st.fbT += 0.5;
          if (st.fbT >= 1.5) { st.fbT = 0; renderFeedback(); }
        }
      },
    };
    function renderRows() {
      for (const n of M.NODES) {
        const e = st.err[n.id] || 0, r = rowEls[n.id];
        const cls = e < 10 ? 'ok' : e < 25 ? 'warn' : 'bad';
        r.num.textContent = fmt(e, 1) + '°';
        r.bar.style.width = Math.min(100, (e / 45) * 100) + '%';
        r.bar.style.background = tok('--' + cls);
        r.chip.className = 'chip ' + cls;
        r.chip.textContent = cls === 'ok' ? 'On target' : cls === 'warn' ? 'Close' : 'Fix';
      }
    }
    return api;
  })();

  // ---------- Arsip ----------
  const Arsip = (() => {
    const cards = $('#dance-cards');
    const featured = $('#archive-featured');
    let featuredLoaded = false;
    function loadFeatured() {
      if (featuredLoaded) return;
      featuredLoaded = true;
      loadFieldDances().then((dances) => {
        featured.innerHTML = dances.map((dance) => `
          <article class="archive-dance frame">
            <img src="assets/3d/${esc(dance.motionId)}-preview.webp" alt="3D pose of ${esc(dance.name)}" width="720" height="440" loading="lazy">
            <div class="archive-dance-body">
              <div><h3>${esc(dance.name)}</h3><span class="region">${esc(dance.region)}</span></div>
              <p>${esc(dance.about)}</p>
              <p class="fine">${dance.motionSource === 'illustrative' ? 'Illustrative 3D reference' : 'Video-derived 3D reference'} · dance tested 16 Dec 2026</p>
              <div class="acts"><button type="button" class="btn btn-line btn-sm" data-go="studio" data-d="${esc(dance.id)}">Open Studio</button>
              <button type="button" class="btn btn-gold btn-sm" data-go="kelas" data-d="${esc(dance.id)}">Practise</button></div>
            </div>
          </article>`).join('');
      }).catch(() => { featuredLoaded = false; });
    }
    $('[data-archive-scroll]').addEventListener('click', () => $('#archive-3d').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
    cards.innerHTML = M.DANCES.map((d) => `
      <article class="dcard frame">
        <h3>${esc(d.name)}</h3>
        <p class="region">${esc(d.region)}</p>
        <p class="char">${esc(d.character)}</p>
        <p>${esc(d.about)}</p>
        <div class="chips">${d.motifs.map((m) => `<span>${esc(m)}</span>`).join('')}</div>
        <div class="acts">
          <button type="button" class="btn btn-gold btn-sm" data-go="studio" data-d="${d.id}">Record in Studio</button>
          <button type="button" class="btn btn-line btn-sm" data-go="kelas" data-d="${d.id}">Practise</button>
        </div>
      </article>`).join('');
    function openDance(e) {
      const b = e.target.closest('[data-go]'); if (!b) return;
      (b.dataset.go === 'studio' ? Studio : Kelas).setDance(b.dataset.d);
      location.hash = b.dataset.go;
    }
    cards.addEventListener('click', openDance);
    featured.addEventListener('click', openDance);

    // Gerak dasar tari Bali (dataset Mendeley, CC BY 4.0) → latihan langsung di Kelas · Kamera AI
    const BALI = [
      { ds: 'putri', name: 'Female basic moves', region: 'Bali · 9 dancers, 1,740 videos', moves: ['Agem Kanan', 'Agem Kiri', 'Ulap-Ulap', 'Ngegol', 'Seledet', 'Nyalud', 'Nyeregseg', 'Ngelung', 'Ngeseh', 'Tapak Sirangpada', 'Ngeed', 'Ngelo', 'Ngumbang'] },
      { ds: 'putra', name: 'Male basic moves', region: 'Bali · 4 dancers, 828 videos', moves: ['Agem Kanan', 'Agem Kiri', 'Gandang-Gandang', 'Malpal', 'Nayog', 'Nepuk Kampuh', 'Oyod', 'Piles', 'Seledet', 'Tapak Sirang Pada', 'Ulap-Ulap'] },
    ];
    $('#bali-cards').innerHTML = BALI.map((b) => `
      <article class="dcard frame">
        <h3>${esc(b.name)}</h3>
        <p class="region">${esc(b.region)}</p>
        <p>Pick a move to practise in front of the camera. The AI recognises your move and compares it with a reference from Balinese dancers.</p>
        <div class="chips">${b.moves.map((m) => `<button type="button" class="chip-btn" data-ds="${b.ds}" data-move="${esc(m)}">${esc(m)}</button>`).join('')}</div>
        <p class="fine">Data: Hendrawan et al., Mendeley Data, CC BY 4.0.</p>
      </article>`).join('');
    $('#bali-cards').addEventListener('click', (e) => {
      const b = e.target.closest('[data-move]'); if (!b) return;
      location.hash = 'kelas'; Kelas.openCam(b.dataset.ds, b.dataset.move);
    });

    // Animasi 3D semua gerak (Motion2MixamoRig) · satu klip per gerak.
    // Dijalankan saat Arsip pertama kali dibuka agar halaman depan tidak ikut mengunduh model dan video.
    let animStarted = false;
    function animGallery() {
      const mv = $('#anim-mv'), vid = $('#anim-vid'), moves = $('#anim-moves'); if (!mv) return;
      const LIMITED = { 'putri__Seledet': 'Seledet is an eye and head movement filmed close up, so the body animation barely moves.',
        'putra__Seledet': 'Seledet is an eye and head movement filmed close up, so the body animation barely moves.',
        'putri__Tapak_Sirangpada': 'The Tapak Sirangpada video mostly shows the feet, so the upper-body motion of the character is less accurate.' };
      let list = [], ds = 'putri', cur = null, srcMode = 'rig', playing = true;
      const search = $('#anim-search'), play = $('#anim-play');
      function updatePlay() {
        play.textContent = playing ? 'Pause' : 'Play';
        play.setAttribute('aria-pressed', String(playing));
        mv.autoplay = playing;
        if (playing) { mv.play?.(); vid.play().catch(() => {}); }
        else { mv.pause?.(); vid.pause(); }
      }
      play.addEventListener('click', () => { playing = !playing; updatePlay(); });
      function show(key) {
        const r = list.find((x) => x.key === key); if (!r) return; cur = r;
        const glb = srcMode === 'rig' && r.rig ? r.rig : `assets/ml/anim/m2mr/${r.key}.glb`;
        mv.src = glb; mv.alt = `3D animation of ${r.gerak} (${DS_LABEL[r.ds] || r.ds})`;
        $('#anim-arena').href = `arena.html?gerak=${encodeURIComponent(r.key)}`;
        const dl = $('#anim-dl'); dl.href = glb; dl.setAttribute('download', `naramotion_${r.key}_${srcMode}.glb`);
        vid.src = `assets/ml/anim/m2mr/${r.key}.mp4`;
        updatePlay();
        const clip = (srcMode === 'rig' && r.rig_clip ? r.rig_clip : r.clip).replace(/_/g, ' ');
        $('#anim-cap').textContent = `${r.gerak} · ${DS_LABEL[r.ds] || r.ds} · clip ${clip} · ${srcMode === 'rig' ? 'rig from SAM 3D Body' : 'Motion2MixamoRig'}`;
        const w = $('#anim-warn'); w.hidden = !LIMITED[r.key]; w.textContent = LIMITED[r.key] || '';
        moves.querySelectorAll('[data-akey]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.akey === key));
      }
      function renderMoves(keep = false) {
        const query = search.value.trim().toLowerCase();
        const rows = list.filter((x) => x.ds === ds && x.gerak.toLowerCase().includes(query));
        moves.innerHTML = rows.length ? rows.map((r) => `<button type="button" class="chip-btn" data-akey="${esc(r.key)}" aria-pressed="${Boolean(cur && cur.key === r.key)}">${esc(r.gerak)}</button>`).join('')
          : '<p class="fine">No matching movements</p>';
        document.querySelectorAll('[data-ads]').forEach((b) => b.setAttribute('aria-selected', b.dataset.ads === ds));
        if (rows[0] && (!keep || !rows.some((row) => row.key === cur?.key))) show(rows[0].key);
      }
      search.addEventListener('input', () => renderMoves(true));
      document.querySelectorAll('[data-ads]').forEach((b) => b.addEventListener('click', () => { ds = b.dataset.ads; search.value = ''; renderMoves(); }));
      document.querySelectorAll('[data-asrc]').forEach((b) => b.addEventListener('click', () => {
        srcMode = b.dataset.asrc; document.querySelectorAll('[data-asrc]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        if (cur) show(cur.key);
      }));
      moves.addEventListener('click', (e) => { const b = e.target.closest('[data-akey]'); if (b) show(b.dataset.akey); });
      $('#anim-practice').addEventListener('click', () => { if (!cur) return; location.hash = 'kelas'; Kelas.openCam(cur.ds, cur.gerak); });
      fetch('assets/ml/anim/m2mr/index.json').then((r) => r.json()).then((j) => { list = j; renderMoves(); })
        .catch(() => { $('#anim-cap').textContent = 'The 3D animations could not be loaded. Reload the page to try again.'; });
    }

    // dari feed video contoh (js/landing.js): langsung latihan gerak itu di Kamera AI
    window.addEventListener('nara:practice', (e) => { location.hash = 'kelas'; Kelas.openCam(e.detail.ds, e.detail.move); });
    window.addEventListener('nara:practice-simulation', (e) => {
      loadFieldDances().then(() => { Kelas.setDance(e.detail); location.hash = 'kelas'; }).catch(() => {});
    });

    if ($('#landing-dances')) $('#landing-dances').innerHTML = M.DANCES.map((d) => `
      <article><h3>${esc(d.name)}</h3><p class="region">${esc(d.region)}</p><p>${esc(d.character)}. ${esc(d.motifs.slice(0, 3).join(', '))}.</p></article>`).join('');

    const table = $('#sessions-table'), tbody = $('#session-rows'), empty = $('#sessions-empty'), sync = $('#sync-status');
    let sessions = [];
    const armed = new Set();
    const replayDialog = $('#replay-dialog'), replayPlay = $('#replay-play'), replayPosition = $('#replay-position');
    const replayStage = new M.Stage($('#replay-canvas'), { palette: PAL, yaw: 0.25 });
    let replay = null, replayAnimation = 0, replayLast = 0;

    function replayTick(now) {
      if (!replay || !replayDialog.open) return;
      if (replay.playing && replayLast) replay.time = Math.min(replay.duration, replay.time + (now - replayLast) / 1000);
      replayLast = now;
      if (replay.time >= replay.duration && replay.playing) {
        replay.playing = false; replayPlay.textContent = 'Play';
      }
      const index = replay.live
        ? Math.max(0, replay.frames.findLastIndex((frame) => frame.t <= replay.time))
        : Math.min(replay.frames.length - 1, Math.floor(replay.time * replay.rate));
      const frame = replay.frames[index];
      const J = replay.live ? frame?.pose : M.poseFromStudioFrame(frame);
      const states = replay.live ? new Set(Object.keys(frame?.nodes || {})) : null;
      const valid = J && [...new Set([...M.BONES.flat(), ...M.STUDIO_NODES.map((node) => node.at), 'nose'])]
        .every((key) => Array.isArray(J[key]) && J[key].length === 3 && J[key].every(Number.isFinite));
      $('#replay-unavailable').hidden = !!valid;
      const kneeling = String(replay.meta.dance || '').includes('saman');
      replayStage.opt.centerY = kneeling ? 0.48 : 0.85;
      replayStage.opt.viewHeight = kneeling ? 1.25 : 1.85;
      if (valid) replayStage.draw(J, { trackingNodes: M.STUDIO_NODES, nodeStates: states, sampur: false });
      else {
        replayStage.ctx.setTransform(replayStage.dpr, 0, 0, replayStage.dpr, 0, 0);
        replayStage.ctx.clearRect(0, 0, replayStage.w, replayStage.h);
        if (replayStage.w) replayStage.drawGround();
      }
      replayPosition.value = String(replay.time);
      $('#replay-time').textContent = replay.time.toFixed(1) + ' / ' + replay.duration.toFixed(1) + ' s';
      $('#replay-frame-info').textContent = 'Frame ' + (index + 1) + ' of ' + replay.frames.length
        + (replay.live ? ' · ' + states.size + ' recorded tracking references' : ' · ' + replay.rate + ' Hz');
      replayAnimation = requestAnimationFrame(replayTick);
    }
    function openReplay(meta, frames) {
      if (!Array.isArray(frames) || !frames.length) { toast('This session has no recorded frames.'); return; }
      const live = meta.source === 'live', rate = Number(meta.rate) || 20;
      const duration = live ? Number(frames.at(-1).t) || 0 : frames.length / rate;
      replay = { meta, frames, live, rate, duration, time: 0, playing: false };
      replayPosition.max = String(duration); replayPosition.value = '0';
      replayPlay.textContent = 'Play';
      $('#replay-session').textContent = meta.danceName || meta.dance;
      $('#replay-source').textContent = live
        ? 'Recorded live tracker data. The skeleton appears when the server-solved pose is present in the frame.'
        : 'Recorded segment orientations reconstructed with fixed limb lengths. Root position and finger movement are illustrative.';
      replayDialog.showModal(); replayLast = 0;
      replayAnimation = requestAnimationFrame(replayTick);
    }
    replayPlay.addEventListener('click', () => {
      if (!replay) return;
      if (replay.time >= replay.duration) replay.time = 0;
      replay.playing = !replay.playing; replayLast = 0; replayPlay.textContent = replay.playing ? 'Pause' : 'Play';
    });
    replayPosition.addEventListener('input', () => { if (replay) { replay.time = Number(replayPosition.value); replayLast = 0; } });
    $('#replay-close').addEventListener('click', () => replayDialog.close());
    replayDialog.addEventListener('close', () => { cancelAnimationFrame(replayAnimation); replay = null; replayLast = 0; });
    function render() {
      empty.hidden = sessions.length > 0; table.hidden = sessions.length === 0;
      tbody.innerHTML = sessions.map((s) => {
        const dt = new Date(s.createdAt);
        const when = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        const mine = !Auth.available || s.uid === 'lokal' || (Auth.user && s.uid === Auth.user.uid);
        return `<tr><td class="mono" data-label="Time">${esc(when)}</td><td data-label="Dance">${esc(s.danceName || s.dance)}<small class="session-source">${s.source === 'live' ? 'Live tracker · local' : 'Simulation'}</small></td><td data-label="By">${esc(s.ownerName || '—')}${mine ? '<span class="tag">you</span>' : ''}</td><td class="mono" data-label="Duration">${fmt(+s.duration || 0, 1)} s</td><td class="mono" data-label="Frames">${+s.frameCount || 0}</td>
          <td><div class="acts"><button type="button" class="btn btn-gold btn-sm" data-replay="${esc(s.id)}">Replay</button><button type="button" class="btn btn-line btn-sm" data-copy="${esc(s.id)}">Copy JSON</button>
          <button type="button" class="btn btn-line btn-sm" data-download="${esc(s.id)}">Download</button>
          ${mine ? `<button type="button" class="btn btn-line btn-sm" data-del="${esc(s.id)}">${armed.has(s.id) ? 'Delete for sure?' : 'Delete'}</button>` : ''}</div></td></tr>`;
      }).join('');
    }
    tbody.addEventListener('click', async (e) => {
      const play = e.target.closest('[data-replay]'), c = e.target.closest('[data-copy]'), download = e.target.closest('[data-download]'), d = e.target.closest('[data-del]');
      if (play) {
        const session = sessions.find((item) => item.id === play.dataset.replay);
        play.disabled = true;
        try { openReplay(session, await Store.frames(session.id)); }
        catch { toast('Could not open this recording.'); }
        finally { play.disabled = false; }
      } else if (c || download) {
        const s = sessions.find((x) => x.id === (c ? c.dataset.copy : download.dataset.download));
        try {
          const frames = await Store.frames(s.id);
          if (download) downloadSession(s, frames);
          else {
            await navigator.clipboard.writeText(JSON.stringify(sessionData(s, frames)));
            toast(`${frames.length} frames copied to the clipboard.`);
          }
        } catch (err) { toast(download ? 'Could not download the recording.' : 'Could not copy the data. Try Download instead.'); }
      } else if (d) {
        const id = d.dataset.del;
        if (!armed.has(id)) { armed.add(id); render(); setTimeout(() => { armed.delete(id); render(); }, 4000); return; }
        try { await Store.remove(id); sessions = sessions.filter((x) => x.id !== id); armed.delete(id); render(); toast('Session deleted.'); }
        catch (err) { toast('Could not delete the session. Try again.'); }
      }
    });
    return {
      async refresh() {
        loadFeatured();
        if (!animStarted) { animStarted = true; animGallery(); }
        sync.textContent = 'Loading sessions…';
        sessions = await Store.list();
        sync.textContent = !navigator.onLine
          ? 'Offline · sessions are stored on this device. Download a recording to keep a copy.'
          : Store.mode === 'cloud'
          ? 'Shared simulation sessions are synced with Firebase. Live tracker recordings are stored on this device.'
          : Auth.available && !Auth.user
            ? 'Demo mode: sessions are kept in this browser only. Sign in to save to and view the shared Archive.'
            : 'Firebase cannot be reached. Sessions are kept in this browser only.';
        render();
      },
    };
  })();

  // ---------- Loop utama ----------
  let last = performance.now();
  function frame(now) {
    const elapsed = (now - last) / 1000; last = now;
    if (view === 'studio') Studio.tick(Math.min(0.25, elapsed));
    else if (view === 'kelas') Kelas.tick(Math.min(0.05, elapsed));
    requestAnimationFrame(frame);
  }
  route();
  requestAnimationFrame(frame);
})();
