// NaraMotion — logika aplikasi: navigasi, login, Kelas Tari, Arsip.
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
    fieldDances ||= import('./dance-motion.mjs?v=20261222-c').then(({ DANCES, dancerPose, studentDancePose, loadClientAvatar, hasClientMotion }) => {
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

  // ---------- Navigasi ----------
  // Studio sudah dihapus (perekaman ada di aplikasi NaraMotion terpisah); tautan lama #studio dialihkan ke Kelas.
  const APP_VIEWS = { kelas: 'Dance Class', arsip: 'Nusantara Archive', auth: 'Sign in' };
  let view = 'landing', wanted = 'kelas';
  function route() {
    let h = location.hash.slice(1);
    if (h === 'studio') { h = 'kelas'; history.replaceState(null, '', '#kelas'); }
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
      toast('Demo mode: exploring without an account.');
      if (location.hash.slice(1) === wanted) route(); else location.hash = wanted;
    });
    return {
      show() {
        const label = { kelas: 'the Dance Class', arsip: 'the Nusantara Archive' }[wanted];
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
    Promise.resolve().then(route); // tunggu semua modul selesai didefinisikan
  });
  window.addEventListener('offline', () => { if (view === 'auth') route(); });
  $('#btn-logout').addEventListener('click', async () => { await Auth.signOut(); toast('You are signed out.'); });

  function fillSelect(sel, value) {
    sel.innerHTML = M.DANCES.map((d) => `<option value="${d.id}">${esc(d.name)} · ${esc(d.region)}</option>`).join('');
    sel.value = value;
  }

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
      import('./avatar-view.mjs?v=20261222-c').then(({ createAvatarView }) => Promise.all([
        createAvatarView(referenceCanvas, { nodes: [], bones: M.BONES, cameraState: ref, classroom: true }),
        createAvatarView(studentCanvas, { nodes: M.NODES, bones: M.BONES, cameraState: stu, classroom: true }),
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
            <img src="assets/3d/${esc(dance.motionId)}-preview.webp?v=20261222-c" alt="3D pose of ${esc(dance.name)}" width="720" height="440" loading="lazy">
            <div class="archive-dance-body">
              <div><h3>${esc(dance.name)}</h3><span class="region">${esc(dance.region)}</span></div>
              <p>${esc(dance.about)}</p>
              <p class="fine">${dance.motionSource === 'illustrative' ? 'Illustrative 3D reference' : 'Video-derived 3D reference'} · dance tested 16 Dec 2026</p>
              <div class="acts"><button type="button" class="btn btn-gold btn-sm" data-go="kelas" data-d="${esc(dance.id)}">Practise</button></div>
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
          <button type="button" class="btn btn-gold btn-sm" data-go="kelas" data-d="${d.id}">Practise</button>
        </div>
      </article>`).join('');
    function openDance(e) {
      const b = e.target.closest('[data-go]'); if (!b) return;
      Kelas.setDance(b.dataset.d);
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

    return {
      refresh() {
        loadFeatured();
        if (!animStarted) { animStarted = true; animGallery(); }
      },
    };
  })();

  // ---------- Loop utama ----------
  let last = performance.now();
  function frame(now) {
    const elapsed = (now - last) / 1000; last = now;
    if (view === 'kelas') Kelas.tick(Math.min(0.05, elapsed));
    requestAnimationFrame(frame);
  }
  route();
  requestAnimationFrame(frame);
})();
