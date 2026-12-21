// Extract the visible head and hands from NaraMotion's existing MPFB/Mixamo
// dancer. Usage: node tools/extract_dancer_anatomy.mjs <meshopt_decoder.module.js>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from '../js/vendor/three.module.min.js';

const { MeshoptDecoder } = await import(pathToFileURL(resolve(process.argv[2])).href);
await MeshoptDecoder.ready;
const glb = readFileSync(new URL('../assets/ml/rig_penari/base.glb', import.meta.url));
const jsonLength = glb.readUInt32LE(12);
const source = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength));
const binary = new Uint8Array(glb.buffer, glb.byteOffset + 28 + jsonLength);
const views = new Map();

function bufferView(index) {
  if (views.has(index)) return views.get(index);
  const view = source.bufferViews[index];
  const extension = view.extensions?.EXT_meshopt_compression;
  let bytes;
  if (extension) {
    bytes = new Uint8Array(extension.count * extension.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, extension.count, extension.byteStride,
      binary.subarray(extension.byteOffset, extension.byteOffset + extension.byteLength), extension.mode, extension.filter);
  } else {
    const offset = view.byteOffset || 0;
    bytes = binary.subarray(offset, offset + view.byteLength);
  }
  views.set(index, bytes);
  return bytes;
}

function accessor(index) {
  const spec = source.accessors[index], view = source.bufferViews[spec.bufferView];
  const bytes = bufferView(spec.bufferView);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[spec.type];
  const [read, size, max] = {
    5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255],
    5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5126: ['getFloat32', 4, 1],
  }[spec.componentType];
  const stride = view.byteStride || size * count;
  return Array.from({ length: spec.count }, (_, row) => Array.from({ length: count }, (_, col) => {
    const value = data[read]((spec.byteOffset || 0) + row * stride + col * size, true);
    return spec.normalized ? Math.max(-1, value / max) : value;
  }));
}

const transforms = [];
function walk(index, parent) {
  const node = source.nodes[index];
  const local = new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation || [0, 0, 0])),
    new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(node.scale || [1, 1, 1])));
  transforms[index] = parent.clone().multiply(local);
  for (const child of node.children || []) walk(child, transforms[index]);
}
for (const index of source.scenes[source.scene || 0].nodes) walk(index, new THREE.Matrix4());

const body = source.nodes.find((node) => node.name === 'Penari');
const skin = source.skins[body.skin], primitive = source.meshes[body.mesh].primitives[0];
const attributes = primitive.attributes;
const joints = accessor(attributes.JOINTS_0), weights = accessor(attributes.WEIGHTS_0);
const inverse = accessor(skin.inverseBindMatrices);
const matrices = skin.joints.map((index, i) => transforms[index].clone().multiply(new THREE.Matrix4().fromArray(inverse[i])));
const normalMatrices = matrices.map((matrix) => new THREE.Matrix3().getNormalMatrix(matrix));
const boneName = (i) => source.nodes[skin.joints[i]].name.replace('mixamorig:', '');
const dominant = weights.map((weight, i) => boneName(joints[i][weight.indexOf(Math.max(...weight))]));
const positions = accessor(attributes.POSITION).map((coords, i) => {
  const point = new THREE.Vector3();
  weights[i].forEach((weight, j) => {
    point.addScaledVector(new THREE.Vector3(...coords).applyMatrix4(matrices[joints[i][j]]), weight);
  });
  return point;
});
const normals = accessor(attributes.NORMAL).map((coords, i) => {
  const normal = new THREE.Vector3();
  weights[i].forEach((weight, j) => {
    normal.addScaledVector(new THREE.Vector3(...coords).applyMatrix3(normalMatrices[joints[i][j]]), weight);
  });
  return normal.normalize();
});
const indices = accessor(primitive.indices).flat();
const packed = (v) => v.toArray().map((number) => Number(number.toFixed(5)));
const mean = (name) => {
  const points = positions.filter((_, i) => dominant[i] === name);
  return points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(points.length);
};

function surface(include, toPosition, toNormal, flex) {
  const remap = new Map(), geometry = { position: [], normal: [], index: [] };
  if (flex) geometry.flex = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = indices.slice(i, i + 3);
    if (!triangle.every(include)) continue;
    for (const vertex of triangle) {
      if (!remap.has(vertex)) {
        remap.set(vertex, remap.size);
        const point = toPosition(positions[vertex]);
        geometry.position.push(...packed(point));
        geometry.normal.push(...packed(toNormal(normals[vertex])));
        if (flex) geometry.flex.push(...packed(flex(point, vertex)));
      }
      geometry.index.push(remap.get(vertex));
    }
  }
  return geometry;
}

// Keep the actual sculpted facial features, ears and upper neck.
const headIncluded = (i) => /^(Head|Neck)$/.test(dominant[i]) && positions[i].y >= 1.425;
const bounds = new THREE.Box3().setFromPoints(positions.filter((_, i) => headIncluded(i)));
const headCenter = bounds.getCenter(new THREE.Vector3());
const headScale = 0.224 / bounds.getSize(new THREE.Vector3()).y;
const head = surface(headIncluded, (p) => p.clone().sub(headCenter).multiplyScalar(headScale), (n) => n);

function hand(side, sign) {
  const name = side + 'Hand', included = (i) => dominant[i].startsWith(name);
  const palm = mean(name);
  const y = mean(name + 'Middle1').sub(palm).normalize();
  const x = mean(name + 'Index1').sub(mean(name + 'Pinky1')).multiplyScalar(sign);
  x.addScaledVector(y, -x.dot(y)).normalize();
  const z = x.clone().cross(y).normalize();
  const local = (p) => new THREE.Vector3(p.dot(x), p.dot(y), p.dot(z));
  const corners = new THREE.Box3().setFromPoints(positions.filter((_, i) => included(i)).map((p) => local(p.clone().sub(palm))));
  const wrist = palm.clone().addScaledVector(y, corners.min.y);
  const scale = 0.166 / (corners.max.y - corners.min.y);
  const toPosition = (p) => local(p.clone().sub(wrist)).multiplyScalar(scale);
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'];
  const pivots = Object.fromEntries(fingers.map((finger) => [finger, toPosition(mean(name + finger + '1'))]));
  const hinge = new THREE.Vector3(1, 0, 0);
  return surface(included, toPosition, (n) => local(n).normalize(), (p, vertex) => {
    const result = p.clone();
    weights[vertex].forEach((weight, i) => {
      const bone = boneName(joints[vertex][i]);
      const finger = fingers.find((key) => bone.startsWith(name + key));
      if (!finger || !weight) return;
      const pivot = pivots[finger];
      const amount = THREE.MathUtils.smoothstep(p.y - pivot.y + 0.012, 0, 0.07);
      const bent = p.clone().sub(pivot).applyAxisAngle(hinge, amount * (finger === 'Thumb' ? 0.26 : 0.78)).add(pivot);
      result.addScaledVector(bent.sub(p), weight);
    });
    return result;
  });
}

const output = { source: 'assets/ml/rig_penari/base.glb · Penari mesh', head, leftHand: hand('Left', 1), rightHand: hand('Right', -1) };
writeFileSync(new URL('../assets/3d/dancer-anatomy.json', import.meta.url), JSON.stringify(output));
console.log('Head and articulated hand data generated:', head.position.length / 3, output.leftHand.position.length / 3, output.rightHand.position.length / 3, 'vertices');
