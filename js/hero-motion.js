import * as THREE from './vendor/three.module.min.js';
import { DANCES, dancerPose } from './dance-motion.mjs?v=20261220-2';

// Illustrative motion studies for the three dances tested by NaraMotion.
// Positions, costumes and props are designed examples, without recorded sensor data.
const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const midpoint = (a, b) => a.clone().lerp(b, 0.5);
const SAMAN_SPACING = 0.71;
const $ = (selector) => document.querySelector(selector);

const sphereGeometry = new THREE.SphereGeometry(1, 16, 12);
const skin = new THREE.MeshStandardMaterial({ color: 0xc99867, metalness: 0.04, roughness: 0.70 });
const hair = new THREE.MeshStandardMaterial({ color: 0x2d2018, roughness: 0.78 });
const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x20140d, roughness: 0.55 });
const porcelain = new THREE.MeshStandardMaterial({ color: 0xf1e2bd, metalness: 0.05, roughness: 0.32 });
const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xffda82, depthTest: false, depthWrite: false });

function material(color, metalness = 0.06, roughness = 0.66) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function ball(parent, mat, x, y, z, sx, sy = sx, sz = sx) {
  const mesh = new THREE.Mesh(sphereGeometry, mat);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh);
  return mesh;
}

function tapered(parent, mat, startRadius, endRadius, depth = 1) {
  const contour = [[0, -0.5], [startRadius * 0.76, -0.5], [startRadius, -0.40],
    [startRadius * 0.98, -0.18], [(startRadius + endRadius) * 0.5, 0.10],
    [endRadius, 0.40], [endRadius * 0.75, 0.5], [0, 0.5]];
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(contour.map(([r, y]) => new THREE.Vector2(r, y)), 16), mat);
  mesh.scale.z = depth; parent.add(mesh);
  return mesh;
}

function connect(mesh, start, end) {
  const direction = end.clone().sub(start);
  mesh.position.copy(midpoint(start, end));
  mesh.scale.y = direction.length();
  mesh.quaternion.setFromUnitVectors(Y, direction.normalize());
}

// A continuous sleeve or trouser leg rounds the bend at the joint, so the
// character moves without the visible seams of a ball-and-segment mannequin.
function makeLimb(parent, mat, radii) {
  const levels = [0, 0.10, 0.25, 0.40, 0.44, 0.48, 0.50, 0.52, 0.56, 0.62, 0.76, 0.90, 1];
  const sides = 16;
  const points = new THREE.BufferAttribute(new Float32Array(levels.length * sides * 3), 3);
  points.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', points);
  const indices = [];
  for (let row = 0; row < levels.length - 1; row++) {
    for (let side = 0; side < sides; side++) {
      const a = row * sides + side, b = row * sides + (side + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.frustumCulled = false;
  parent.add(mesh);
  // Angles are fixed in the mesh; only the joint positions change each frame.
  const circle = Array.from({ length: sides }, (_, i) => [Math.cos(TAU * i / sides), Math.sin(TAU * i / sides)]);

  return {
    update(start, joint, end) {
      const upper = joint.clone().sub(start).normalize();
      const lower = end.clone().sub(joint).normalize();
      const axis = upper.clone().cross(lower).normalize();
      const before = joint.clone().lerp(start, 0.12);
      const after = joint.clone().lerp(end, 0.12);
      for (const [row, t] of levels.entries()) {
        let center, tangent;
        if (t <= 0.44) {
          center = start.clone().lerp(before, t / 0.44);
          tangent = upper;
        } else if (t >= 0.56) {
          center = after.clone().lerp(end, (t - 0.56) / 0.44);
          tangent = lower;
        } else {
          const blend = (t - 0.44) / 0.12;
          center = before.clone().lerp(joint, blend).lerp(joint.clone().lerp(after, blend), blend);
          tangent = upper.clone().lerp(lower, blend).normalize();
        }
        const cross = tangent.clone().cross(axis).normalize();
        const radius = radii[row];
        for (let side = 0; side < sides; side++) {
          const u = radius * circle[side][0], v = radius * circle[side][1];
          points.setXYZ(row * sides + side, center.x + axis.x * u + cross.x * v,
            center.y + axis.y * u + cross.y * v, center.z + axis.z * u + cross.z * v);
        }
      }
      points.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

function profile(parent, mat, points, depth = 0.72) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 28), mat);
  mesh.scale.z = depth; parent.add(mesh); return mesh;
}

function ring(parent, mat, radius, tube, height, depth = 1) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 48), mat);
  mesh.rotation.x = Math.PI / 2; mesh.position.y = height; mesh.scale.y = depth;
  parent.add(mesh); return mesh;
}

