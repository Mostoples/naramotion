import * as THREE from './vendor/three.module.min.js';

const smooth = THREE.MathUtils.smoothstep;
const bell = (value, center, width) => Math.exp(-(((value - center) / width) ** 2));

function addMorph(mesh, name, displacement) {
  const geometry = mesh.geometry, positions = geometry.attributes.position;
  const values = new Float32Array(positions.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    displacement(point).toArray(values, 3 * i);
  }
  const target = new THREE.BufferAttribute(values, 3);
  target.name = name;
  geometry.morphAttributes.position ||= [];
  mesh.morphTargetDictionary[name] = geometry.morphAttributes.position.length;
  geometry.morphAttributes.position.push(target);
  mesh.morphTargetInfluences.push(0);
}

// The full and meshopt avatars have the same landmarks, but their stored
// coordinate scales differ. Derive landmarks from each decoded face and eye.
export function prepareAvatar(model) {
  let face, eyes;
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    if (mesh.material.name === 'skin_face') face = mesh;
    if (mesh.material.name === 'mata') eyes = mesh;
  });
  if (!face || !eyes || face.morphTargetDictionary.smile !== undefined) return;
  face.geometry.computeBoundingBox(); eyes.geometry.computeBoundingBox();
  const bounds = face.geometry.boundingBox, eyeBounds = eyes.geometry.boundingBox;
  const height = bounds.max.y - bounds.min.y;
  const eyeY = (eyeBounds.getCenter(new THREE.Vector3()).y - bounds.min.y) / height;
  const mouthY = eyeY - 0.29;
  const center = bounds.getCenter(new THREE.Vector3()).x;
  const coordinates = (p) => ({
    x: (p.x - center) / height, y: (p.y - bounds.min.y) / height,
    front: smooth(p.z, eyeBounds.min.z - height * 0.18, eyeBounds.min.z - height * 0.02),
  });
  const vector = (x, y, z = 0) => new THREE.Vector3(x * height, y * height, z * height);
  addMorph(face, 'smile', (p) => {
    const { x, y, front } = coordinates(p);
    const corner = bell(Math.abs(x), 0.125, 0.070) * bell(y, mouthY, 0.075) * front;
    const cheek = bell(Math.abs(x), 0.19, 0.075) * bell(y, mouthY + 0.11, 0.09) * front;
    return vector(Math.sign(x) * corner * 0.010, corner * 0.024 + cheek * 0.008, cheek * 0.004);
  });
  addMorph(face, 'browLift', (p) => {
    const { x, y, front } = coordinates(p);
    return vector(0, bell(Math.abs(x), 0.15, 0.075) * bell(y, eyeY + 0.10, 0.046) * front * 0.014);
  });
  addMorph(face, 'faceShape', (p) => {
    const { x, y, front } = coordinates(p);
    const jaw = bell(y, 0.25, 0.14) * bell(Math.abs(x), 0.20, 0.11) * front;
    const nose = bell(x, 0, 0.058) * bell(y, eyeY - 0.13, 0.085) * front;
    return vector(x * jaw * 0.17, -jaw * 0.013, nose * 0.024);
  });

  // Rotate the textured eye surfaces around their respective socket centres.
  const eyesBySide = [new THREE.Box3(), new THREE.Box3()];
  const positions = eyes.geometry.attributes.position;
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    eyesBySide[point.x < center ? 0 : 1].expandByPoint(point);
  }
  const centers = eyesBySide.map((box) => box.getCenter(new THREE.Vector3()));
  for (const [name, axis, degrees] of [['gazeSide', new THREE.Vector3(0, 1, 0), 13], ['gazeHeight', new THREE.Vector3(1, 0, 0), 8]]) {
    addMorph(eyes, name, (p) => {
      const origin = centers[p.x < center ? 0 : 1];
      return p.clone().sub(origin).applyAxisAngle(axis, THREE.MathUtils.degToRad(degrees)).add(origin).sub(p);
    });
  }
}

