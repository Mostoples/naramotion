import * as THREE from './vendor/three.module.min.js';
import { DANCES, dancerPose, loadClientAvatar, hasClientMotion } from './dance-motion.mjs?v=20261222-c';
import { buildDancer, loadAnatomy, lightStage, makePlatform } from './dancer-model.mjs?v=20261222-c';

// Video-derived dance references, with the illustrative joint preview as fallback.
const TAU = Math.PI * 2;
const SAMAN_SPACING = 0.77;
const $ = (selector) => document.querySelector(selector);

function create3D(canvas, anatomy) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) throw new Error('WebGL 2 is unavailable.');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x140d09, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
  lightStage(scene, renderer, matchMedia('(max-width: 600px)').matches ? 512 : 1024);
  const platform = makePlatform(); scene.add(platform);

  const characters = {};
  function getCharacters(id) {
    const client = hasClientMotion(id);
    if (characters[id]?.client === client) return characters[id].dancers;
    characters[id]?.dancers.forEach((dancer) => scene.remove(dancer.group));
    const count = id === 'saman' ? 3 : 1;
    const dancers = Array.from({ length: count }, (_, i) => {
      const dancer = buildDancer(id, anatomy, count > 1 ? i - 1 : 0);
      if (count > 1) dancer.group.position.x = (i - 1) * SAMAN_SPACING;
      dancer.group.visible = false; scene.add(dancer.group); return dancer;
    });
    characters[id] = { client, dancers };
    return dancers;
  }
  const resize = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (width && height) { renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); }
  };
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas); resize();

  return {
    canvas,
    draw(id, time, yaw, elevation, showMarkers) {
      const config = DANCES[id], pose = dancerPose(id, time);
      canvas.dataset.avatarSource = pose.clientFrame ? 'client' : 'illustrative';
      getCharacters(id);
      const platformSize = id === 'saman' ? 1.15 : id === 'piring' ? 0.88 : 0.76;
      platform.scale.set(platformSize, 1, platformSize);
      for (const [key, { dancers }] of Object.entries(characters)) {
        dancers.forEach((dancer, index) => {
          dancer.group.visible = key === id;
          if (key === id) {
            const motion = id === 'saman' && index !== 1
              ? dancerPose(id, time + (index - 1) * 0.024 * Math.sin(TAU * time / config.duration)) : pose;
            dancer.update(motion, showMarkers);
          }
        });
      }
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const compact = canvas.clientWidth <= 480;
      const center = config.targetY + (compact ? 0.10 : 0);
      const distance = Math.max(config.viewHeight * (compact ? 1.12 : 1) / (2 * tan), config.viewWidth / (2 * tan * camera.aspect)) * 1.06;
      const horizontal = distance * Math.cos(elevation);
      camera.position.set(Math.sin(yaw) * horizontal, center + distance * Math.sin(elevation), Math.cos(yaw) * horizontal);
      camera.lookAt(0, center, 0); renderer.render(scene, camera);
    },
  };
}

// Preserve a usable joint preview even on computers where WebGL is disabled.
function createJointPreview(oldCanvas) {
  const canvas = oldCanvas.cloneNode(false); oldCanvas.replaceWith(canvas);
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const palette = { bone: color('--gold'), boneHi: color('--gold-pale'), glow: color('--gold'),
    ring: color('--gold-deep'), text: color('--muted'), node: color('--gold-pale'), ink: color('--ink'), sampur: 'transparent' };
  const stage = new window.NaraMotion.Stage(canvas, { palette, yaw: 0.23 });
  const keys = ['pelvis', 'spine', 'chest', 'neck', 'head', 'nose', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'handL', 'handR', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR', 'thighL', 'thighR', 'shinL', 'shinR'];
  return { canvas, draw(id, time, yaw, elevation, showMarkers) {
    const pose = dancerPose(id, time);
    const J = Object.fromEntries(keys.map((key) => [key, pose[key].toArray()]));
    stage.opt.centerY = DANCES[id].targetY;
    stage.opt.viewHeight = DANCES[id].viewHeight;
    stage.yaw = yaw; stage.pitch = elevation;
    stage.draw(J, { nodes: showMarkers, width: 2.8 });
  } };
}

const panel = $('#hero-simulation');
const danceButtons = [...panel.querySelectorAll('[data-hero-dance]')];
const name = $('#hero-dance'), region = $('#hero-region'), description = $('#hero-motion-description');
const play = $('#hero-play'), speed = $('#hero-speed'), markers = $('#hero-markers');
const auto = $('#hero-auto'), progress = $('#hero-progress'), elapsed = $('#hero-time'), results = $('#hero-results');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let selected = 'pendet', time = 0, playing = !reduced, showMarkers = false, seeking = false;
let yaw = 0.14, elevation = 0.12, active = false, frame = 0, last = 0, view, initialising = false;
let avatarPending = false, selectionVersion = 0;
const cycle = Object.keys(DANCES);
auto.checked = !reduced;

function updateProgress() {
  const duration = DANCES[selected].duration;
  progress.value = (time / duration * 100).toFixed(1);
  elapsed.textContent = `${Math.floor(time)} / ${duration.toFixed(duration % 1 ? 1 : 0)} s`;
  progress.setAttribute('aria-valuetext', `${time.toFixed(1)} of ${duration} seconds`);
}

function draw() {
  if (view && !avatarPending) view.draw(selected, time, yaw, elevation, showMarkers);
}

function prepareSelectedDance() {
  if (!view) return;
  const id = selected, version = ++selectionVersion;
  function finish() {
    if (version !== selectionVersion) return;
    avatarPending = false;
    panel.removeAttribute('aria-busy');
    $('#hero-motion-source').textContent = hasClientMotion(id)
      ? `Video-derived motion · ${id === 'pendet' ? 'field footage' : 'estimated hand articulation'}` : 'Illustrative choreography';
    draw();
  }
  if (hasClientMotion(id)) { finish(); return; }
  avatarPending = true;
  panel.setAttribute('aria-busy', 'true');
  $('#hero-motion-source').textContent = `Loading ${DANCES[id].name} avatar…`;
  loadClientAvatar(id).then(finish);
}

function selectDance(id, manual = false) {
  selected = id; time = 0;
  if (manual) auto.checked = false;
  const dance = DANCES[id];
  name.textContent = dance.name; region.textContent = dance.region; description.textContent = dance.description;
  danceButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.heroDance === id)));
  results.textContent = `View ${dance.name} test →`;
  updateProgress(); prepareSelectedDance();
}

