import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const exhibits = [
  {
    id: 'semar', title: 'Semar', kind: 'Wayang golek · Digital 3D model', file: 'assets/arena/semar.glb',
    description: 'Wayang uses puppetry, music and narration to tell stories. Wayang golek uses carved wooden figures with movable parts.',
    context: 'Explore this digital interpretation of Semar, including the costume, carved face and articulated arms.',
    reference: 'https://ich.unesco.org/en/RL/wayang-00063', credit: '“Semar Wayang Golek” by dimzxrecon',
    source: 'https://sketchfab.com/3d-models/semar-wayang-golek-0055a5940bda44688411e01dd913002c', angle: [12, 12],
  }, {
    id: 'gamelan', title: 'Gamelan', kind: 'Music · Digital 3D model', file: 'assets/arena/gamelan.glb',
    description: 'Gamelan is an Indonesian ensemble tradition with tuned instruments such as gongs and metallophones. Its music accompanies performances, rituals and community events.',
    context: 'Rotate the ensemble to see how the instruments are arranged, then visit Dance Arena to hear a gamelan recording with the dancer.',
    reference: 'https://ich.unesco.org/en/RL/gamelan-01607', credit: '“GAMELAN JAWA” by eventdesignws',
    source: 'https://sketchfab.com/3d-models/gamelan-jawa-83197ae063ec4447910d5c46c5270eaf', angle: [35, 32],
  }, {
    id: 'borobudur', title: 'Borobudur', kind: 'Heritage architecture · Digital 3D model', file: 'assets/arena/borobudur.glb',
    description: 'Built in Central Java in the eighth and ninth centuries, Borobudur is a Buddhist monument whose upper terraces contain openwork stupas.',
    context: 'Inspect the architectural details of this digital model. A Borobudur-inspired setting is also available in Dance Arena.',
    reference: 'https://whc.unesco.org/en/list/592/', credit: '“Borobudur temple” by giga',
    source: 'https://sketchfab.com/3d-models/borobudur-temple-84525b2dc4094057ab33e026eb961371', angle: [35, 24],
  }, {
    id: 'joglo', title: 'Joglo', kind: 'Traditional architecture · Digital 3D model', file: 'assets/arena/joglo.glb',
    description: 'This model represents a Javanese joglo building, with a distinctive roof and open pendapa beneath it.',
    context: 'Observe the roof structure and supporting columns. The model also provides a performance space in Dance Arena.',
    credit: '“Rumah Joglo Jawa” by mokhammadsoni',
    source: 'https://sketchfab.com/3d-models/rumah-joglo-jawa-285d403781454614b04e97b64454ff73', angle: [35, 24],
  }, {
    id: 'trowulan', title: 'Trowulan gate', kind: 'Heritage architecture · Digital 3D model', file: 'assets/arena/trowulan.glb?v=20261222-b',
    description: 'A digital interpretation of a Majapahit-style red-brick gateway in Trowulan, East Java.',
    context: 'Look closely at the layered brickwork and opening. The brick material colours have been adapted to show warm terracotta. The same model forms an outdoor performance backdrop in Dance Arena.',
    credit: '“Gerbang Trowulan Majapahit” by aan.javanese32',
    source: 'https://sketchfab.com/3d-models/gerbang-trowulan-majapahit-kotaraja-gates-98393d8a51d84c0f912f2b2e99a32aed', angle: [22, 15],
  }, {
    id: 'batik', title: 'Kawung', kind: 'Batik · Digital motif illustration',
    description: 'Indonesian batik is a textile tradition in which wax is applied to fabric to control where dye can penetrate. Historic patterns carry cultural meanings.',
    context: 'This is the stylised four-lobed kawung motif used in NaraMotion’s visual identity.',
    reference: 'https://ich.unesco.org/en/RL/batik-indonesian-00170', credit: 'NaraMotion digital motif illustration',
  },
];