export function avatarAppearance(model, variation) {
  const faceParts = [];
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const material = mesh.material.clone(); mesh.material = material;
    if (material.name === 'skin' || material.name === 'skin_face') {
      material.roughness = 0.72;
      const tone = variation < 0 ? [0.70, 0.80, 0.85] : variation > 0 ? [1.16, 1.10, 1.07] : [1, 1, 1];
      material.color.multiply(new THREE.Color(...tone));
    } else if (material.name === 'mata') {
      material.roughness = 0.24;
    } else if (['baju', 'celana'].includes(material.name)) {
      material.roughness = Math.max(material.roughness, 0.72);
      if (variation) material.color.multiply(new THREE.Color(...(variation < 0 ? [1.22, 1.02, 0.85] : [0.91, 1.12, 1.35])));
    }
    if (mesh.morphTargetDictionary) faceParts.push(mesh);
  });
  const set = (mesh, name, value) => {
    const index = mesh.morphTargetDictionary[name];
    if (index !== undefined) mesh.morphTargetInfluences[index] = value;
  };
  return (frame, dance) => {
    const time = (frame.time || 0) + variation * 0.71;
    const amplitude = dance === 'pendet' ? 1 : dance === 'piring' ? 0.72 : 0.48;
    const smile = amplitude * (0.58 + 0.33 * Math.sin(time * 1.1));
    const brow = 0.3 + 0.22 * Math.sin(time * 1.7 + 0.6);
    const side = amplitude * (0.66 * Math.sin(time * 1.8) + 0.24 * Math.sin(time * 3.1));
    const height = 0.3 * Math.sin(time * 1.27 + 1.2);
    const blink = variation ? Math.max(0, 1 - Math.abs(((time + 4.5) % 3.6 + 3.6) % 3.6 - 0.11) / 0.11) : frame.blink;
    for (const mesh of faceParts) {
      set(mesh, 'kedip', blink || 0);
      set(mesh, 'smile', smile);
      set(mesh, 'browLift', brow);
      set(mesh, 'gazeSide', side);
      set(mesh, 'gazeHeight', height);
      set(mesh, 'faceShape', variation);
    }
  };
}

// Use the actual skinned surface around each sole and kneecap. A small set of
// extremal vertices keeps the contact accurate when a foot rotates or kneels.
export function floorContacts(model, bones) {
  const contacts = ['l', 'r'].flatMap((side) => [
    { names: [`foot_${side}`, `ball_${side}`], samples: [], knee: false },
    { names: [`calf_${side}`, `thigh_${side}`], samples: [], knee: true, center: bones.get(`calf_${side}`).getWorldPosition(new THREE.Vector3()) },
  ]);
  const point = new THREE.Vector3();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !['skin', 'celana', 'celana_tepi'].includes(mesh.material.name)) return;
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
    const names = mesh.skeleton.bones.map((bone) => bone.name);
    for (let i = 0; i < position.count; i++) {
      const weights = contacts.map((contact) => {
        let sum = 0;
        for (let j = 0; j < 4; j++) if (contact.names.includes(names[skinIndex.getComponent(i, j)])) sum += skinWeight.getComponent(i, j);
        return sum;
      });
      if (!weights.some((weight) => weight > 0.45)) continue;
      mesh.getVertexPosition(i, point); point.applyMatrix4(mesh.matrixWorld);
      contacts.forEach((contact, j) => {
        if (weights[j] <= 0.45 || (contact.knee && point.distanceTo(contact.center) > 0.12)) return;
        contact.samples.push({ mesh, index: i, rest: point.clone() });
      });
    }
  });
  const directions = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    if (x || y || z) directions.push(new THREE.Vector3(x, y, z));
  }
  for (const contact of contacts) {
    const samples = new Set();
    for (const direction of directions) {
      let best = null, score = -Infinity;
      for (const candidate of contact.samples) {
        const hit = candidate.rest.dot(direction);
        if (hit > score) { best = candidate; score = hit; }
      }
      if (best) samples.add(best);
    }
    contact.samples = [...samples];
    contact.point = new THREE.Vector3();
  }
  return contacts.filter((contact) => contact.samples.length);
}

export function findFloor(contacts, base) {
  let floor = Infinity;
  const point = new THREE.Vector3();
  for (const contact of contacts) {
    contact.point.set(0, Infinity, 0);
    for (const { mesh, index } of contact.samples) {
      mesh.getVertexPosition(index, point); point.applyMatrix4(mesh.matrixWorld);
      if (point.y < contact.point.y) contact.point.copy(point);
    }
    floor = Math.min(floor, contact.point.y - base);
  }
  return floor;
}

let shadowTexture;
const shadowGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function contactShadows(group, contacts) {
  if (!shadowTexture) {
    const size = 32, data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
      data[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - radius) ** 2);
    }
    shadowTexture = new THREE.DataTexture(data, size, size); shadowTexture.needsUpdate = true;
    shadowTexture.magFilter = shadowTexture.minFilter = THREE.LinearFilter;
  }
  const shadows = contacts.map((contact) => {
    const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false }));
    shadow.scale.set(contact.knee ? 0.40 : 0.32, 1, contact.knee ? 0.34 : 0.43);
    shadow.name = 'Floor contact'; group.add(shadow); return shadow;
  });
  const inverse = new THREE.Matrix4();
  return (floor, base) => {
    inverse.copy(group.matrixWorld).invert();
    contacts.forEach((contact, i) => {
      const shadow = shadows[i], height = contact.point.y - base - floor;
      shadow.position.copy(contact.point).applyMatrix4(inverse); shadow.position.y = 0.004;
      shadow.material.opacity = 0.58 * (1 - smooth(height, 0.012, 0.16));
      shadow.visible = shadow.material.opacity > 0.01;
    });
  };
}