function updatePlayback() {
  play.textContent = playing ? 'Pause' : 'Play';
  play.setAttribute('aria-label', playing ? 'Pause simulation' : 'Play simulation');
}

function tick(now) {
  frame = 0;
  const delta = last ? Math.min(0.25, (now - last) / 1000) : 0; last = now;
  if (playing && active && !seeking && !avatarPending) {
    time += delta * Number(speed.value);
    const duration = DANCES[selected].duration;
    if (time >= duration) {
      if (auto.checked) selectDance(cycle[(cycle.indexOf(selected) + 1) % cycle.length]);
      else time %= duration;
    }
    updateProgress(); draw();
  }
  if (playing && active) frame = requestAnimationFrame(tick);
}

function schedule() {
  if (playing && active && !document.hidden && !frame) { last = 0; frame = requestAnimationFrame(tick); }
  else if ((!playing || !active) && frame) { cancelAnimationFrame(frame); frame = 0; last = 0; }
}

function rotate(horizontal, vertical = 0) {
  yaw += horizontal;
  elevation = THREE.MathUtils.clamp(elevation + vertical, 0.04, 0.62);
  draw();
}

function resetView() { yaw = 0.14; elevation = 0.12; draw(); }

function setupCanvas(canvas) {
  let pointer = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    rotate((event.clientX - pointer.x) * 0.013, (event.clientY - pointer.y) * 0.008);
    pointer.x = event.clientX; pointer.y = event.clientY;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => canvas.addEventListener(type, () => { pointer = null; }));
  canvas.addEventListener('keydown', (event) => {
    switch (event.key) {
      case 'ArrowLeft': rotate(-0.20); break;
      case 'ArrowRight': rotate(0.20); break;
      case 'ArrowUp': rotate(0, 0.08); break;
      case 'ArrowDown': rotate(0, -0.08); break;
      case 'Home': resetView(); break;
      default: return;
    }
    event.preventDefault();
  });
  new ResizeObserver(draw).observe(canvas);
}

async function initialise() {
  if (view || initialising) return;
  initialising = true;
  avatarPending = true;
  panel.setAttribute('aria-busy', 'true');
  $('#hero-motion-source').textContent = `Loading ${DANCES[selected].name} avatar…`;
  const [anatomy] = await Promise.all([loadAnatomy(), loadClientAvatar(selected)]);
  try { view = create3D($('#hero-canvas'), anatomy); }
  catch (error) {
    console.warn('NaraMotion hero: using the simplified joint preview.', error);
    view = createJointPreview($('#hero-canvas'));
    $('#hero-render-mode').textContent = 'Joint view';
  }
  initialising = false;
  setupCanvas(view.canvas); prepareSelectedDance();
  panel.dataset.ready = 'true';
}

danceButtons.forEach((button) => button.addEventListener('click', () => selectDance(button.dataset.heroDance, true)));
play.addEventListener('click', () => { playing = !playing; updatePlayback(); schedule(); });
markers.addEventListener('click', () => { showMarkers = !showMarkers; markers.setAttribute('aria-pressed', String(showMarkers)); draw(); });
$('#hero-reset').addEventListener('click', resetView);
$('#hero-turn-left').addEventListener('click', () => rotate(-0.32));
$('#hero-turn-right').addEventListener('click', () => rotate(0.32));
const full = $('#hero-fullscreen');
if (panel.requestFullscreen && document.fullscreenEnabled) {
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === panel) await document.exitFullscreen();
      else await panel.requestFullscreen();
    } catch (error) { console.warn('NaraMotion: unable to change full-screen mode.', error); }
  });
  document.addEventListener('fullscreenchange', () => {
    const expanded = document.fullscreenElement === panel;
    full.textContent = expanded ? 'Exit full screen' : 'Full screen';
    full.setAttribute('aria-pressed', String(expanded));
    draw();
  });
} else full.hidden = true;
progress.addEventListener('pointerdown', () => { seeking = true; });
window.addEventListener('pointerup', () => { seeking = false; });
window.addEventListener('pointercancel', () => { seeking = false; });
progress.addEventListener('input', () => { time = Number(progress.value) / 100 * DANCES[selected].duration; updateProgress(); draw(); });
results.addEventListener('click', () => {
  const tab = document.getElementById(`tab-${selected}`);
  if (tab) { tab.click(); tab.focus({ preventScroll: true }); }
});
$('#dance-panel').addEventListener('click', (event) => {
  const link = event.target.closest('[data-hero-preview]');
  if (link) selectDance(link.dataset.heroPreview, true);
});
panel.addEventListener('pointerdown', () => {
  if (!view) initialise();
}, { once: true });

selectDance(selected); updatePlayback();
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (active) initialise();
    schedule();
  }, { threshold: 0.08 }).observe($('#hero-viewport'));
} else { active = true; initialise(); schedule(); }

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; }
  else schedule();
});
