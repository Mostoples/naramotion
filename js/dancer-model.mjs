import * as THREE from './vendor/three.module.min.js';
import { createClientActor } from './client-avatars.mjs?v=20261222-c';
import { DANCES } from './dance-motion.mjs?v=20261222-c';

// Shared illustrative dancer geometry for the landing simulation and Dance Class.
const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const midpoint = (a, b) => a.clone().lerp(b, 0.5);

const sphereGeometry = new THREE.SphereGeometry(1, 24, 18);
const skin = new THREE.MeshStandardMaterial({ color: 0xb98460, metalness: 0, roughness: 0.67 });
const hair = new THREE.MeshStandardMaterial({ color: 0x2d2018, roughness: 0.78 });
const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x20140d, roughness: 0.55 });
const lipMaterial = new THREE.MeshStandardMaterial({ color: 0x874d42, roughness: 0.73 });
const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xded0be, roughness: 0.5 });
const porcelain = new THREE.MeshStandardMaterial({ color: 0xf1e2bd, metalness: 0.05, roughness: 0.32 });
const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xffda82, depthTest: false, depthWrite: false });
const referenceMaterial = new THREE.MeshBasicMaterial({ color: 0x86b6be, depthTest: false, depthWrite: false });
let anatomyPromise;

function importedGeometry(data) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
  geometry.setIndex(data.index);
  if (data.flex) geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(data.flex, 3)];
  geometry.computeBoundingSphere();
  return geometry;
}

// The visible face and hands come from the anatomic mesh already used by Arena.
// A compact local asset avoids downloading a second GLTF renderer at runtime.
export function loadAnatomy() {
  anatomyPromise ||= fetch(new URL('../assets/3d/dancer-anatomy.json', import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error('Dancer mesh unavailable');
      return response.json();
    })
    .then((data) => ({
      head: importedGeometry(data.head), leftHand: importedGeometry(data.leftHand), rightHand: importedGeometry(data.rightHand),
    }))
    .catch(() => null);
  return anatomyPromise;
}

export function material(color, metalness = 0.06, roughness = 0.66) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function ball(parent, mat, x, y, z, sx, sy = sx, sz = sx) {
  const mesh = new THREE.Mesh(sphereGeometry, mat);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; parent.add(mesh);
  return mesh;
}

function tapered(parent, mat, startRadius, endRadius, depth = 1) {
  const contour = [[0, -0.5], [startRadius * 0.76, -0.5], [startRadius, -0.40],
    [startRadius * 0.98, -0.18], [(startRadius + endRadius) * 0.5, 0.10],
    [endRadius, 0.40], [endRadius * 0.75, 0.5], [0, 0.5]];
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(contour.map(([r, y]) => new THREE.Vector2(r, y)), 24), mat);
  mesh.scale.z = depth; mesh.castShadow = true; parent.add(mesh);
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
  const sides = 24;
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
  mesh.frustumCulled = false; mesh.castShadow = true;
  parent.add(mesh);
  // Angles are fixed in the mesh; only the joint positions change each frame.
  const circle = Array.from({ length: sides }, (_, i) => [Math.cos(TAU * i / sides), Math.sin(TAU * i / sides)]);

  return {
    update(start, joint, end) {
      const upper = joint.clone().sub(start).normalize();
      const lower = end.clone().sub(joint).normalize();
      const axis = upper.clone().cross(lower);
      if (axis.lengthSq() < 0.00001) axis.crossVectors(upper, Math.abs(upper.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y);
      axis.normalize();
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
          tangent = upper.clone().lerp(lower, blend);
          if (tangent.lengthSq() < 0.00001) tangent.copy(upper);
          tangent.normalize();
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
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 40), mat);
  mesh.scale.z = depth; mesh.castShadow = true; parent.add(mesh); return mesh;
}

export function ring(parent, mat, radius, tube, height, depth = 1) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 48), mat);
  mesh.rotation.x = Math.PI / 2; mesh.position.y = height; mesh.scale.y = depth;
  parent.add(mesh); return mesh;
}

function patch(parent, mat, x, y, z, w, h, tilt = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), mat);
  mesh.position.set(x, y, z); mesh.rotation.z = tilt; parent.add(mesh); return mesh;
}

