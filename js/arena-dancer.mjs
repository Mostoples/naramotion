import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { makeRig } from './client-avatars.mjs?v=20261222-c';
import { prepareAvatar } from './avatar-details.mjs?v=20261222-c';

// Penari Dance Arena: kostum klien Nara Motion (Pendet, Piring, Saman; rig MPFB) yang digerakkan
// oleh (a) tari rekaman lengkap dari assets/arena/tari/*.bin (tools/build_arena_dances.py) atau
// (b) klip gerak lama rig Mixamo (assets/ml/rig_penari/*.glb) yang di-retarget saat dimuat.
// Semua gerak memakai format yang sama dengan js/client-avatars.mjs: rotasi dunia per tulang
// relatif terhadap sikap netral (berdiri, lengan lurus ke bawah), arah hadap -Z.
// Sampler memakai buffer yang dipakai ulang (tanpa alokasi per frame) agar ringan di perangkat low spec.

export const BONES = ['HIP', 'WAIST', 'CHEST', 'UPPER_CHEST', 'NECK', 'HEAD', 'LEFT_SHOULDER', 'RIGHT_SHOULDER',
  'LEFT_UPPER_ARM', 'RIGHT_UPPER_ARM', 'LEFT_LOWER_ARM', 'RIGHT_LOWER_ARM', 'LEFT_HAND', 'RIGHT_HAND',
  'LEFT_UPPER_LEG', 'RIGHT_UPPER_LEG', 'LEFT_LOWER_LEG', 'RIGHT_LOWER_LEG', 'LEFT_FOOT', 'RIGHT_FOOT'];
const NB = BONES.length;
// sikap jari dasar Pendet ("mekar"), dipakai untuk klip Mixamo yang tidak membawa data jari
const PENDET_FINGERS = [-30, -12, 3, -3, -12, 1, 35, -10, 2, 20, -5, -2];

// ---------- kostum ----------
export function createDancer(gltf, id) {
  prepareAvatar(gltf.scene);
  const model = SkeletonUtils.clone(gltf.scene);
  const rig = makeRig(model, { bones: BONES, id });
  return { group: rig.group, rig };
}

// ---------- klip ----------
function finishClip(clip) {
  // pusatkan lintasan pinggul agar penari tetap di tengah titik berdiri arena
  const { p, n } = clip; let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) { cx += p[2 * i]; cz += p[2 * i + 1]; }
  cx /= n; cz /= n;
  for (let i = 0; i < n; i++) { p[2 * i] -= cx; p[2 * i + 1] -= cz; }
  clip.duration = n / clip.fps;
  return clip;
}