function patch(parent, mat, x, y, z, w, h, tilt = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), mat);
  mesh.position.set(x, y, z); mesh.rotation.z = tilt; parent.add(mesh); return mesh;
}

// An animated cloth surface follows both legs so the long Balinese sarong drapes over the knees.
function makeSarong(parent, colors) {
  const rows = 12, sides = 48;
  const geometry = new THREE.PlaneGeometry(1, 1, sides, rows);
  const textureCanvas = document.createElement('canvas'); textureCanvas.width = 256; textureCanvas.height = 512;
  const ctx = textureCanvas.getContext('2d');
  const hex = (color) => '#' + color.toString(16).padStart(6, '0');
  ctx.fillStyle = hex(colors.cloth); ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = hex(colors.trim); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.9;
  for (let y = 42; y < 480; y += 36) {
    for (let x = ((y - 42) / 36 % 2) * 16; x < 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = hex(colors.trim); ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.globalAlpha = 1;
  for (const y of [15, 23, 485, 493]) ctx.fillRect(0, y, 256, 3);
  const texture = new THREE.CanvasTexture(textureCanvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.78, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; parent.add(mesh);

  function legAt(pose, suffix, y) {
    const hip = pose['hip' + suffix], knee = pose['knee' + suffix], ankle = pose['ankle' + suffix];
    const [a, b] = y >= knee.y ? [hip, knee] : [knee, ankle];
    return a.clone().lerp(b, THREE.MathUtils.clamp((a.y - y) / (a.y - b.y), 0, 1));
  }

  return {
    update(pose) {
      const top = pose.pelvis.y + 0.045;
      const bottom = (pose.ankleL.y + pose.ankleR.y) * 0.5 + 0.105;
      const positions = geometry.attributes.position;
      for (let row = 0; row <= rows; row++) {
        const f = row / rows, y = THREE.MathUtils.lerp(top, bottom, f);
        const left = legAt(pose, 'L', y), right = legAt(pose, 'R', y), center = midpoint(left, right);
        const waist = 1 - THREE.MathUtils.smoothstep(f, 0, 0.30);
        center.lerp(pose.pelvis, waist);
        const rx = THREE.MathUtils.lerp(Math.abs(left.x - right.x) / 2 + 0.070, 0.150, waist);
        const rz = THREE.MathUtils.lerp(Math.abs(left.z - right.z) / 2 + 0.082, 0.103, waist);
        for (let side = 0; side <= sides; side++) {
          const angle = TAU * side / sides;
          const fold = (0.006 + 0.012 * f) * Math.sin(angle * 8) * (1 - waist);
          positions.setXYZ(row * (sides + 1) + side, center.x + (rx + fold) * Math.sin(angle), y, center.z + (rz + fold) * Math.cos(angle));
        }
      }
      positions.needsUpdate = true; geometry.computeVertexNormals();
      return bottom;
    },
  };
}

function makeHead(parent, id, cloth, trim, accent) {
  const head = new THREE.Group(); parent.add(head);
  ball(head, skin, 0, 0, 0, 0.091, 0.116, 0.084);
  ball(head, skin, 0, -0.015, 0.084, 0.020, 0.027, 0.023);
  for (const side of [-1, 1]) {
    ball(head, skin, side * 0.089, -0.004, 0, 0.016, 0.030, 0.015);
    ball(head, eyeMaterial, side * 0.035, 0.019, 0.077, 0.012, 0.005, 0.005);
    ball(head, hair, side * 0.035, 0.035, 0.075, 0.019, 0.004, 0.005);
  }
  ball(head, eyeMaterial, 0, -0.047, 0.075, 0.023, 0.004, 0.004);
  ball(head, hair, 0, 0.049, -0.021, 0.095, 0.073, 0.083);

  if (id === 'pendet') {
    ball(head, hair, 0, 0.054, -0.10, 0.060, 0.067, 0.059);
    // Balinese-inspired gold and floral hair ornament, with earrings.
    ring(head, trim, 0.098, 0.009, 0.075, 0.84);
    for (let i = -3; i <= 3; i++) {
      const angle = i * 0.23;
      const leaf = ball(head, trim, i * 0.028, 0.111 + (3 - Math.abs(i)) * 0.013, 0.058,
        0.016, 0.050, 0.013);
      leaf.rotation.z = -angle;
    }
    for (const side of [-1, 1]) {
      ball(head, accent, side * 0.095, 0.066, 0.034, 0.022);
      ball(head, trim, side * 0.10, -0.046, 0.018, 0.012, 0.025, 0.012);
    }
  } else {
    // Distinct textile headbands: Gayo-inspired band and Minangkabau-inspired destar.
    profile(head, cloth, [[0.093, 0.043], [0.103, 0.093], [0.087, 0.128], [0.025, 0.135], [0, 0.135]], 0.88);
    ring(head, trim, 0.099, 0.006, 0.062, 0.88);
    if (id === 'piring') {
      for (const side of [-1, 1]) {
        const fold = ball(head, hair, side * 0.050, 0.125, 0.006, 0.069, 0.035, 0.060);
        fold.rotation.z = side * 0.38;
      }
      patch(head, trim, 0, 0.085, 0.094, 0.032, 0.032, Math.PI / 4);
    } else {
      for (let i = -2; i <= 2; i++) patch(head, accent, i * 0.034, 0.083, 0.089, 0.016, 0.016, Math.PI / 4);
    }
  }
  return head;
}

function makeHand(parent, side, prop, trim, accent) {
  const hand = new THREE.Group(); parent.add(hand);
  const fingers = [];
  ball(hand, skin, 0, 0.046, 0, 0.035, 0.047, 0.020);
  for (let i = 0; i < 4; i++) {
    const length = [0.033, 0.044, 0.040, 0.029][i];
    const finger = new THREE.Group();
    finger.position.set((i - 1.5) * 0.017, 0.077, 0); hand.add(finger);
    ball(finger, skin, 0, length * 0.29, 0, 0.009, length * 0.34, 0.010);
    const tip = new THREE.Group(); tip.position.y = length * 0.55; finger.add(tip);
    ball(tip, skin, 0, length * 0.21, 0, 0.008, length * 0.27, 0.009);
    fingers.push({ finger, tip });
  }
  const thumb = ball(hand, skin, side * 0.035, 0.043, 0.004, 0.012, 0.027, 0.012);
  thumb.rotation.z = -side * 0.65;

  if (prop) {
    const dish = new THREE.Group(); dish.position.set(0, 0.060, 0.017); dish.rotation.x = Math.PI / 2; hand.add(dish);
    if (prop === 'plate') {
      profile(dish, porcelain, [[0, 0], [0.075, 0], [0.119, 0.018], [0.137, 0.026], [0.139, 0.035], [0.128, 0.029], [0.081, 0.014], [0, 0.013]], 1);
      ring(dish, trim, 0.127, 0.003, 0.029);
      ring(dish, trim, 0.071, 0.002, 0.014);
    } else {
      profile(dish, trim, [[0, 0], [0.047, 0], [0.060, 0.018], [0.105, 0.049], [0.111, 0.063], [0.103, 0.063], [0.05, 0.022], [0, 0.022]], 1);
      for (let i = 0; i < 9; i++) {
        const a = TAU * i / 9;
        ball(dish, i % 2 ? accent : porcelain, Math.cos(a) * 0.055, 0.065 + (i % 3) * 0.012, Math.sin(a) * 0.055, 0.022, 0.014, 0.022);
      }
      ball(dish, porcelain, 0, 0.085, 0, 0.034, 0.014, 0.032);
    }
  }
  return { group: hand, fingers, thumb, side };
}

function setHand(hand, wrist, tip, normal, curl, spread) {
  const y = tip.clone().sub(wrist).normalize();
  const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  const x = y.clone().cross(z).normalize();
  hand.group.position.copy(wrist);
  hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  hand.fingers.forEach(({ finger, tip }, i) => {
    finger.rotation.x = curl * (0.72 + i * 0.14);
    finger.rotation.z = -(i - 1.5) * spread;
    tip.rotation.x = curl * 0.90;
  });
  hand.thumb.rotation.z = -hand.side * (0.65 + spread);
  hand.thumb.rotation.x = curl * 0.55;
}

function buildDancer(id) {
  const colors = DANCES[id].palette;
  const group = new THREE.Group();
  const torso = new THREE.Group(); group.add(torso);
  const upperBody = new THREE.Group(); group.add(upperBody);
  const cloth = material(colors.cloth), accent = material(colors.secondary), trim = material(colors.trim, 0.58, 0.36);
  const seated = id === 'saman', pendet = id === 'pendet';
  const sarong = pendet ? makeSarong(group, colors) : null;

  if (pendet) {
    profile(upperBody, cloth, [[0.127, 0.08], [0.117, 0.18], [0.153, 0.34], [0.178, 0.41]], 0.68);
    profile(upperBody, skin, [[0.177, 0.405], [0.181, 0.43], [0.127, 0.465], [0.045, 0.51], [0.041, 0.56]], 0.68);
    profile(torso, accent, [[0.145, -0.08], [0.145, 0.04], [0.129, 0.13], [0.124, 0.17]], 0.70);
    ring(torso, trim, 0.138, 0.013, 0.02, 0.72);
    ring(upperBody, trim, 0.178, 0.009, 0.399, 0.68);
    patch(upperBody, accent, 0.03, 0.29, 0.115, 0.055, 0.25, 0.44);
    patch(upperBody, trim, 0.07, 0.29, 0.124, 0.012, 0.245, 0.44);
  } else {
    profile(torso, cloth, [[0.15, -0.08], [0.145, 0.07], [0.134, 0.18], [0.132, 0.21]], 0.72);
    profile(upperBody, cloth, [[0.137, 0.125], [0.134, 0.18], [0.171, 0.38], [0.184, 0.44], [0.12, 0.475], [0.045, 0.51]], 0.72);
    profile(upperBody, skin, [[0.047, 0.49], [0.043, 0.56]], 0.9);
    ring(torso, trim, 0.147, 0.012, 0.02, 0.72);
    ring(upperBody, trim, 0.047, 0.006, 0.505, 0.92);
    if (seated) {
      patch(upperBody, accent, 0, 0.255, 0.12, 0.20, 0.055);
      patch(upperBody, trim, 0, 0.276, 0.13, 0.21, 0.010);
      patch(upperBody, trim, 0, 0.229, 0.13, 0.21, 0.010);
      for (let i = -2; i <= 2; i++) patch(upperBody, trim, i * 0.043, 0.253, 0.136, 0.020, 0.020, Math.PI / 4);
      for (let i = 0; i < 4; i++) patch(torso, i % 2 ? trim : accent, 0, 0.07 + i * 0.036, 0.113, 0.019, 0.019, Math.PI / 4);
      ring(torso, accent, 0.149, 0.011, -0.047, 0.73);
    } else {
      profile(torso, accent, [[0.20, -0.24], [0.199, -0.22], [0.182, -0.08], [0.15, 0.045]], 0.9);
      ring(torso, trim, 0.198, 0.008, -0.232, 0.9);
      for (let i = -2; i <= 2; i++) {
        const z = 0.174 * Math.sqrt(1 - Math.pow(i * 0.043 / 0.19, 2));
        patch(torso, trim, i * 0.043, -0.16, z, 0.015, 0.015, Math.PI / 4);
      }
      patch(upperBody, trim, 0, 0.275, 0.13, 0.026, 0.26);
      for (let i = 0; i < 4; i++) patch(upperBody, accent, 0, 0.32 - i * 0.054, 0.14, 0.018, 0.018, Math.PI / 4);
    }
  }

  const head = makeHead(group, id, seated ? cloth : hair, trim, accent);
  const arms = {}, legs = {};
  for (const [suffix, side] of [['L', 1], ['R', -1]]) {
    const sleeveMat = pendet ? skin : cloth;
    arms[suffix] = {
      shoulder: ball(group, sleeveMat, 0, 0, 0, 0.057, 0.063, 0.059),
      sleeve: makeLimb(group, sleeveMat, [0.060, 0.063, 0.058, 0.046, 0.045, 0.045, 0.045, 0.045, 0.044, 0.046, 0.041, 0.034, 0.030]),
      wrist: tapered(group, trim, 0.035, 0.034),
      hand: makeHand(group, side, id === 'piring' ? 'plate' : pendet && side < 0 ? 'bowl' : '', trim, accent),
    };
    legs[suffix] = {
      trousers: pendet ? null : makeLimb(group, cloth, [0.080, 0.083, 0.075, 0.060, 0.057, 0.056, 0.056, 0.056, 0.057, 0.055, 0.051, 0.043, 0.039]),
      shin: pendet ? tapered(group, skin, 0.057, 0.040) : null,
      ankle: ball(group, skin, 0, 0, 0, 0.041),
      foot: tapered(group, skin, 0.043, 0.037, 0.74),
    };
  }

  const markerGroup = new THREE.Group(); group.add(markerGroup);
  const markerNames = ['head', 'chest', 'spine', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR'];
  const markerGeometry = new THREE.OctahedronGeometry(0.025);
  const markers = markerNames.map(() => {
    const marker = new THREE.Mesh(markerGeometry, markerMaterial); marker.renderOrder = 2; markerGroup.add(marker); return marker;
  });

  return {
    group,
    update(pose, showMarkers) {
      torso.position.copy(pose.pelvis); torso.quaternion.copy(pose.rotation);
      upperBody.position.copy(pose.spine).add(new THREE.Vector3(0, -0.18, 0).applyQuaternion(pose.chestRotation));
      upperBody.quaternion.copy(pose.chestRotation);
      head.position.copy(pose.head); head.quaternion.copy(pose.headRotation);
      const hem = sarong ? sarong.update(pose) : 0;
      for (const suffix of ['L', 'R']) {
        const arm = arms[suffix], leg = legs[suffix];
        const shoulder = pose['shoulder' + suffix], elbow = pose['elbow' + suffix], wrist = pose['wrist' + suffix];
        arm.shoulder.position.copy(shoulder);
        arm.sleeve.update(shoulder, elbow, wrist);
        connect(arm.wrist, elbow.clone().lerp(wrist, 0.82), elbow.clone().lerp(wrist, 0.92));
        setHand(arm.hand, wrist, pose['hand' + suffix], pose['palm' + suffix], pose['curl' + suffix], pose['spread' + suffix]);
        const hip = pose['hip' + suffix], knee = pose['knee' + suffix], ankle = pose['ankle' + suffix];
        leg.ankle.position.copy(ankle);
        if (pendet) {
          const exposed = knee.clone().lerp(ankle, THREE.MathUtils.clamp((knee.y - hem - 0.02) / (knee.y - ankle.y), 0, 0.98));
          connect(leg.shin, exposed, ankle);
        } else {
          leg.trousers.update(hip, knee, ankle);
        }
        connect(leg.foot, ankle, pose['toe' + suffix]);
      }
      markerGroup.visible = showMarkers;
      if (showMarkers) markers.forEach((marker, index) => marker.position.copy(pose[markerNames[index]]));
    },
  };
}

function create3D(canvas) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) throw new Error('WebGL 2 is unavailable.');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x140d09, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
  scene.add(new THREE.HemisphereLight(0xffead4, 0x4c3125, 2.2));
  const key = new THREE.DirectionalLight(0xffe2aa, 3.5); key.position.set(3, 4, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xc8d5ee, 1.4); fill.position.set(-3, 2, 2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xe6aa63, 2.0); rim.position.set(0, 3, -4); scene.add(rim);

  const platform = new THREE.Group(); scene.add(platform);
  const baseMat = material(0x22170f, 0.15, 0.86), baseTrim = material(0x856235, 0.46, 0.66);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.21, 0.060, 64), baseMat);
  floor.position.y = -0.035; platform.add(floor);
  ring(platform, baseTrim, 1.16, 0.008, -0.004);
  ring(platform, baseTrim, 0.75, 0.003, -0.003);

  const characters = {};
  for (const id of Object.keys(DANCES)) {
    const count = id === 'saman' ? 3 : 1;
    characters[id] = Array.from({ length: count }, (_, i) => {
      const dancer = buildDancer(id);
      if (count > 1) dancer.group.position.x = (i - 1) * SAMAN_SPACING;
      dancer.group.visible = false; scene.add(dancer.group); return dancer;
    });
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
      const platformSize = id === 'saman' ? 1 : 0.69;
      platform.scale.set(platformSize, 1, platformSize);
      for (const [key, dancers] of Object.entries(characters)) {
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
      const distance = Math.max(config.viewHeight / (2 * tan), config.viewWidth / (2 * tan * camera.aspect)) * 1.13;
      const horizontal = distance * Math.cos(elevation);
      camera.position.set(Math.sin(yaw) * horizontal, config.targetY + distance * Math.sin(elevation), Math.cos(yaw) * horizontal);
      camera.lookAt(0, config.targetY, 0); renderer.render(scene, camera);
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
let yaw = 0.23, elevation = 0.16, active = false, frame = 0, last = 0, view;
const cycle = Object.keys(DANCES);
auto.checked = !reduced;

function updateProgress() {
  const duration = DANCES[selected].duration;
  progress.value = (time / duration * 100).toFixed(1);
  elapsed.textContent = `${Math.floor(time)} / ${duration.toFixed(duration % 1 ? 1 : 0)} s`;
  progress.setAttribute('aria-valuetext', `${time.toFixed(1)} of ${duration} seconds`);
}

function draw() {
  if (view) view.draw(selected, time, yaw, elevation, showMarkers);
}

function selectDance(id, manual = false) {
  selected = id; time = 0;
  if (manual) auto.checked = false;
  const dance = DANCES[id];
  name.textContent = dance.name; region.textContent = dance.region; description.textContent = dance.description;
  danceButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.heroDance === id)));
  results.textContent = `View ${dance.name} test →`;
  updateProgress(); draw();
}