const textiles = new Map();
function textile(colors, style) {
  const key = style + colors.cloth + colors.secondary;
  if (textiles.has(key)) return textiles.get(key);
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const hex = (color) => '#' + color.toString(16).padStart(6, '0');
  ctx.fillStyle = hex(colors.cloth); ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = hex(colors.trim); ctx.fillStyle = hex(colors.trim); ctx.lineWidth = 1.25;
  for (let y = 36; y < 480; y += 34) {
    for (let x = (Math.round(y / 34) % 2) * 18; x < 256; x += 36) {
      ctx.save(); ctx.translate(x, y);
      if (style === 'floral') {
        for (let petal = 0; petal < 8; petal++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath(); ctx.ellipse(0, -5.5, 2.4, 5.4, 0, 0, TAU); ctx.stroke();
        }
      } else {
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, 0); ctx.lineTo(0, 10); ctx.lineTo(-9, 0); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4, 0); ctx.lineTo(0, 5); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = hex(colors.secondary); ctx.fillRect(0, 0, 256, 18); ctx.fillRect(0, 492, 256, 20);
  ctx.fillStyle = hex(colors.trim);
  for (const y of [4, 14, 23, 487, 497, 507]) ctx.fillRect(0, y, 256, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  textiles.set(key, texture);
  return texture;
}

// An animated cloth surface follows both legs so the long Balinese sarong drapes over the knees.
function makeSarong(parent, colors) {
  const rows = 12, sides = 48;
  const geometry = new THREE.PlaneGeometry(1, 1, sides, rows);
  const texture = textile(colors, 'floral');
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.78, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);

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
        const rx = THREE.MathUtils.lerp(Math.abs(left.x - right.x) / 2 + 0.060, 0.147, waist);
        const rz = THREE.MathUtils.lerp(Math.abs(left.z - right.z) / 2 + 0.063, 0.102, waist);
        for (let side = 0; side <= sides; side++) {
          const angle = TAU * side / sides;
          const fold = (0.003 + 0.007 * f) * Math.sin(angle * 13 + f * 0.8) * (1 - waist);
          positions.setXYZ(row * (sides + 1) + side, center.x + (rx + fold) * Math.sin(angle), y, center.z + (rz + fold) * Math.cos(angle));
        }
      }
      positions.needsUpdate = true; geometry.computeVertexNormals();
      return bottom;
    },
  };
}

function makeHead(parent, id, cloth, trim, accent, anatomy) {
  const head = new THREE.Group(); parent.add(head);
  if (anatomy) {
    const face = new THREE.Mesh(anatomy.head, skin); face.castShadow = true; head.add(face);
  } else {
    ball(head, skin, 0, 0, 0, 0.077, 0.108, 0.078);
    ball(head, skin, 0, -0.035, 0.078, 0.016, 0.018, 0.019);
  }
  for (const side of [-1, 1]) {
    if (!anatomy) ball(head, skin, side * 0.076, -0.015, 0, 0.013, 0.023, 0.013);
    const eye = ball(head, eyeWhite, side * 0.032, 0.012, 0.073, 0.012, 0.0039, 0.0028);
    eye.rotation.y = side * 0.19;
    ball(head, eyeMaterial, side * 0.032, 0.012, 0.076, 0.0048, 0.0039, 0.002);
    const brow = ball(head, hair, side * 0.032, 0.028, 0.074, 0.015, 0.002, 0.0025);
    brow.rotation.z = -side * 0.10;
  }
  if (!anatomy) ball(head, lipMaterial, 0, -0.064, 0.089, 0.020, 0.0035, 0.0025);
  ball(head, hair, 0, 0.059, -0.026, 0.084, 0.063, 0.087);

  if (id === 'pendet') {
    ball(head, hair, 0, 0.046, -0.091, 0.056, 0.057, 0.052);
    // Fine gold filigree, floral side ornaments and drop earrings.
    ring(head, trim, 0.086, 0.0055, 0.071, 0.93);
    for (let i = -4; i <= 4; i++) {
      const leaf = ball(head, trim, i * 0.018, 0.105 + (4 - Math.abs(i)) * 0.008, 0.063 - Math.abs(i) * 0.004,
        0.008, 0.021 + (4 - Math.abs(i)) * 0.003, 0.007);
      leaf.rotation.z = -i * 0.18;
      ball(head, trim, i * 0.018, 0.083, 0.079 - Math.abs(i) * 0.004, 0.008, 0.008, 0.004);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const angle = i * TAU / 5;
        ball(head, porcelain, side * 0.078 + Math.cos(angle) * 0.015, 0.057 + Math.sin(angle) * 0.015, 0.023,
          0.012, 0.009, 0.009);
      }
      ball(head, trim, side * 0.078, 0.057, 0.032, 0.006);
      ball(head, trim, side * 0.084, -0.050, 0.017, 0.007, 0.018, 0.007);
    }
  } else if (id !== 'tracking') {
    // Distinct textile headbands: Gayo-inspired band and Minangkabau-inspired destar.
    profile(head, cloth, [[0.083, 0.050], [0.091, 0.088], [0.074, 0.103], [0.025, 0.109], [0, 0.109]], 1.02);
    ring(head, trim, 0.085, 0.004, 0.058, 1.02);
    if (id === 'piring') {
      for (const side of [-1, 1]) {
        const fold = ball(head, accent, side * 0.039, 0.102, 0.004, 0.058, 0.029, 0.058);
        fold.rotation.z = side * 0.33;
      }
      patch(head, trim, 0, 0.079, 0.091, 0.022, 0.022, Math.PI / 4);
    } else {
      for (let i = -2; i <= 2; i++) {
        const z = Math.sqrt(0.086 ** 2 - (i * 0.029) ** 2);
        patch(head, i % 2 ? trim : accent, i * 0.029, 0.077, z, 0.013, 0.013, Math.PI / 4);
      }
    }
  }
  return head;
}

