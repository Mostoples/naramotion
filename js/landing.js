/* NaraMotion · halaman depan: video pembuka, tiga tari uji (tab), peta tubuh interaktif, feed video contoh,
   dialog sejarah tari, logo mitra, dan tombol kembali ke atas. Teks tampilan berbahasa Inggris (revisi 18 Des 2026). */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Dialog sejarah tari ----------
  const H = window.NaraHistory || [], dlg = $('#hist-dlg');
  function openHistory(id) {
    const h = H.find((x) => x.id === id); if (!h || !dlg) return;
    $('#hist-body', dlg).innerHTML = `<p class="eyebrow">${esc(h.type)}</p><h2 class="h2" id="hist-title">${esc(h.name)}</h2><p class="hist-region">${esc(h.region)}</p>
      <p class="lead">${esc(h.lead)}</p>${h.sections.map(([t, p]) => `<h3>${esc(t)}</h3><p>${esc(p)}</p>`).join('')}
      <p class="fine">Summarised from general sources (dance encyclopaedias, Indonesia's intangible heritage catalogue, UNESCO). To be checked by a dance teacher before use as official teaching material.</p>`;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  if (dlg) {
    $('#hist-close').addEventListener('click', () => (dlg.close ? dlg.close() : dlg.removeAttribute('open')));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }
  window.NaraOpenHistory = openHistory;

  const partnerContact = $('#partner-contact-dialog');
  $('#partner-contact')?.addEventListener('click', () => partnerContact.showModal());

  // ---------- Figur penari (dipakai di panel tiga tari) ----------
  // Koordinat titik sensor pada viewBox 200 x 420 (sisi kiri layar = sisi kanan penari).
  const PTS = {
    head: [100, 40], chest: [100, 112], abdomen: [100, 170],
    uArmR: [60, 101], uArmL: [140, 101], fArmR: [24, 80], fArmL: [176, 80],
    thighR: [79, 257], thighL: [121, 257], shinR: [69, 341], shinL: [131, 341],
  };
  const FIG = '<circle class="fig-head" cx="100" cy="40" r="20"/><path class="fig-line" d="M100 60 V80 M72 92 Q100 82 128 92 M74 92 Q78 140 84 170 Q80 196 84 214 M126 92 Q122 140 116 170 Q120 196 116 214 M84 214 Q100 222 116 214 M72 92 L28 124 L22 62 M128 92 L172 124 L178 62 M86 216 L72 298 L66 384 L50 392 M114 216 L128 298 L134 384 L150 392"/>';
  function figure(q) {
    const labels = { uArmR: 'Right upper arm', uArmL: 'Left upper arm', fArmR: 'Right forearm', fArmL: 'Left forearm' };
    const quality = { ok: 'strong agreement', mid: 'moderate or analysable', bad: 'unreliable' };
    const description = Object.entries(q).map(([id, level]) => labels[id] + ': ' + quality[level]).join('; ');
    const dots = Object.entries(PTS).map(([k, [x, y]]) => `<circle class="fig-dot ${q[k] || 'na'}" cx="${x}" cy="${y}" r="8"><title>${esc(labels[k] || k)}: ${quality[q[k]] || 'not assessed'}</title></circle>`).join('');
    return `<svg viewBox="0 0 200 420" role="img" aria-label="${esc(description)}. Other segments not assessed.">${FIG}${dots}<text x="12" y="38" class="fig-side">R</text><text x="178" y="38" class="fig-side">L</text></svg>`;
  }

  // ---------- Tiga tari uji (16 Des 2026, laporan IMU vs video 18 Des 2026) ----------
  const TESTED = {
    pendet: {
      name: 'Pendet', region: 'Bali', segment: 'Right upper arm',
      blurb: 'A Balinese welcoming dance with lifted arms, expressive glances and delicate hand gestures.',
      r: 0.90, dtwR: 0.95, mae: 7.5, dtwMae: 6.1, direction: [13.3, 11.6], samples: 22.1, timing: 67, jumps: 6.3, yaw: 8,
      rows: [['ok', 'Right upper arm', 'Strong elevation correlation. Mean error fell to 6.1° after alignment.'],
        ['mid', 'Right forearm & elbow', 'Forearm elevation r = 0.72 (MAE 18.5°); elbow bend r = 0.77 (MAE 16.7°). 6.3 forearm orientation jumps/min.'],
        ['na', 'Other body segments', 'Outside the assessed right-arm segments.']],
      q: { uArmR: 'ok', fArmR: 'mid' },
      chart: { figure: 3, width: 1121, height: 1091, caption: 'Right upper/forearm elevation and elbow angle during a 30-second IMU segment.' },
      act: { label: 'Practise Balinese basic moves', ds: 'putri', move: 'Agem Kanan' },
    },
    saman: {
      name: 'Saman', region: 'Gayo Lues, Aceh', segment: 'Right upper arm',
      blurb: 'A kneeling group dance with synchronised clapping, chest taps and rapid body movements.',
      r: 0.70, dtwR: 0.75, mae: 9.9, dtwMae: 8.4, direction: [16.3, 14.0], samples: 22.3, timing: 33, jumps: 138, yaw: 59,
      rows: [['mid', 'Right upper arm', 'Moderate elevation correlation, improving after DTW.'],
        ['bad', 'Right forearm', '138 orientation jumps/min during fast movements prevented reliable assessment.'],
        ['na', 'Other body segments', 'Only the right upper arm was assessed quantitatively.']],
      q: { uArmR: 'mid', fArmR: 'bad' },
      chart: { figure: 5, width: 1246, height: 805, caption: 'Right upper-arm elevation over the dance and a 30-second detail.' },
      act: { label: 'Practise Saman simulation', dance: 'sim-saman' },
    },
    piring: {
      name: 'Piring', region: 'Minangkabau, West Sumatra', segment: 'Left upper arm',
      blurb: 'The Minangkabau plate dance, with fast swings and energetic steps.',
      r: 0.88, dtwR: 0.94, mae: 10.5, dtwMae: 7.9, direction: [17.7, 12.4], samples: 22.1, timing: 33, jumps: 143, yaw: 17,
      rows: [['ok', 'Left upper arm', 'Strong elevation correlation after DTW.'],
        ['bad', 'Right upper arm & both forearms', 'Right upper-arm r = 0.00. Forearm orientation jumps: right 143/min, left 117/min.'],
        ['na', 'Torso and other segments', 'Excluded from the reported quantitative arm comparison.']],
      q: { uArmL: 'ok', uArmR: 'bad', fArmR: 'bad', fArmL: 'bad' },
      chart: { figure: 6, width: 1245, height: 805, caption: 'Left upper-arm elevation over the dance and a 30-second detail.' },
      act: { label: 'Practise Piring simulation', dance: 'sim-piring' },
    },
  };
  const panel = $('#dance-panel'), tabs = $$('#dance-tabs [role="tab"]');
  let activeDance = 'pendet', fieldClips = {};
  function showDance(id, focus) {
    const d = TESTED[id]; if (!d || !panel) return;
    activeDance = id;
    tabs.forEach((t) => { const on = t.dataset.dance === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    panel.setAttribute('aria-labelledby', 'tab-' + id);
    const act = d.act ? (d.act.dance ? `<button type="button" class="btn btn-gold btn-sm" data-sim-practice="${esc(d.act.dance)}">${esc(d.act.label)}</button>`
      : `<button type="button" class="btn btn-gold btn-sm" data-practice="${esc(d.act.ds)}" data-move="${esc(d.act.move)}">${esc(d.act.label)}</button>`) : '';
    const clip = fieldClips[id];
    const originalChart = 'assets/research/' + id + '-comparison.png';
    const chart = originalChart.replace('.png', '-en.png');
    const footage = clip ? `<figure class="dp-video">
      <video controls playsinline preload="none" poster="assets/research/local-footage/${id}.jpg" src="assets/research/local-footage/${id}.mp4" aria-label="${d.name} field test video"></video>
      <figcaption>Ekosdance field recording · 12 s excerpt from the original test (16 Dec 2026)</figcaption>
    </figure>` : '';
    panel.innerHTML = `<div class="dp-overview">
        <p class="dp-region">${esc(d.region)} · ${esc(d.segment)}</p>
        <h3 class="dp-name">${esc(d.name)}</h3>
        <p class="dp-blurb">${esc(d.blurb)}</p>
        <div class="dp-measures" aria-label="Upper arm elevation measurements before and after dynamic time warping">
          <div><span>Correlation (r)</span><strong>${d.dtwR.toFixed(2)}</strong><small>${d.r.toFixed(2)} before DTW</small></div>
          <div><span>MAE after DTW</span><strong>${d.dtwMae.toFixed(1)}°</strong><small>${d.mae.toFixed(1)}° before DTW</small></div>
        </div>
        <p class="dp-detail">Median 3D direction error <b>${d.direction[0].toFixed(1)}° → ${d.direction[1].toFixed(1)}°</b> · Local timing shift <b>${d.timing} ms</b> · IMU <b>${d.samples.toFixed(1)} Hz</b></p>
        <ul class="dp-rows">${d.rows.map(([q, t, x]) => `<li><span class="qdot ${q}" aria-hidden="true"></span><b>${esc(t)}</b><span>${esc(x)}</span></li>`).join('')}</ul>
        <figure class="dp-fig">${figure(d.q)}
          <figcaption class="dp-legend"><span><i class="qdot ok"></i>Strong agreement</span><span><i class="qdot mid"></i>Moderate / analysable</span><span><i class="qdot bad"></i>Unreliable</span><span><i class="qdot na"></i>Not assessed</span></figcaption>
        </figure>
        <div class="dp-acts">${act}<button type="button" class="btn btn-line btn-sm" data-hist="${id}">Read its history</button><a class="link-btn" href="#start" data-hero-preview="${id}">View simulation ↗</a></div>
      </div>
      <div class="dp-evidence">
        ${footage}
        <figure class="dp-graph">
          <a href="${chart}" target="_blank" rel="noopener"><img width="${d.chart.width}" height="${d.chart.height}" loading="lazy" src="${chart}" alt="${esc(d.chart.caption)}"></a>
          <figcaption>Fig. ${d.chart.figure} · ${esc(d.chart.caption)} <a href="${chart}" target="_blank" rel="noopener">Enlarge ↗</a> · <a href="${originalChart}" target="_blank" rel="noopener">Original ↗</a></figcaption>
        </figure>
      </div>`;
  }
  if (panel) {
    tabs.forEach((t) => t.addEventListener('click', () => showDance(t.dataset.dance)));
    $('#dance-tabs').addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      showDance(tabs[index].dataset.dance, true); e.preventDefault();
    });
    panel.addEventListener('click', (e) => {
      const p = e.target.closest('[data-practice]');
      if (p) { window.dispatchEvent(new CustomEvent('nara:practice', { detail: { ds: p.dataset.practice, move: p.dataset.move } })); return; }
      const sim = e.target.closest('[data-sim-practice]');
      if (sim) { window.dispatchEvent(new CustomEvent('nara:practice-simulation', { detail: sim.dataset.simPractice })); return; }
      const h = e.target.closest('[data-hist]'); if (h) openHistory(h.dataset.hist);
    });
    showDance(activeDance);
    // The local preview includes original dance footage. The public build uses the report graphs.
    if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      fetch('assets/research/local-footage/manifest.json').then((r) => r.ok ? r.json() : {}).then((clips) => {
        fieldClips = clips || {}; showDance(activeDance);
      }).catch(() => {});
    }
  }
  const metrics = $('#field-metrics');
  if (metrics) {
    metrics.innerHTML = `<div class="research-table-wrap"><table class="research-table">
      <caption class="sr">Comparison of upper arm elevation metrics calculated in the 18 December report</caption>
      <thead><tr><th scope="col">Dance / segment</th><th scope="col">Correlation (r)<small>Before → after DTW</small></th>
      <th scope="col">Mean absolute error<small>Before → after DTW (degrees)</small></th></tr></thead>
      <tbody>${Object.entries(TESTED).map(([id, d]) => `<tr>
        <th scope="row"><button type="button" class="research-dance" data-research-dance="${id}">${esc(d.name)} <span aria-hidden="true">↗</span></button><small>${esc(d.segment)}</small></th>
        <td data-label="Correlation (r)"><div class="metric-values">${d.r.toFixed(2)} <span>→</span> <strong>${d.dtwR.toFixed(2)}</strong></div></td>
        <td data-label="Mean absolute error"><div class="metric-values">${d.mae.toFixed(1)}° <span>→</span> <strong>${d.dtwMae.toFixed(1)}°</strong></div></td>
      </tr>`).join('')}</tbody></table></div>
      <p class="fine">Upper-arm elevation · Pearson r and mean absolute error. Use the chart controls to compare the measures.</p>`;
    metrics.addEventListener('click', (e) => {
      const b = e.target.closest('[data-research-dance]');
      if (!b) return;
      showDance(b.dataset.researchDance);
      if (location.hash === '#dances') $('#dances').scrollIntoView();
      else location.hash = 'dances';
      $('#tab-' + b.dataset.researchDance).focus({ preventScroll: true });
    });
  }

  const chart = $('#research-chart');
  if (chart) {
    const metricOptions = {
      correlation: { title: 'Upper-arm correlation', max: 1, before: 'r', after: 'dtwR', digits: 2, unit: '', note: 'Pearson r, higher agreement with the GVHMR reference. Scale 0–1.' },
      mae: { title: 'Mean absolute elevation error', max: 12, before: 'mae', after: 'dtwMae', digits: 1, unit: '°', note: 'Lower MAE indicates closer elevation estimates. Scale 0–12°.' },
      jumps: { title: 'Right-forearm orientation jumps', max: 150, after: 'jumps', digits: 1, unit: '', note: 'Jumps greater than 45° between successive frames, expressed per minute. Scale 0–150/min.' },
      yaw: { title: 'Maximum yaw shift', max: 60, after: 'yaw', digits: 0, unit: '°', note: 'Maximum relative yaw shift in the field-test comparison. Scale 0–60°.' },
    };
    function renderMetric(key) {
      const metric = metricOptions[key];
      $('#research-chart-title').textContent = metric.title;
      $('#research-chart-note').textContent = metric.note;
      $$('#research-metric-switch button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.metric === key)));
      const label = (value) => (key === 'jumps' && Number.isInteger(value) ? value.toFixed(0) : value.toFixed(metric.digits)) + metric.unit;
      chart.innerHTML = (metric.before ? '<p class="research-chart-key"><span><i></i>Before DTW</span><span><i></i>After DTW</span></p>' : '')
        + Object.values(TESTED).map((dance) => {
          const bars = (metric.before ? [dance[metric.before], dance[metric.after]] : [dance[metric.after]]).map((value, i, list) =>
            `<div class="research-chart-bar ${list.length === 2 && i === 0 ? 'before' : 'after'}"><div><span style="width:${100 * value / metric.max}%"></span></div><b>${label(value)}</b></div>`).join('');
          return `<div class="research-chart-row"><strong>${esc(dance.name)}</strong><div>${bars}</div></div>`;
        }).join('');
    }
    $('#research-metric-switch').addEventListener('click', (event) => {
      const button = event.target.closest('[data-metric]'); if (button) renderMetric(button.dataset.metric);
    });
    renderMetric('correlation');
  }
  const figures = [
    ['direction-error.png', 'Median 3D directional error before calibration, after calibration and after DTW'],
    ['tracker-jumps.png', 'Tracker orientation jumps per minute during the three tested recordings'],
    ['local-timing.png', 'Local time shifts between IMU and video after DTW'],
    ['heading-drift.png', 'Relative IMU yaw drift for the three dances over time'],
  ];
  $('#research-gallery').addEventListener('click', (event) => {
    const button = event.target.closest('[data-research-figure]'); if (!button) return;
    const [name, caption] = figures[Number(button.dataset.researchFigure)], file = 'assets/research/' + name;
    const translated = file.replace('.png', '-en.png');
    $('#research-figure-img').src = translated; $('#research-figure-img').alt = caption;
    $('#research-figure-en-link').href = translated;
    $('#research-figure-caption').textContent = caption + '. Labels translated into English; plotted measurements preserved.';
    $('#research-figure-link').href = file;
    $$('#research-gallery [data-research-figure]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
  });

  // ---------- Mentor's rendered VR demonstration ----------
  const productVideo = $('#product-video'), productFallback = $('#product-unavailable');
  if (productVideo) {
    const chapterButtons = $$('#product-demo [data-product-chapter]');
    const restart = $('#product-restart');
    let pendingSeek = null;
    function chapterAt(time) {
      return chapterButtons.filter((button) => time >= Number(button.dataset.time)).at(-1);
    }
    function labelChapter(button) {
      chapterButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      $('#product-chapter-title').textContent = button ? $('b', button).textContent : 'Full product walkthrough';
      $('#product-chapter-caption').textContent = button
        ? 'Mentor-provided render · ' + $('time', button).textContent + ' · English subtitles'
        : 'Mentor-provided render · 2 min 48 s · English subtitles';
    }
    function seekToChapter() {
      if (pendingSeek === null || productVideo.readyState === 0 || productVideo.error) return;
      productVideo.currentTime = pendingSeek;
      pendingSeek = null;
    }
    function playFrom(time, button) {
      if (productVideo.error) return;
      pendingSeek = time;
      labelChapter(button);
      seekToChapter();
      if (matchMedia('(max-width: 1039px)').matches) productVideo.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      productVideo.play().catch(() => { /* The native play control remains available. */ });
    }
    productVideo.addEventListener('loadedmetadata', seekToChapter);
    chapterButtons.forEach((button) => button.addEventListener('click', () => playFrom(Number(button.dataset.time), button)));
    restart.addEventListener('click', () => playFrom(0));
    productVideo.addEventListener('timeupdate', () => labelChapter(chapterAt(productVideo.currentTime)));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) productVideo.pause(); }).observe($('#demo'));
    }
    function showVideoFallback() {
      pendingSeek = null;
      productVideo.hidden = true; productFallback.hidden = false; restart.hidden = true;
      chapterButtons.forEach((button) => { button.disabled = true; });
    }
    productVideo.addEventListener('error', showVideoFallback);
    if (productVideo.error) showVideoFallback();
  }

  // ---------- Peta tubuh interaktif + spesifikasi purwarupa / rancangan ----------
  const PARTS = {
    head: ['VR headset', 'Head', 'A standalone VR headset (Meta Quest 3/3S or Pico 4 Ultra class) tracks the head, so no extra sensor is worn there.'],
    chest: ['Elastic chest strap', 'Chest', 'Worn under the chest like a heart-rate strap. Adjustable, no sewing into the costume, and no magnets near the sensor.'],
    abdomen: ['Elastic strap', 'Abdomen', 'Pairs with the chest sensor by a short cable to measure how the upper body bends and twists.'],
    uarm: ['Arm band', 'Upper arm', 'Shaped like a dancer’s arm ornament (kelat bahu). Pairs with the forearm sensor by a short cable.'],
    farm: ['Bracelet', 'Forearm', 'Catches fast wrist rotation such as ukel. In the earlier Saman and Piring tests, fast forearm motion caused frequent orientation jumps.'],
    thigh: ['Wide leg band', 'Thigh', 'Same design with a longer, wider strap so it stays put in the deep mendhak stance.'],
    shin: ['Leg band', 'Shin', 'Pairs with the thigh sensor to measure knee bend and foot lifts.'],
  };
  const HW = {
    proto: [['Board', 'ESP-based tracker'], ['Sensor', 'MPU-6500: accelerometer + gyroscope (6-axis)'], ['Gyroscope', '±1000 °/s'],
      ['Firmware', 'SlimeVR (open source)'], ['Data rate', '22.1–22.3 samples/s in the 16 Dec test'], ['Wiring', 'Pairs linked by cable; one per pair sends over Wi-Fi'],
      ['Heading', 'No magnetometer in the field-test configuration']],
    design: [['Board', 'ESP32-C3 Super Mini'], ['Sensor', 'GY-85 9-DoF MARG module (3 + 3 + 3 axes)'], ['Accelerometer', '3 axes · ADXL345, up to ±16 g'], ['Gyroscope', '3 axes · ITG-3205, ±2000 °/s'],
      ['Magnetometer', '3 axes · HMC5883L / QMC5883L variant'], ['Fusion', 'Madgwick filter · 100 Hz design target'], ['Power', '1000 mAh flat Li-Po, USB-C charging, OLED status']],
  };
  const map = $('#bodymap');
  if (map) {
    let hw = 'design';
    const kick = $('#part-kicker'), nm = $('#part-name'), tx = $('#part-text'), spec = $('#hw-spec');
    const renderSpec = () => {
      spec.innerHTML = HW[hw].map(([k, v]) => `<li><span>${esc(k)}</span>${esc(v)}</li>`).join('');
      $('#hw-note').textContent = hw === 'design'
        ? 'GY-85 is the device design. The sampling rate and performance of this configuration still require field validation.'
        : 'Configuration used for the 16 December measurements in the research report.';
    };
    function pick(btn) {
      const [wear, name, text] = PARTS[btn.dataset.part];
      $$('.hot', map).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      kick.textContent = wear; nm.textContent = btn.getAttribute('aria-label') || name; tx.textContent = text;
    }
    map.addEventListener('click', (e) => { const b = e.target.closest('.hot'); if (b) pick(b); });
    $('#hw-switch').addEventListener('click', (e) => {
      const b = e.target.closest('[data-hw]'); if (!b) return;
      hw = b.dataset.hw; $$('#hw-switch [data-hw]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderSpec();
    });
    pick($('.hot[aria-pressed="true"]', map) || $('.hot', map)); renderSpec();
  }

  // ---------- Logo mitra (aset lokal) ----------
  const LOGOS = {
    brida: 'assets/mitra/brida.webp',
    stp: 'assets/mitra/stp.webp',
    disdik: 'assets/mitra/disdik.webp',
    isi: 'assets/mitra/isi.webp',
    ekosdance: 'assets/mitra/ekosdance.webp',
    sman1: 'assets/mitra/sman1.webp',
    abbs: 'assets/mitra/abbs.webp',
  };
  $$('.plogo[data-logo]').forEach((el) => {
    const src = LOGOS[el.dataset.logo]; if (!src) return;
    el.innerHTML = `<img src="${esc(src)}" alt="" loading="lazy">`;
  });

  // Reveal content as it enters the viewport. Keep the effect on landing content.
  const landing = $('#landing'), header = $('.topbar');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  if ('IntersectionObserver' in window && !motionPreference.matches) {
    const revealTargets = $$(
      '.hero-copy, .hero-simulation, .section > .wrap > .eyebrow, .section > .wrap:not(.cta-in) > .h2, ' +
      '.section > .wrap > .lead, .dances-note, #dance-tabs, #dance-panel, .how-grid > *, ' +
      '.device-breakdown, .mini-steps > li, .vs > div, #product-demo, .offline-preparation, .rooms-4 > .room, ' +
      '.research-summary, .research-gallery, .results-4 > .result, .partner-grid > .pcard, ' +
      '.pcta, .roadmap-now, .roadmap > .step, .schools > .school, .cta-in', landing);
    const observer = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach(({ target }, index) => {
        observer.unobserve(target);
        target.classList.remove('scroll-await');
        if (motionPreference.matches || target.matches(':focus-within')) return;
        const delay = Math.min(index, 3) * 65;
        target.style.setProperty('--scroll-delay', `${delay}ms`);
        target.classList.add('scroll-arriving');
        window.setTimeout(() => {
          target.classList.remove('scroll-arriving');
          target.style.removeProperty('--scroll-delay');
        }, 580 + delay);
      });
    }, { rootMargin: '0px 0px -24px 0px' });
    const pendingTargets = revealTargets.filter((target) => landing.hidden || target.getBoundingClientRect().top >= innerHeight - 24);
    pendingTargets.forEach((target) => {
      target.classList.add('scroll-await');
      observer.observe(target);
    });
  }

  // Reading progress, current navigation section and back-to-top share a scroll update.
  const top = $('#to-top');
  if (top) {
    // Check the nested dances section before its parent research section.
    const sections = $$('#landing > section, #results #dances').reverse();
    const sectionLinks = new Map($$('#site-nav a[href^="#"]').map((link) => [link.hash.slice(1), link]));
    const hero = $('#start');
    let ticking = false;
    let activeLink;
    const upd = () => {
      ticking = false;
      const onLanding = !landing.hidden;
      const pastHero = !onLanding || hero.getBoundingClientRect().bottom <= 96;
      const maxScroll = document.documentElement.scrollHeight - innerHeight;
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
      const readingLine = header.offsetHeight + Math.min(innerHeight * .22, 180);
      const current = onLanding && sections.find((section) => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= readingLine && bounds.bottom > readingLine;
      });
      const nextLink = current ? sectionLinks.get(current.id) : undefined;
      if (activeLink !== nextLink) {
        activeLink?.removeAttribute('aria-current');
        nextLink?.setAttribute('aria-current', 'location');
        activeLink = nextLink || undefined;
      }
      header.classList.toggle('has-scroll-progress', onLanding);
      header.style.setProperty('--page-scroll-progress', progress.toFixed(4));
      top.classList.toggle('is-on', scrollY > 700 && pastHero);
    };
    function scheduleUpdate() {
      if (!ticking) { ticking = true; requestAnimationFrame(upd); }
    }
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('hashchange', scheduleUpdate);
    if ('ResizeObserver' in window) new ResizeObserver(scheduleUpdate).observe(landing);
    top.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      const target = $('#landing').hidden ? $('#app-title') : $('.brand');
      if (target) { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
    });
    upd();
  }

  // ---------- Feed video contoh tari ----------
  const feed = $('#reels-feed'); if (!feed) return;
  const prev = $('#reels-prev'), next = $('#reels-next');
  let items = [], filter = 'all';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => ents.forEach((en) => {
    const v = en.target.querySelector('video'); if (!v) return;
    if (en.isIntersecting && en.intersectionRatio > 0.6) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); }
    else v.pause();
  }), { root: feed, threshold: [0, 0.6, 1] }) : null;

  function currentReel() { return Math.round(feed.scrollTop / (feed.clientHeight || 1)); }
  function updateReelNav() {
    const index = currentReel(), count = feed.querySelectorAll('.reel').length;
    prev.disabled = index <= 0;
    next.disabled = index >= count - 1;
  }
  function browseReel(direction) {
    const count = feed.querySelectorAll('.reel').length;
    const index = Math.max(0, Math.min(count - 1, currentReel() + direction));
    feed.scrollTo({ top: index * feed.clientHeight, behavior: reduce ? 'auto' : 'smooth' });
  }
  prev.addEventListener('click', () => browseReel(-1));
  next.addEventListener('click', () => browseReel(1));
  feed.addEventListener('scroll', updateReelNav, { passive: true });

  function render() {
    const list = items.filter((r) => filter === 'all' || (filter === 'jawa' ? !r.ds : r.ds === filter));
    if (io) io.disconnect();
    feed.innerHTML = list.map((r, i) => `<article class="reel" aria-label="${esc(r.title)}">
      <video muted loop playsinline preload="none" poster="assets/reels/${esc(r.file)}.jpg" data-src="assets/reels/${esc(r.file)}.mp4"></video>
      <div class="reel-info">
        <p class="reel-count">${i + 1} / ${list.length}</p>
        <h3>${esc(r.title)}</h3><p class="reel-region">${esc(r.region)}</p><p class="reel-note">${esc(r.note)}</p>
        <div class="reel-acts">
          ${r.ds ? `<button type="button" class="btn btn-gold btn-sm" data-practice="${esc(r.ds)}" data-move="${esc(r.move)}">Practise this move</button>` : `<a class="btn btn-gold btn-sm" href="#arsip">See it in the Archive</a>`}
          <button type="button" class="btn btn-line btn-sm" data-hist="${r.ds ? 'bali-dasar' : esc(r.id)}">History</button>
        </div>
      </div></article>`).join('');
    feed.scrollTop = 0;
    if (io) $$('.reel', feed).forEach((el) => io.observe(el));
    else $$('video', feed).forEach((v) => { v.src = v.dataset.src; });
    updateReelNav();
  }
  feed.addEventListener('click', (e) => {
    const p = e.target.closest('[data-practice]');
    if (p) { window.dispatchEvent(new CustomEvent('nara:practice', { detail: { ds: p.dataset.practice, move: p.dataset.move } })); return; }
    const h = e.target.closest('[data-hist]'); if (h) { openHistory(h.dataset.hist); return; }
    const v = e.target.closest('.reel') && e.target.closest('.reel').querySelector('video');
    if (v && !e.target.closest('.reel-info')) { if (v.paused) v.play().catch(() => {}); else v.pause(); }
  });
  $$('[data-reels]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.reels; $$('[data-reels]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render();
  }));
  const wrap = $('#reels-wrap');
  // layar penuh: pindahkan feed ke <body> agar berada di atas bilah atas (latar batik membuat konteks tumpuk sendiri)
  const home = document.createComment('reels'); wrap.parentNode.insertBefore(home, wrap);
  $('#reels-full').addEventListener('click', () => {
    const index = currentReel();
    document.body.appendChild(wrap); wrap.classList.add('is-full'); document.body.classList.add('no-scroll');
    feed.scrollTop = index * feed.clientHeight; updateReelNav(); $('#reels-exit').focus();
  });
  $('#reels-exit').addEventListener('click', () => {
    const index = currentReel();
    wrap.classList.remove('is-full'); home.parentNode.insertBefore(wrap, home.nextSibling); document.body.classList.remove('no-scroll');
    feed.scrollTop = index * feed.clientHeight; updateReelNav(); $('#reels-full').focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.classList.contains('is-full')) $('#reels-exit').click();
    if ((!wrap.classList.contains('is-full') && e.target !== feed) || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault(); browseReel(e.key === 'ArrowDown' ? 1 : -1);
  });
  // Video dimuat saat bagian "Try it" mendekati layar, supaya beranda tidak berat di awal.
  let reelsLoaded = false;
  const loadReels = () => {
    if (reelsLoaded) return; reelsLoaded = true;
    fetch('assets/reels/reels.json').then((r) => r.json()).then((j) => { items = j; render(); })
      .catch(() => { feed.innerHTML = '<p class="reel-empty">The example videos could not be loaded. Reload the page to try again.</p>'; });
  };
  if ('IntersectionObserver' in window) {
    const near = new IntersectionObserver((ents) => { if (ents.some((x) => x.isIntersecting)) { near.disconnect(); loadReels(); } }, { rootMargin: '600px 0px' });
    near.observe(wrap);
  } else loadReels();
})();
