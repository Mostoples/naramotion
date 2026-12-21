import * as THREE from './vendor/three.module.min.js';
import { DANCES, hasClientMotion } from './dance-motion.mjs?v=20261221-r';
import { buildDancer, loadAnatomy, lightStage, makePlatform } from './dancer-model.mjs?v=20261221-r';

const V = (point) => new THREE.Vector3(...point);
const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);

function bodyRotation(x, y) {
  if (y.lengthSq() < 0.000001) y.copy(UP);
  y.normalize();
  x.addScaledVector(y, -x.dot(y));
  if (x.lengthSq() < 0.000001) {
    x.copy(Math.abs(y.x) > 0.9 ? FRONT : new THREE.Vector3(1, 0, 0));
    x.addScaledVector(y, -x.dot(y));
  }
  x.normalize();
  const z = x.clone().cross(y).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

// The coloured capture avatar uses the supplied joints. Finger articulation
// is illustrative when the source contains positions but no palm rotations.
function trackingPose(joints) {
  const pose = {};
  for (const [key, point] of Object.entries(joints)) {
    if (key !== 'fingers' && Array.isArray(point) && point.length === 3) pose[key] = V(point);
  }
  const side = pose.shoulderL.clone().sub(pose.shoulderR);
  pose.rotation = bodyRotation(pose.hipL.clone().sub(pose.hipR), pose.spine.clone().sub(pose.pelvis));
  pose.chestRotation = bodyRotation(side, pose.neck.clone().sub(pose.spine));
  const headUp = pose.head.clone().sub(pose.neck).normalize();
  const face = pose.nose.clone().sub(pose.head).normalize();
  pose.headRotation = bodyRotation(headUp.clone().cross(face), headUp);
  for (const suffix of ['L', 'R']) {
    const direction = pose['hand' + suffix].clone().sub(pose['wrist' + suffix]).normalize();
    if (direction.lengthSq() < 0.01) pose['hand' + suffix].copy(pose['wrist' + suffix]).addScaledVector(UP, 0.09);
    const normal = FRONT.clone().applyQuaternion(pose.chestRotation);
    if (Math.abs(normal.dot(direction)) > 0.95) normal.copy(UP);
    pose['palm' + suffix] = normal;
    pose['curl' + suffix] = 0.13;
    pose['spread' + suffix] = 0.07;
  }
  return pose;
}

export async function createStudioView(canvas, { nodes, bones, cameraState, onSelectNode, classroom = false }) {
  const anatomy = await loadAnatomy();
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, classroom ? 1.25 : 1.5));
  renderer.setClearColor(0x181510, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.05, 30);
  lightStage(scene, renderer, classroom ? 0 : matchMedia('(max-width: 600px)').matches ? 512 : 1024);
  const platform = makePlatform(); platform.scale.set(0.82, 1, 0.82); scene.add(platform);
  const actors = new Map();
  const getActor = (id) => {
    const client = hasClientMotion(id), previous = actors.get(id);
    if (!previous || previous.client !== client) {
      if (previous) scene.remove(previous.group);
      const actor = buildDancer(id, anatomy);
      actor.client = client;
      scene.add(actor.group); actors.set(id, actor);
    }
    return actors.get(id);
  };

  const skeletonGeometry = new THREE.BufferGeometry();
  const skeletonBuffer = new THREE.BufferAttribute(new Float32Array(bones.length * 6 + 400 * 6), 3);
  skeletonBuffer.setUsage(THREE.DynamicDrawUsage);
  skeletonGeometry.setAttribute('position', skeletonBuffer);
  const skeleton = new THREE.LineSegments(skeletonGeometry, new THREE.LineBasicMaterial({
    color: 0xf6dbad, opacity: 0.95, transparent: true, depthTest: false, depthWrite: false,
  }));
  skeleton.frustumCulled = false; skeleton.renderOrder = 5; scene.add(skeleton);
  const ghostGeometry = new THREE.BufferGeometry();
  const ghostBuffer = new THREE.BufferAttribute(new Float32Array(bones.length * 6), 3);
  ghostBuffer.setUsage(THREE.DynamicDrawUsage); ghostGeometry.setAttribute('position', ghostBuffer);
  const ghost = new THREE.LineSegments(ghostGeometry, new THREE.LineBasicMaterial({
    color: 0x9bc3ce, opacity: 0.7, transparent: true, depthTest: false, depthWrite: false,
  }));
  ghost.frustumCulled = false; ghost.renderOrder = 6; ghost.visible = false; scene.add(ghost);
  const jointGeometry = new THREE.SphereGeometry(0.014, 12, 8);
  const jointMat = new THREE.MeshBasicMaterial({ color: 0xf6dbad, depthTest: false, depthWrite: false });
  const jointNames = [...new Set(bones.flat())];
  const points = jointNames.map(() => {
    const dot = new THREE.Mesh(jointGeometry, jointMat); dot.renderOrder = 5; scene.add(dot); return dot;
  });
  const sensorGeo = new THREE.BoxGeometry(0.047, 0.033, 0.022);
  const sensorMaterials = {
    simulated: new THREE.MeshBasicMaterial({ color: 0xcaa15f, depthTest: false, depthWrite: false }),
    connected: new THREE.MeshBasicMaterial({ color: 0xa5cbb0, depthTest: false, depthWrite: false }),
    offline: new THREE.MeshBasicMaterial({ color: 0x6e6b64, depthTest: false, depthWrite: false }),
    head: new THREE.MeshBasicMaterial({ color: 0x9bc3ce, depthTest: false, depthWrite: false }),
    active: new THREE.MeshBasicMaterial({ color: 0xffe9b3, depthTest: false, depthWrite: false }),
    ok: new THREE.MeshBasicMaterial({ color: 0xa3c476, depthTest: false, depthWrite: false }),
    warn: new THREE.MeshBasicMaterial({ color: 0xe0a645, depthTest: false, depthWrite: false }),
    bad: new THREE.MeshBasicMaterial({ color: 0xd66a4b, depthTest: false, depthWrite: false }),
  };
  const sensorMarkers = nodes.map((node) => {
    const marker = new THREE.Mesh(sensorGeo, sensorMaterials.simulated);
    marker.userData.node = node.id; marker.renderOrder = 7; scene.add(marker);
    return marker;
  });
  const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0035, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xffdfa4, depthTest: false, depthWrite: false }));
  focusRing.renderOrder = 8; scene.add(focusRing);
  const raycaster = new THREE.Raycaster();
  let pointer = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer.moved += Math.abs(dx) + Math.abs(dy);
    if (pointer.moved > 5) {
      cameraState.yaw += dx * 0.01;
      cameraState.pitch = THREE.MathUtils.clamp(cameraState.pitch + dy * 0.007, 0.02, 0.65);
    }
    pointer.x = event.clientX; pointer.y = event.clientY;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (pointer?.id === event.pointerId && pointer.moved < 6) {
      const rect = canvas.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
        -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
      const hit = raycaster.intersectObjects(sensorMarkers.filter((marker) => marker.visible))[0];
      if (hit && onSelectNode) onSelectNode(hit.object.userData.node);
    }
    pointer = null;
  });
  for (const type of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(type, () => { pointer = null; });
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Home') { cameraState.yaw = 0; cameraState.pitch = classroom ? 0.16 : 0.22; }
    else if (event.key === 'ArrowLeft') cameraState.yaw -= 0.18;
    else if (event.key === 'ArrowRight') cameraState.yaw += 0.18;
    else if (event.key === 'ArrowUp') cameraState.pitch = Math.min(0.65, cameraState.pitch + 0.08);
    else if (event.key === 'ArrowDown') cameraState.pitch = Math.max(0.02, cameraState.pitch - 0.08);
    else return;
    event.preventDefault();
  });

  let width = 0, height = 0;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);

  return {
    draw({ joints, pose, id, mode, active, nodeStates, ghostJoints, errors, showSensors = true }) {
      resize();
      if (!width || !height) return;
      const config = DANCES[id];
      const center = config?.targetY || 0.86;
      const span = config?.viewHeight || 1.93;
      const angle = THREE.MathUtils.clamp(cameraState.pitch, 0.02, 0.65);
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const framing = !classroom && config ? 1.02 : 1.12;
      const distance = Math.max(span / (2 * tan), 1.72 / (2 * tan * camera.aspect)) * framing / (cameraState.zoom || 1);
      camera.position.set(Math.sin(cameraState.yaw) * distance * Math.cos(angle),
        center + Math.sin(angle) * distance, Math.cos(cameraState.yaw) * distance * Math.cos(angle));
      camera.lookAt(0, center, 0);
      for (const actor of actors.values()) actor.group.visible = false;
      focusRing.visible = false;
      ghost.visible = !!ghostJoints;
      if (ghostJoints) {
        bones.forEach(([a, b], index) => {
          ghostBuffer.setXYZ(index * 2, ...ghostJoints[a]);
          ghostBuffer.setXYZ(index * 2 + 1, ...ghostJoints[b]);
        });
        ghostBuffer.needsUpdate = true;
      }
      skeleton.visible = !!joints && mode !== 'character';
      points.forEach((point) => { point.visible = skeleton.visible; });
      sensorMarkers.forEach((marker) => { marker.visible = !!joints && showSensors; });
      if (!joints) { renderer.render(scene, camera); return; }

      if (mode !== 'skeleton') {
        const actor = getActor(config ? id : 'tracking');
        actor.group.visible = true;
        canvas.dataset.avatarSource = pose?.clientFrame ? 'client' : 'illustrative';
        actor.update(pose || trackingPose(joints), false);
      }
      if (skeleton.visible) {
        let index = 0;
        const line = (a, b) => {
          if (!a || !b || index + 2 > skeletonBuffer.count) return;
          skeletonBuffer.setXYZ(index++, ...a); skeletonBuffer.setXYZ(index++, ...b);
        };
        bones.forEach(([a, b]) => line(joints[a], joints[b]));
        joints.fingers?.forEach((chain) => { for (let i = 1; i < chain.length; i++) line(chain[i - 1], chain[i]); });
        skeletonBuffer.needsUpdate = true; skeletonGeometry.setDrawRange(0, index);
        points.forEach((point, i) => { point.position.fromArray(joints[jointNames[i]]); });
      }
      nodes.forEach((node, i) => {
        const marker = sensorMarkers[i], point = joints[node.at];
        marker.visible = !!point && showSensors && (!errors || Number.isFinite(errors[node.id]));
        if (!marker.visible) return;
        marker.position.fromArray(point);
        const direction = V(joints[node.seg[1]]).sub(V(joints[node.seg[0]])).normalize();
        marker.quaternion.setFromUnitVectors(UP, direction);
        const enabled = !nodeStates || nodeStates.has(node.id);
        const selected = active === node.id && enabled;
        marker.material = selected ? sensorMaterials.active : !enabled ? sensorMaterials.offline
          : node.id === 'head' ? sensorMaterials.head : nodeStates ? sensorMaterials.connected : sensorMaterials.simulated;
        if (errors) marker.material = sensorMaterials[errors[node.id] < 10 ? 'ok' : errors[node.id] < 25 ? 'warn' : 'bad'];
        marker.scale.setScalar(selected ? 1.28 : 1);
        if (selected) {
          focusRing.visible = true; focusRing.position.copy(marker.position);
          focusRing.quaternion.copy(camera.quaternion);
        }
      });
      renderer.render(scene, camera);
    },
  };
}