function makeHand(parent, side, prop, trim, accent, anatomy) {
  const hand = new THREE.Group(); parent.add(hand);
  const fingers = [];
  let mesh, thumb;
  if (anatomy) {
    mesh = new THREE.Mesh(side > 0 ? anatomy.leftHand : anatomy.rightHand, skin);
    mesh.castShadow = true; hand.add(mesh);
  } else {
    ball(hand, skin, 0, 0.046, 0, 0.031, 0.047, 0.018);
    for (let i = 0; i < 4; i++) {
      const length = [0.046, 0.056, 0.052, 0.038][i];
      const finger = new THREE.Group();
      finger.position.set((i - 1.5) * 0.015, 0.078, 0); hand.add(finger);
      ball(finger, skin, 0, length * 0.29, 0, 0.0075, length * 0.34, 0.008);
      const tip = new THREE.Group(); tip.position.y = length * 0.55; finger.add(tip);
      ball(tip, skin, 0, length * 0.21, 0, 0.0068, length * 0.27, 0.007);
      fingers.push({ finger, tip });
    }
    thumb = ball(hand, skin, side * 0.030, 0.043, 0.004, 0.011, 0.026, 0.010);
    thumb.rotation.z = -side * 0.65;
  }

  if (prop) {
    const dish = new THREE.Group(); dish.position.set(0, 0.072, 0.011); dish.rotation.x = Math.PI / 2; hand.add(dish);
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
  return { group: hand, mesh, fingers, thumb, side };
}

function setHand(hand, wrist, tip, normal, curl, spread) {
  const y = tip.clone().sub(wrist).normalize();
  const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  const x = y.clone().cross(z).normalize();
  hand.group.position.copy(wrist);
  hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  if (hand.mesh) {
    hand.mesh.morphTargetInfluences[0] = THREE.MathUtils.clamp(curl / 0.58, 0, 1);
    return;
  }
  hand.fingers.forEach(({ finger, tip }, i) => {
    finger.rotation.x = curl * (0.72 + i * 0.14);
    finger.rotation.z = -(i - 1.5) * spread;
    tip.rotation.x = curl * 0.90;
  });
  hand.thumb.rotation.z = -hand.side * (0.65 + spread);
  hand.thumb.rotation.x = curl * 0.55;
}

export function buildDancer(id, anatomy = null, variation = 0) {
  const clientActor = createClientActor(id, variation);
  if (clientActor) return clientActor;
  const tracking = id === 'tracking';
  const colors = tracking ? { cloth: 0x383e40, secondary: 0x22292a, trim: 0x777d7c } : DANCES[id].palette;
  const group = new THREE.Group();
  const torso = new THREE.Group(); group.add(torso);
  const upperBody = new THREE.Group(); group.add(upperBody);
  const cloth = material(colors.cloth, 0.02, 0.79), accent = material(colors.secondary, 0.03, 0.76), trim = material(colors.trim, 0.54, 0.40);
  const green = material(0x41684c, 0.02, 0.78);
  const seated = id === 'saman', pendet = id === 'pendet';
  const sarong = pendet ? makeSarong(group, colors) : null;

  if (pendet) {
    const brocade = new THREE.MeshStandardMaterial({ map: textile(colors, 'floral'), roughness: 0.71 });
    profile(upperBody, brocade, [[0.125, 0.09], [0.116, 0.18], [0.131, 0.26], [0.153, 0.34], [0.166, 0.405]], 0.72);
    profile(upperBody, skin, [[0.166, 0.405], [0.168, 0.435], [0.119, 0.475], [0.045, 0.511], [0.040, 0.565]], 0.72);
    profile(torso, cloth, [[0.147, -0.08], [0.143, 0.035], [0.131, 0.115], [0.125, 0.17]], 0.72);
    profile(torso, trim, [[0.143, 0.025], [0.141, 0.065], [0.135, 0.104], [0.129, 0.136]], 0.74);
    ring(torso, accent, 0.144, 0.005, 0.026, 0.73);
    ring(torso, accent, 0.129, 0.004, 0.136, 0.73);
    ring(upperBody, trim, 0.167, 0.005, 0.403, 0.72);
    ring(upperBody, trim, 0.050, 0.005, 0.505, 0.94);
    for (let i = -2; i <= 2; i++) {
      ball(upperBody, trim, i * 0.018, 0.463 - (2 - Math.abs(i)) * 0.006, 0.098, 0.008, 0.012, 0.004);
    }
  } else {
    profile(torso, cloth, [[0.15, -0.08], [0.145, 0.07], [0.134, 0.18], [0.132, 0.21]], 0.72);
    profile(upperBody, cloth, [[0.137, 0.125], [0.134, 0.18], [0.171, 0.38], [0.184, 0.44], [0.12, 0.475], [0.045, 0.51]], 0.72);
    profile(upperBody, skin, [[0.047, 0.49], [0.043, 0.56]], 0.9);
    ring(torso, trim, 0.147, 0.005, 0.02, 0.72);
    ring(upperBody, trim, 0.047, 0.005, 0.505, 0.92);
    if (seated) {
      profile(upperBody, accent, [[0.149, 0.23], [0.154, 0.27], [0.162, 0.31]], 0.75);
      ring(upperBody, trim, 0.150, 0.004, 0.232, 0.76);
      ring(upperBody, trim, 0.163, 0.004, 0.309, 0.76);
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.032, z = 0.127 * Math.sqrt(1 - (x / 0.16) ** 2);
        patch(upperBody, i % 2 ? trim : green, x, 0.27, z, 0.021, 0.021, Math.PI / 4);
      }
      for (let i = 0; i < 4; i++) patch(torso, i % 2 ? accent : trim, 0, 0.07 + i * 0.032, 0.106, 0.014, 0.014, Math.PI / 4);
      ring(torso, accent, 0.149, 0.011, -0.047, 0.73);
    } else if (!tracking) {
      const songket = new THREE.MeshStandardMaterial({
        map: textile({ ...colors, cloth: colors.secondary, secondary: 0x982c29 }, 'geometric'), roughness: 0.74,
      });
      profile(torso, songket, [[0.193, -0.245], [0.193, -0.222], [0.173, -0.10], [0.15, 0.045]], 0.84);
      ring(torso, trim, 0.192, 0.006, -0.240, 0.84);
      profile(torso, trim, [[0.153, 0.019], [0.150, 0.058], [0.141, 0.079]], 0.76);
      patch(upperBody, trim, 0, 0.311, 0.124, 0.009, 0.29);
      for (let i = 0; i < 4; i++) ball(upperBody, trim, 0.011, 0.35 - i * 0.06, 0.127, 0.006, 0.006, 0.004);
    }
  }

  const head = makeHead(group, id, cloth, trim, accent, anatomy);
  const arms = {}, legs = {};
  for (const [suffix, side] of [['L', 1], ['R', -1]]) {
    const sleeveMat = pendet ? skin : cloth;
    arms[suffix] = {
      sleeve: makeLimb(group, sleeveMat, [0.052, 0.058, 0.052, 0.042, 0.039, 0.038, 0.039, 0.039, 0.041, 0.043, 0.036, 0.029, 0.026]),
      wrist: tapered(group, trim, 0.032, 0.028),
      cuff: seated ? tapered(group, accent, 0.044, 0.039) : null,
      hand: makeHand(group, side, id === 'piring' ? 'plate' : pendet && side < 0 ? 'bowl' : '', trim, accent, anatomy),
    };
    legs[suffix] = {
      trousers: pendet ? null : makeLimb(group, cloth, [0.080, 0.083, 0.075, 0.060, 0.057, 0.056, 0.056, 0.056, 0.057, 0.055, 0.051, 0.043, 0.039]),
      shin: pendet ? tapered(group, skin, 0.057, 0.040) : null,
      ankle: ball(group, skin, 0, 0, 0, 0.041),
      foot: tapered(group, skin, 0.045, 0.040, 0.64),
    };
  }

  const markerGroup = new THREE.Group(); group.add(markerGroup);
  const markerNames = ['head', 'chest', 'spine', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR'];
  const markerGeometry = new THREE.BoxGeometry(0.044, 0.033, 0.028);
  const markers = markerNames.map((name) => {
    const marker = new THREE.Mesh(markerGeometry, name === 'head' ? referenceMaterial : markerMaterial);
    marker.renderOrder = 2; markerGroup.add(marker); return marker;
  });

  return {
    group,
    update(pose, showMarkers) {
      torso.position.copy(pose.pelvis); torso.quaternion.copy(pose.rotation);
      const lowerScale = tracking ? THREE.MathUtils.clamp(pose.spine.distanceTo(pose.pelvis) / 0.18, 0.45, 2) : 1;
      const upperScale = tracking ? THREE.MathUtils.clamp(pose.neck.distanceTo(pose.spine) / 0.33, 0.45, 2) : 1;
      if (tracking) {
        torso.scale.set(THREE.MathUtils.clamp(pose.hipL.distanceTo(pose.hipR) / 0.21, 0.55, 1.5), lowerScale, 1);
        upperBody.scale.set(THREE.MathUtils.clamp(pose.shoulderL.distanceTo(pose.shoulderR) / 0.37, 0.55, 1.5), upperScale, 1);
      }
      upperBody.position.copy(pose.spine).add(new THREE.Vector3(0, -0.18 * upperScale, 0).applyQuaternion(pose.chestRotation));
      upperBody.quaternion.copy(pose.chestRotation);
      head.position.copy(pose.head); head.quaternion.copy(pose.headRotation);
      const hem = sarong ? sarong.update(pose) : 0;
      for (const suffix of ['L', 'R']) {
        const arm = arms[suffix], leg = legs[suffix];
        const shoulder = pose['shoulder' + suffix], elbow = pose['elbow' + suffix], wrist = pose['wrist' + suffix];
        arm.sleeve.update(shoulder.clone().lerp(pose.chest, 0.17), elbow, wrist);
        arm.wrist.visible = !tracking;
        connect(arm.wrist, elbow.clone().lerp(wrist, 0.82), elbow.clone().lerp(wrist, 0.94));
        if (arm.cuff) connect(arm.cuff, elbow.clone().lerp(wrist, 0.68), elbow.clone().lerp(wrist, 0.81));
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

export function lightStage(scene, renderer, quality = 1024) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = quality > 0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.add(new THREE.HemisphereLight(0xfff7ee, 0x685344, 1.45));
  const key = new THREE.DirectionalLight(0xfff0df, 2.45);
  key.position.set(3, 5, 3); key.castShadow = quality > 0;
  if (quality > 0) key.shadow.mapSize.set(quality, quality);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
  key.shadow.normalBias = 0.012;
  key.target.position.set(0, 0.65, 0); scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xe6edfa, 1.25); fill.position.set(-3, 2, 3); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xf2cda4, 1.45); rim.position.set(0, 3, -4); scene.add(rim);
}

let stageTexture;
export function makePlatform() {
  const platform = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.28, 0.074, 80), material(0x30221a, 0.13, 0.8));
  base.position.y = -0.044; base.receiveShadow = true; platform.add(base);
  if (!stageTexture) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d'), center = 256;
    ctx.fillStyle = '#30231b'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#9d7947'; ctx.lineWidth = 2;
    for (const radius of [126, 195, 218, 241]) {
      ctx.beginPath(); ctx.arc(center, center, radius, 0, TAU); ctx.stroke();
    }
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 32; i++) {
      ctx.save(); ctx.translate(center, center); ctx.rotate(i * TAU / 32);
      ctx.beginPath(); ctx.moveTo(-8, 226); ctx.quadraticCurveTo(0, 211, 8, 226); ctx.quadraticCurveTo(0, 239, -8, 226); ctx.stroke();
      ctx.restore();
    }
    stageTexture = new THREE.CanvasTexture(canvas); stageTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const top = new THREE.Mesh(new THREE.CircleGeometry(1.245, 80), new THREE.MeshStandardMaterial({ map: stageTexture, roughness: 0.84 }));
  top.rotation.x = -Math.PI / 2; top.position.y = -0.004; top.receiveShadow = true; platform.add(top);
  return platform;
}
