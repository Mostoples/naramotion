/* NaraMotion · tampilan terurai interaktif modul sensor (sama dengan adegan "Perangkat" di video produk).
   Model: assets/device/tracker-module.glb dari tools/build_device_breakdown.py. Satuan meter, Y ke atas. */
import * as THREE from './vendor/three.module.min.js';

const PARTS = [ // urutan atas ke bawah, dy = jarak urai (mm) sama dengan video
  { id: 'lid', name: 'Lid', dy: 92, text: 'Flat 3D-printed lid, 2 mm thick, fixed over the diffuser.' },
  { id: 'diffuser', name: '2 mm acrylic diffuser', dy: 76, text: 'Laser-cut 2 mm acrylic that spreads the LED light evenly. Four Ø2.4 mm holes line up with the screw corners.' },
  { id: 'led', name: 'Gold LED strip', dy: 62, text: 'Lights the module in gold through the diffuser.' },
  { id: 'mcu', name: 'Wi-Fi microcontroller', dy: 44, text: 'Reads the motion sensors and sends orientation data over Wi-Fi.' },
  { id: 'imu', name: 'IMU motion sensor', dy: 34, text: 'Measures acceleration and rotation. The field test used an MPU-6500 (6-axis); the design uses a GY-85 (9-axis).' },
  { id: 'battery', name: 'Li-ion battery', dy: 22, text: 'Powers the arm module and the wrist module connected to it.' },
  { id: 'casing', name: '3D-printed casing', dy: 0, text: 'Black printed casing, 24 mm tall, holding the battery and boards.' },
  { id: 'clamp', name: 'Strap clamp', dy: -22, text: 'Clamps a 36 × 2 mm strap flat between ridged plates, so the strap can be opened and straightened.' },
  { id: 'screws', name: 'M2 screws', dy: -38, text: 'Four M2 screws fix the clamp plate to the casing from below.' },
  { id: 'wrist', name: 'Wrist module', dy: 0, text: 'A second IMU and LED strip in a 59.6 × 33.6 mm housing, wired to the arm module.' },
  { id: 'cable', name: 'Cable', dy: 0, text: 'Connects the wrist module to the arm module.' },
];
const LABELED = ['lid', 'diffuser', 'led', 'mcu', 'imu', 'battery', 'casing', 'clamp']; // kolom label kiri seperti di video
const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initDeviceBreakdown() {
  const root = $('#device-breakdown'); if (!root) return;
  const stage = $('#db-stage'), canvas = $('#db-canvas'), labels = $('#db-labels'), lines = $('#db-lines');
  const slider = $('#db-explode'), toggle = $('#db-toggle'), list = $('#db-parts'), detail = $('#db-detail'), status = $('#db-status');
  let started = false;

  list.innerHTML = PARTS.map((p) => `<li><button type="button" data-part="${p.id}" aria-pressed="false">${p.name}</button></li>`).join('');
  labels.innerHTML = LABELED.map((id) => `<span data-label="${id}">${PARTS.find((p) => p.id === id).name}</span>`).join('');
  labels.insertAdjacentHTML('beforeend', '<span data-label="wrist" class="db-label-wrist">Wrist module<small>IMU + LED, wired to the arm module</small></span>');

  const start = () => {
    if (started) return; started = true;
    boot().catch((e) => { console.error(e); status.textContent = '3D view unavailable in this browser.'; });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '300px' });
    io.observe(root);
  } else start();

  async function boot() {
    const [{ GLTFLoader }, { RoomEnvironment }] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js'),
    ]);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xfff1df, 2.2); key.position.set(0.3, 0.5, 0.4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffb36b, 1.4); rim.position.set(-0.4, 0.25, -0.35); scene.add(rim);

    const gltf = await new GLTFLoader().loadAsync(new URL('../assets/device/tracker-module.glb', import.meta.url).href);
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model), center = box.getCenter(new THREE.Vector3());
    model.position.sub(center);
    const pivot = new THREE.Group(); pivot.add(model); scene.add(pivot);

    const nodes = {};
    model.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.userData.baseEmissive = o.material.emissive.clone();
        o.userData.baseOpacity = o.material.opacity;
      }
    });
    for (const p of PARTS) {
      const n = model.getObjectByName(p.id); if (!n) continue;
      n.userData.part = p.id; n.userData.y0 = n.position.y;
      nodes[p.id] = n;
    }
    const partOf = (o) => { while (o && !o.userData.part) o = o.parent; return o?.userData.part; };

    const camera = new THREE.PerspectiveCamera(32, 1, 0.005, 2);
    let yaw = -0.5, pitch = 0.32, explode = 0, target = 0, selected = null, hovered = null, dirty = true, auto = true;
    const camDist = () => (stage.clientWidth < 600 ? 0.4 : 0.3);

    function resize() {
      const w = stage.clientWidth, h = stage.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      lines.setAttribute('viewBox', `0 0 ${w} ${h}`); dirty = true;
    }
    new ResizeObserver(resize).observe(stage); resize();

    function setExplode(v, animate) {
      target = Math.max(0, Math.min(1, v));
      if (!animate || reduce) explode = target;
      slider.value = Math.round(target * 100);
      toggle.textContent = target > 0.5 ? 'Put together' : 'Take apart';
      toggle.setAttribute('aria-pressed', String(target > 0.5));
      dirty = true;
    }
    function select(id) {
      selected = id === selected ? null : id;
      list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === selected)));
      const p = PARTS.find((x) => x.id === selected);
      detail.innerHTML = p ? `<h4>${p.name}</h4><p>${p.text}</p>` : '<p class="fine">Select a part in the model or in this list.</p>';
      if (selected && PARTS.find((x) => x.id === selected).dy && target < 0.5) setExplode(1, true);
      dirty = true;
    }
    select(null);

    function shade() {
      const focus = hovered || selected;
      model.traverse((o) => {
        if (!o.isMesh) return;
        const id = partOf(o), m = o.material, on = !focus || id === focus;
        m.transparent = !on || o.userData.baseOpacity < 1;
        m.opacity = on ? o.userData.baseOpacity : 0.16;
        m.depthWrite = on && o.userData.baseOpacity >= 1;
        m.emissive.copy(o.userData.baseEmissive);
        if (focus && id === focus && o.userData.baseEmissive.getHex() === 0) m.emissive.setHex(0x3a2410);
      });
    }

    const v = new THREE.Vector3();
    function project(id) {
      const n = nodes[id]; if (!n) return null;
      new THREE.Box3().setFromObject(n).getCenter(v);
      if (id === 'wrist') v.y = new THREE.Box3().setFromObject(n).max.y;
      v.project(camera);
      return [(v.x + 1) / 2 * stage.clientWidth, (1 - v.y) / 2 * stage.clientHeight];
    }
    function placeLabels() {
      const show = explode > 0.55 && stage.clientWidth >= 640;
      labels.classList.toggle('is-on', show);
      if (!show) { lines.innerHTML = ''; return; }
      const h = stage.clientHeight, top = h * 0.1, step = (h * 0.78) / (LABELED.length - 1);
      let svg = '';
      LABELED.forEach((id, i) => {
        const el = labels.querySelector(`[data-label="${id}"]`), pt = project(id); if (!pt) return;
        const ly = top + i * step, lx = 16 + el.offsetWidth;
        el.style.transform = `translate(16px, ${ly - el.offsetHeight / 2}px)`;
        el.classList.toggle('is-active', id === (hovered || selected));
        svg += `<polyline points="${lx},${ly} ${lx + 18},${ly} ${pt[0]},${pt[1]}"/><circle cx="${pt[0]}" cy="${pt[1]}" r="3"/>`;
      });
      const w = labels.querySelector('[data-label="wrist"]'), pt = project('wrist');
      if (pt) {
        const lx = Math.min(stage.clientWidth - w.offsetWidth - 12, pt[0] + 40), ly = Math.max(12, pt[1] - 70);
        w.style.transform = `translate(${lx}px, ${ly}px)`;
        w.classList.toggle('is-active', (hovered || selected) === 'wrist');
        svg += `<polyline points="${lx},${ly + w.offsetHeight} ${pt[0]},${pt[1]}"/><circle cx="${pt[0]}" cy="${pt[1]}" r="3"/>`;
      }
      lines.innerHTML = svg;
    }

    function frame() {
      requestAnimationFrame(frame);
      if (!root.isConnected) return;
      if (auto && !reduce && !drag) { yaw += 0.0016; dirty = true; }
      if (Math.abs(explode - target) > 0.001) { explode += (target - explode) * 0.08; dirty = true; } else explode = target;
      if (!dirty) return;
      dirty = false;
      const e = explode * explode * (3 - 2 * explode); // halus di awal dan akhir
      for (const p of PARTS) if (nodes[p.id]) nodes[p.id].position.y = nodes[p.id].userData.y0 + p.dy * 0.001 * e;
      pivot.position.y = -0.012 * e;
      const d = camDist() + 0.07 * e;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
      camera.lookAt(0, 0.004 + 0.012 * e, 0);
      shade();
      renderer.render(scene, camera);
      placeLabels();
    }

    // ---- interaksi: seret untuk memutar, klik untuk memilih
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let drag = null, moved = 0;
    const pick = (e) => {
      const r = canvas.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObject(model, true).find((h) => h.object.material.opacity > 0.5 || !(hovered || selected));
      return hit ? partOf(hit.object) : null;
    };
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; auto = false; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
        yaw -= dx * 0.008; pitch = Math.max(-0.2, Math.min(1.2, pitch + dy * 0.006));
        drag = { x: e.clientX, y: e.clientY }; dirty = true; return;
      }
      if (e.pointerType === 'mouse') { const id = pick(e); if (id !== hovered) { hovered = id; canvas.style.cursor = id ? 'pointer' : 'grab'; dirty = true; } }
    });
    canvas.addEventListener('pointerup', (e) => { if (drag && moved < 6) select(pick(e)); drag = null; });
    canvas.addEventListener('pointerleave', () => { if (hovered) { hovered = null; dirty = true; } });
    canvas.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
      if (!k) return;
      e.preventDefault(); auto = false; yaw += k[0]; pitch = Math.max(-0.2, Math.min(1.2, pitch + k[1])); dirty = true;
    });
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (b) select(b.dataset.part); });
    list.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-part]'); hovered = b ? b.dataset.part : null; dirty = true; });
    list.addEventListener('pointerleave', () => { hovered = null; dirty = true; });
    slider.addEventListener('input', () => { setExplode(slider.value / 100, false); });
    toggle.addEventListener('click', () => setExplode(target > 0.5 ? 0 : 1, true));

    status.hidden = true;
    frame();
    // urai otomatis sekali saat pertama terlihat, seperti di video
    setTimeout(() => setExplode(1, true), reduce ? 0 : 700);
  }
}