const $ = (id) => document.getElementById(id);
const viewer = $('museum-viewer');
const canvas = $('museum-canvas');
const status = $('museum-status');
const orbitButton = $('museum-orbit');
const viewerButtons = [$('museum-reset'), $('museum-zoom-in'), $('museum-zoom-out'), orbitButton];
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
const platform = new THREE.Group();
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.05, 0.17, 64), new THREE.MeshStandardMaterial({ color: 0x302116, roughness: 0.82, metalness: 0.18 }));
pedestal.position.y = -0.085;
pedestal.receiveShadow = true;
const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.011, 10, 64), new THREE.MeshStandardMaterial({ color: 0xb38850, metalness: 0.8, roughness: 0.42 }));
rim.rotation.x = Math.PI / 2;
rim.position.y = -0.025;
platform.add(pedestal, rim);
platform.visible = false;
scene.add(platform, new THREE.HemisphereLight(0xfff1da, 0x6d4734, 1.15));
const key = new THREE.DirectionalLight(0xffe2b5, 2.3);
key.position.set(3, 6, 5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -4, right: 4, bottom: -4, top: 4, near: 0.5, far: 15 });
key.shadow.normalBias = 0.025;
scene.add(key);
const fill = new THREE.DirectionalLight(0xd3e1fb, 1.05);
fill.position.set(-4, 3, -3);
scene.add(fill);

let renderer, controls, currentModel, current = 0, selection = 0;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = new RoomEnvironment();
  scene.environment = pmrem.fromScene(environment, 0.04).texture;
  environment.dispose();
  pmrem.dispose();
  controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(viewer);
  resize();
} catch (error) {
  console.warn('Museum 3D viewer could not start', error.message);
  renderer = null;
  controls = null;
}

function render() {
  if (renderer && !canvas.hidden && !document.hidden) renderer.render(scene, camera);
}
function resize() {
  if (!renderer) return;
  const { width, height } = viewer.getBoundingClientRect();
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(height, 1);
  camera.updateProjectionMatrix();
  render();
}
function enableViewer(enabled) {
  for (const button of viewerButtons) button.disabled = !enabled;
  if (controls) controls.enabled = enabled;
}
function setOrbit(enabled) {
  if (!controls) return;
  controls.autoRotate = enabled;
  orbitButton.setAttribute('aria-pressed', String(enabled));
  renderer.setAnimationLoop(enabled ? () => { if (!document.hidden) controls.update(); } : null);
}

function loadModel(exhibit) {
  if (!models.has(exhibit.id)) {
    models.set(exhibit.id, loader.loadAsync(exhibit.file).then(({ scene: model }) => {
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 3.1 / Math.max(size.x, size.y, size.z);
      const group = new THREE.Group();
      group.scale.setScalar(scale);
      group.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      group.add(model);
      model.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
      return { group, size: size.multiplyScalar(scale) };
    }).catch((error) => { models.delete(exhibit.id); throw error; }));
  }
  return models.get(exhibit.id);
}

function resetView() {
  if (!controls || !currentModel) return;
  const { size } = currentModel;
  const [azimuth, elevation] = exhibits[current].angle.map(THREE.MathUtils.degToRad);
  const radius = Math.max(0.6, size.length() * 0.5);
  const field = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, camera.aspect));
  const distance = radius * 1.16 / Math.sin(field);
  controls.target.set(0, size.y * 0.47, 0);
  controls.minDistance = radius * 0.95;
  controls.maxDistance = distance * 1.8;
  camera.position.copy(controls.target).add(new THREE.Vector3(
    Math.sin(azimuth) * Math.cos(elevation) * distance,
    Math.sin(elevation) * distance,
    Math.cos(azimuth) * Math.cos(elevation) * distance,
  ));
  controls.update();
  render();
}