function updatePlayback() {
  play.textContent = playing ? 'Pause' : 'Play';
  play.setAttribute('aria-label', playing ? 'Pause simulation' : 'Play simulation');
}

function tick(now) {
  frame = 0;
  const delta = last ? Math.min(0.10, (now - last) / 1000) : 0; last = now;
  if (playing && active && !seeking) {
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

function resetView() { yaw = 0.23; elevation = 0.16; draw(); }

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

function initialise() {
  if (view) return;
  try { view = create3D($('#hero-canvas')); }
  catch (error) {
    console.warn('NaraMotion hero: using the simplified joint preview.', error);
    view = createJointPreview($('#hero-canvas'));
    $('#hero-render-mode').textContent = 'Joint view';
  }
  setupCanvas(view.canvas); draw();
}

danceButtons.forEach((button) => button.addEventListener('click', () => selectDance(button.dataset.heroDance, true)));
play.addEventListener('click', () => { playing = !playing; updatePlayback(); schedule(); });
markers.addEventListener('click', () => { showMarkers = !showMarkers; markers.setAttribute('aria-pressed', String(showMarkers)); draw(); });
$('#hero-reset').addEventListener('click', resetView);
$('#hero-turn-left').addEventListener('click', () => rotate(-0.32));
$('#hero-turn-right').addEventListener('click', () => rotate(0.32));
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