/** Tari rekaman lengkap: Int16 [n][20x4 kuaternion, x, z mm] lalu Int8 [n][24 sudut jari]. */
export async function loadRecordedClip(meta, url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Motion ${url} unavailable (${res.status})`);
  const buf = await res.arrayBuffer(), n = meta.frames, stride = NB * 4 + 2;
  if (buf.byteLength !== n * stride * 2 + n * 24) throw new Error(`Motion ${url} has an unexpected size`);
  const raw = new Int16Array(buf, 0, n * stride), q = new Float32Array(n * NB * 4), p = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    for (let k = 0; k < NB * 4; k++) q[i * NB * 4 + k] = raw[o + k] / 32767;
    if (meta.hasPosition) { p[2 * i] = raw[o + NB * 4] / 1000; p[2 * i + 1] = raw[o + NB * 4 + 1] / 1000; }
  }
  const f = new Int8Array(buf, n * stride * 2, n * 24);
  return finishClip({ fps: meta.fps, n, q, p, f, blend: 0.6, handStyle: meta.handStyle });
}

// tulang Mixamo per bagian tubuh; [tulang, anak, arah netral] untuk ruas lengan & kaki (sama dengan client-avatars.mjs)
const MIXAMO = {
  HIP: ['Hips'], WAIST: ['Spine'], CHEST: ['Spine1'], UPPER_CHEST: ['Spine2'], NECK: ['Neck'], HEAD: ['Head'],
  LEFT_SHOULDER: ['LeftShoulder'], RIGHT_SHOULDER: ['RightShoulder'],
  LEFT_UPPER_ARM: ['LeftArm', 'LeftForeArm', [-0.17, -1, 0]], RIGHT_UPPER_ARM: ['RightArm', 'RightForeArm', [0.17, -1, 0]],
  LEFT_LOWER_ARM: ['LeftForeArm', 'LeftHand', [0, -1, 0]], RIGHT_LOWER_ARM: ['RightForeArm', 'RightHand', [0, -1, 0]],
  LEFT_HAND: ['LeftHand'], RIGHT_HAND: ['RightHand'],
  LEFT_UPPER_LEG: ['LeftUpLeg', 'LeftLeg', [0, -1, 0]], RIGHT_UPPER_LEG: ['RightUpLeg', 'RightLeg', [0, -1, 0]],
  LEFT_LOWER_LEG: ['LeftLeg', 'LeftFoot', [0, -1, 0]], RIGHT_LOWER_LEG: ['RightLeg', 'RightFoot', [0, -1, 0]],
  LEFT_FOOT: ['LeftFoot'], RIGHT_FOOT: ['RightFoot'],
};

/** Retarget klip rig Mixamo (glb berisi skeleton + animasi) ke format gerak penari klien. */
export function clipFromMixamo(gltf, fps = 30) {
  const src = SkeletonUtils.clone(gltf.scene);
  const wrap = new THREE.Group(); wrap.rotation.y = Math.PI; wrap.add(src);   // Mixamo menghadap +Z, format klien -Z
  wrap.updateMatrixWorld(true);
  const find = (n) => src.getObjectByName('mixamorig' + n) || src.getObjectByName('mixamorig:' + n);
  const pos = (b) => b.getWorldPosition(new THREE.Vector3());
  const bones = BONES.map((part) => { const b = find(MIXAMO[part][0]); if (!b) throw new Error('Missing Mixamo bone ' + MIXAMO[part][0]); return b; });
  // sikap netral: luruskan ruas lengan & kaki ke arah netral, urutan sama dengan makeRig
  BONES.forEach((part, i) => {
    const [, child, dir] = MIXAMO[part]; if (!child) return;
    const b = bones[i], cur = pos(find(child)).sub(pos(b)).normalize();
    const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(cur, new THREE.Vector3(...dir).normalize()));
    b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world)); b.updateMatrixWorld(true);
  });
  wrap.updateMatrixWorld(true);
  const restInv = bones.map((b) => b.getWorldQuaternion(new THREE.Quaternion()).invert());
  const anim = gltf.animations[0], mixer = new THREE.AnimationMixer(src);
  mixer.clipAction(anim).play();
  const n = Math.max(2, Math.floor(anim.duration * fps)), q = new Float32Array(n * NB * 4), p = new Float32Array(n * 2);
  const w = new THREE.Quaternion(), hp = new THREE.Vector3(), prev = new Float32Array(NB * 4);
  for (let i = 0; i < n; i++) {
    mixer.setTime(i / fps); wrap.updateMatrixWorld(true);
    for (let k = 0; k < NB; k++) {
      bones[k].getWorldQuaternion(w).multiply(restInv[k]);
      let s = 1; const o = (i * NB + k) * 4;
      if (i && w.x * prev[k * 4] + w.y * prev[k * 4 + 1] + w.z * prev[k * 4 + 2] + w.w * prev[k * 4 + 3] < 0) s = -1;
      q[o] = prev[k * 4] = s * w.x; q[o + 1] = prev[k * 4 + 1] = s * w.y; q[o + 2] = prev[k * 4 + 2] = s * w.z; q[o + 3] = prev[k * 4 + 3] = s * w.w;
    }
    bones[0].getWorldPosition(hp); p[2 * i] = hp.x; p[2 * i + 1] = hp.z;
  }
  mixer.stopAllAction(); mixer.uncacheRoot(src);
  return finishClip({ fps, n, q, p, f: null, blend: 0.48 });
}

// ---------- sampler ----------
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
export function createFrame() {
  return { deltas: BONES.map(() => new THREE.Quaternion()), position: [0, 0], fingers: [new Array(12).fill(0), new Array(12).fill(0)], blink: 0 };
}
function quatAt(clip, i, k, out) {
  const o = (i * NB + k) * 4; return out.set(clip.q[o], clip.q[o + 1], clip.q[o + 2], clip.q[o + 3]);
}
/** Isi `frame` dengan pose klip pada waktu t (detik, berulang). Ujung klip dilebur ke awal agar loop mulus. */
export function sampleClip(clip, t, frame) {
  const local = ((t % clip.duration) + clip.duration) % clip.duration;
  const x = local * clip.fps, i = Math.min(clip.n - 2, Math.floor(x)), a = Math.min(1, x - i);
  const seam = THREE.MathUtils.smoothstep(local, clip.duration - clip.blend, clip.duration);
  for (let k = 0; k < NB; k++) {
    const d = frame.deltas[k];
    quatAt(clip, i, k, d).slerp(quatAt(clip, i + 1, k, qa), a);
    if (seam > 0) d.slerp(quatAt(clip, 0, k, qb), seam);
    d.normalize();
  }
  for (let ax = 0; ax < 2; ax++) {
    const v = THREE.MathUtils.lerp(clip.p[2 * i + ax], clip.p[2 * i + 2 + ax], a);
    frame.position[ax] = THREE.MathUtils.lerp(v, clip.p[ax], seam);
  }
  for (let side = 0; side < 2; side++) {
    const out = frame.fingers[side];
    for (let j = 0; j < 12; j++) {
      if (!clip.f) { out[j] = PENDET_FINGERS[j]; continue; }
      const b = side * 12 + j, v = THREE.MathUtils.lerp(clip.f[i * 24 + b], clip.f[(i + 1) * 24 + b], a);
      out[j] = THREE.MathUtils.lerp(v, clip.f[b], seam);
    }
  }
  const blinkPosition = (local + 0.9) % 3.6;
  frame.blink = Math.max(0, 1 - Math.abs(blinkPosition - 0.11) / 0.11);
  frame.time = t;
  frame.handStyle = clip.handStyle || null;
  return frame;
}