function updateDescription(exhibit) {
  $('museum-kind').textContent = exhibit.kind;
  $('museum-title').textContent = exhibit.title;
  $('museum-description').textContent = exhibit.description;
  $('museum-context').textContent = exhibit.context;
  const reference = $('museum-source');
  reference.hidden = !exhibit.reference;
  if (exhibit.reference) reference.href = exhibit.reference;
  const credit = $('museum-credit');
  credit.replaceChildren();
  if (exhibit.source) {
    const link = document.createElement('a');
    link.href = exhibit.source;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = exhibit.credit;
    credit.append('3D model: ', link, ' · ', Object.assign(document.createElement('a'), { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener', textContent: 'CC BY 4.0' }));
  } else credit.textContent = exhibit.credit;
}

async function selectExhibit(index) {
  current = (index + exhibits.length) % exhibits.length;
  const exhibit = exhibits[current];
  const request = ++selection;
  viewer.dataset.exhibit = exhibit.id;
  viewer.dataset.ready = 'false';
  for (const button of $('museum-objects').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.exhibit === exhibit.id));
  updateDescription(exhibit);
  setOrbit(false);
  enableViewer(false);
  if (currentModel) scene.remove(currentModel.group);
  currentModel = null;
  platform.visible = false;
  const is3D = !!exhibit.file;
  canvas.hidden = !is3D;
  $('museum-batik').hidden = is3D;
  $('museum-help').textContent = is3D ? 'Drag to rotate, scroll or pinch to zoom. Keyboard arrows rotate, Home resets.' : 'Digital pattern illustration from NaraMotion.';
  if (!is3D) {
    status.hidden = true;
    viewer.dataset.ready = 'true';
    return;
  }
  canvas.setAttribute('aria-label', `Interactive 3D model of ${exhibit.title}`);
  status.hidden = false;
  if (!renderer) {
    status.textContent = '3D preview needs WebGL. The exhibit information is available here.';
    return;
  }
  status.textContent = `Loading ${exhibit.title}…`;
  render();
  try {
    const model = await loadModel(exhibit);
    if (request !== selection) return;
    currentModel = model;
    scene.add(model.group);
    const baseRadius = Math.max(0.48, Math.hypot(model.size.x, model.size.z) * 0.5 + 0.12);
    platform.scale.set(baseRadius, 1, baseRadius);
    platform.visible = true;
    resetView();
    enableViewer(true);
    status.hidden = true;
    viewer.dataset.ready = 'true';
  } catch (error) {
    if (request !== selection) return;
    status.textContent = 'Could not load this model. Select the exhibit again to retry.';
    console.warn('Museum exhibit unavailable:', error.message);
  }
}

function zoom(factor) {
  const offset = camera.position.clone().sub(controls.target);
  offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
  camera.position.copy(controls.target).add(offset);
  controls.update();
}
$('museum-objects').addEventListener('click', (event) => {
  const button = event.target.closest('[data-exhibit]');
  if (button) selectExhibit(exhibits.findIndex((exhibit) => exhibit.id === button.dataset.exhibit));
});
$('museum-previous').addEventListener('click', () => selectExhibit(current - 1));
$('museum-next').addEventListener('click', () => selectExhibit(current + 1));
$('museum-reset').addEventListener('click', resetView);
$('museum-zoom-in').addEventListener('click', () => zoom(0.85));
$('museum-zoom-out').addEventListener('click', () => zoom(1.18));
orbitButton.addEventListener('click', () => setOrbit(!controls.autoRotate));
canvas.addEventListener('keydown', (event) => {
  if (!currentModel) return;
  const key = event.key;
  if (key === 'Home') resetView();
  else if (key === '+' || key === '=') zoom(0.85);
  else if (key === '-') zoom(1.18);
  else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) {
    const view = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (key === 'ArrowLeft') view.theta -= 0.16;
    if (key === 'ArrowRight') view.theta += 0.16;
    if (key === 'ArrowUp') view.phi -= 0.12;
    if (key === 'ArrowDown') view.phi += 0.12;
    view.phi = THREE.MathUtils.clamp(view.phi, controls.minPolarAngle, controls.maxPolarAngle);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(view));
    controls.update();
  } else return;
  event.preventDefault();
});
document.addEventListener('visibilitychange', render);
selectExhibit(0);
