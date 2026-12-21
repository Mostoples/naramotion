import * as THREE from './vendor/three.module.min.js';
import { prepareAvatar, avatarAppearance, floorContacts, findFloor, contactShadows } from './avatar-details.mjs?v=20261222-c';

// Costumes and video-derived reference motion from naramotion-client. The
// source rig uses world-space rotation deltas, a neutral downward limb axis,
// and a forward direction of -Z. The website displays the same rig from +Z.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const TURN = Q().setFromAxisAngle(V(0, 1, 0), Math.PI);
const TURN_INVERSE = TURN.clone().invert();
const mappings = [
  ['HIP', 'pelvis'], ['WAIST', 'spine_01'], ['CHEST', 'spine_02'], ['UPPER_CHEST', 'spine_03'],
  ['NECK', 'neck_01'], ['HEAD', 'head'], ['LEFT_SHOULDER', 'clavicle_l'], ['RIGHT_SHOULDER', 'clavicle_r'],
  ['LEFT_UPPER_ARM', 'upperarm_l', 'lowerarm_l', [-0.17, -1, 0]],
  ['RIGHT_UPPER_ARM', 'upperarm_r', 'lowerarm_r', [0.17, -1, 0]],
  ['LEFT_LOWER_ARM', 'lowerarm_l', 'hand_l', [0, -1, 0]],
  ['RIGHT_LOWER_ARM', 'lowerarm_r', 'hand_r', [0, -1, 0]],
  ['LEFT_HAND', 'hand_l'], ['RIGHT_HAND', 'hand_r'],
  ['LEFT_UPPER_LEG', 'thigh_l', 'calf_l', [0, -1, 0]], ['RIGHT_UPPER_LEG', 'thigh_r', 'calf_r', [0, -1, 0]],
  ['LEFT_LOWER_LEG', 'calf_l', 'foot_l', [0, -1, 0]], ['RIGHT_LOWER_LEG', 'calf_r', 'foot_r', [0, -1, 0]],
  ['LEFT_FOOT', 'foot_l'], ['RIGHT_FOOT', 'foot_r'],
];
const presets = {
  pendet: [[-30, -12, 3], [-3, -12, 1], [35, -10, 2], [20, -5, -2]],
  saman: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  piring: [[5, 6, 4], [5, 6, 4], [5, 6, 4], [5, 6, 4]],
};
const library = new Map();
const pending = new Map();
let resources;
let cloneSkeleton;

function worldQuaternion(bone, quaternion) {
  const parent = bone.parent ? bone.parent.getWorldQuaternion(Q()).invert() : Q();
  bone.quaternion.copy(parent.multiply(quaternion));
  bone.updateMatrixWorld(true);
}
const position = (bone) => bone.getWorldPosition(V());
const midpoint = (a, b) => a.clone().lerp(b, 0.5);

function fingerHinges(model, suffix) {
  const hand = model.getObjectByName(`hand_${suffix}`);
  const fingers = ['index', 'middle', 'ring', 'pinky'].map((name) => [1, 2, 3].map((joint) => model.getObjectByName(`${name}_0${joint}_${suffix}`)));
  const across = position(fingers[0][0]).sub(position(fingers[3][0])).normalize();
  const direction = position(fingers[1][2]).sub(position(hand)).normalize();
  const palm = direction.clone().cross(across).normalize();
  if (position(model.getObjectByName(`thumb_01_${suffix}`)).sub(position(hand)).dot(palm) < 0) palm.negate();
  const chains = fingers.map((bones) => {
    const fingerDirection = position(bones[2]).sub(position(bones[0]));
    const axis = across.clone().multiplyScalar(Math.sign(across.clone().cross(fingerDirection).dot(palm)) || 1);
    return bones.map((bone) => ({ bone, rest: bone.quaternion.clone(), axis: axis.clone().applyQuaternion(bone.parent.getWorldQuaternion(Q()).invert()) }));
  });
  const thumb = [1, 2, 3].map((joint) => model.getObjectByName(`thumb_0${joint}_${suffix}`));
  const thumbDirection = position(thumb[2]).sub(position(thumb[0])).normalize();
  const thumbTarget = position(fingers[1][0]).sub(position(thumb[0])).normalize();
  const thumbAxis = thumbDirection.cross(thumbTarget).normalize();
  return { chains, thumb: thumb.map((bone) => ({ bone, rest: bone.quaternion.clone(), axis: thumbAxis.clone().applyQuaternion(bone.parent.getWorldQuaternion(Q()).invert()) })) };
}

// When individual finger measurements are missing, use the captured hand
// positions and orientations to estimate the grip and clap articulation.
function estimatedHands(style, bones) {
  const hands = ['l', 'r'].map((side) => {
    const wrist = bones.get(`hand_${side}`);
    const knuckle = position(bones.get(`middle_01_${side}`));
    const across = position(bones.get(`index_01_${side}`)).sub(position(bones.get(`pinky_01_${side}`))).normalize();
    const direction = knuckle.clone().sub(position(wrist)).normalize();
    const normal = direction.clone().cross(across).normalize();
    if (position(bones.get(`thumb_01_${side}`)).sub(position(wrist)).dot(normal) < 0) normal.negate();
    return { wrist, center: midpoint(position(wrist), knuckle), normal };
  });
  const between = hands[1].center.clone().sub(hands[0].center);
  const distance = between.length();
  const approach = distance > 0.0001 ? between.clone().normalize() : V(1, 0, 0);
  const clap = style === 'saman' ? 1 - THREE.MathUtils.smoothstep(distance, 0.09, 0.25) : 0;
  return hands.map((hand, side) => {
    if (style === 'saman') {
      // Straight, together fingers at a clap; relaxed fingers between claps.
      // Rotate the wrist only a little towards the other palm near contact.
      if (clap > 0.001) {
        const target = approach.clone().multiplyScalar(side === 0 ? 1 : -1);
        const correction = Q().setFromUnitVectors(hand.normal, target);
        const angle = correction.angleTo(Q());
        const weight = clap * Math.min(1, THREE.MathUtils.degToRad(22) / Math.max(angle, 0.0001));
        worldQuaternion(hand.wrist, hand.wrist.getWorldQuaternion(Q()).premultiply(Q().slerp(correction, weight)));
      }
      const contact = Math.max(clap, 1 - THREE.MathUtils.smoothstep(hand.center.distanceTo(position(bones.get('spine_03'))), 0.12, 0.32));
      return { fingers: [8, 10, 13, 17].flatMap((curl) => [curl, curl * 0.8, curl * 0.4].map((angle) => THREE.MathUtils.lerp(angle, 2, contact))), thumb: 7 * (1 - contact) };
    }
    // Piring is supported on the palm; increase the stabilising grip when the
    // plate is tilted, without curling fingers through the plate surface.
    const tilt = 1 - Math.abs(hand.normal.y);
    const grip = THREE.MathUtils.smoothstep(tilt, 0.1, 0.9);
    return { fingers: [9, 12, 15, 17].flatMap((curl) => [curl + grip * 7, curl * 0.75 + grip * 4, curl * 0.45]), thumb: 7 + grip * 7 };
  });
}

export function makeRig(model, clip, { variation = 0, visual = true } = {}) {
  const group = new THREE.Group();
  const basis = new THREE.Group(), root = new THREE.Group(), orientation = new THREE.Group();
  group.add(basis); basis.add(root); root.add(orientation);
  orientation.rotation.y = Math.PI; orientation.add(model);
  group.updateMatrixWorld(true);
  const bones = new Map();
  model.traverse((object) => {
    if (object.isBone) bones.set(object.name, object);
    if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; object.frustumCulled = false; }
  });
  const contacts = floorContacts(model, bones);
  const updateAppearance = visual ? avatarAppearance(model, variation) : null;
  const updateShadows = visual ? contactShadows(group, contacts) : null;
  const driven = mappings.map(([part, name, child, direction]) => {
    const bone = bones.get(name), source = clip.bones.indexOf(part);
    if (!bone || source < 0) throw new Error(`Missing client rig bone ${name}`);
    if (child) {
      const current = position(bones.get(child)).sub(position(bone)).normalize();
      const correction = Q().setFromUnitVectors(current, V(...direction).normalize());
      worldQuaternion(bone, bone.getWorldQuaternion(Q()).premultiply(correction));
    }
    return { source, bone };
  });
  group.updateMatrixWorld(true);
  driven.forEach((entry) => { entry.rest = entry.bone.getWorldQuaternion(Q()); });
  const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map((name) => bones.get(name));
  const ground = Math.min(...feet.map((bone) => position(bone).y));
  const knees = ['l', 'r'].map((suffix) => {
    const bone = bones.get(`calf_${suffix}`), point = position(bone);
    const length = point.distanceTo(position(bones.get(`thigh_${suffix}`))) / 0.45;
    return { bone, local: bone.worldToLocal(point.add(V(0, -0.06 * length, -0.05 * length))) };
  });
  const fingers = ['l', 'r'].map((suffix) => fingerHinges(model, suffix));
  basis.rotation.y = Math.PI;
  group.updateMatrixWorld(true);
  const rig = {
    group,
    point(name) { return position(bones.get(name)); },
    apply(frame) {
      root.position.set(frame.position[0], 0, frame.position[1]);
      group.updateMatrixWorld(true);
      const facing = basis.getWorldQuaternion(Q());
      for (const entry of driven) {
        worldQuaternion(entry.bone, facing.clone().multiply(frame.deltas[entry.source]).multiply(entry.rest));
      }
      const estimated = frame.handStyle ? estimatedHands(frame.handStyle, bones) : null;
      for (const [side, hand] of fingers.entries()) {
        for (const [finger, chain] of hand.chains.entries()) {
          for (const [joint, hinge] of chain.entries()) {
            const angle = (estimated?.[side].fingers || frame.fingers[side])[finger * 3 + joint];
            hinge.bone.quaternion.copy(hinge.rest).premultiply(Q().setFromAxisAngle(hinge.axis, THREE.MathUtils.degToRad(angle)));
          }
        }
        hand.thumb.forEach((hinge, index) => {
          const angle = (estimated?.[side].thumb || 0) * [1, 0.6, 0.3][index];
          hinge.bone.quaternion.copy(hinge.rest).premultiply(Q().setFromAxisAngle(hinge.axis, THREE.MathUtils.degToRad(angle)));
        });
      }
      // Ground the posed soles/knees against the actual stage height, including
      // when the actor has been moved into a different arena or into a group.
      group.updateMatrixWorld(true);
      const base = group.matrixWorld.elements[13];
      const floor = contacts.length ? findFloor(contacts, base) : Math.min(...feet.map((bone) => position(bone).y - base - ground),
        ...knees.map(({ bone, local }) => bone.localToWorld(local.clone()).y - base));
      root.position.y -= floor;
      group.updateMatrixWorld(true);
      updateAppearance?.(frame, clip.id);
      updateShadows?.(floor, base);
    },
  };
  return rig;
}

function blendArray(a, b, amount) {
  if (!a || !b) return a || b || null;
  return a.map((value, index) => THREE.MathUtils.lerp(value, b[index], amount));
}
function fingerAngles(clip, frame, side) {
  return presets[clip.id].flatMap((finger, index) => {
    const recorded = frame.jt?.[side];
    const curl = frame.j?.[side]?.[index] ?? frame.g?.[side] ?? 0;
    return finger.map((base, joint) => recorded ? THREE.MathUtils.clamp(recorded[index * 3 + joint], -60, 100)
      : base + [42, 55, 30][joint] * THREE.MathUtils.smoothstep(curl, 0.15, 0.85));
  });
}
function sampleFrame(clip, time) {
  const local = ((time % clip.duration) + clip.duration) % clip.duration;
  let index = Math.min(clip.frames.length - 2, Math.floor(local * clip.fps));
  while (index > 0 && clip.frames[index].t > local) index--;
  while (index + 1 < clip.frames.length - 1 && clip.frames[index + 1].t <= local) index++;
  const a = clip.frames[index], b = clip.frames[index + 1];
  const amount = THREE.MathUtils.clamp((local - a.t) / Math.max(0.0001, b.t - a.t), 0, 1);
  const deltas = a.q.map((q, i) => Q().fromArray(q).normalize().slerp(Q().fromArray(b.q[i]).normalize(), amount));
  let translation = blendArray(a.p, b.p, amount) || [0, 0];
  let fingers = [0, 1].map((side) => blendArray(fingerAngles(clip, a, side), fingerAngles(clip, b, side), amount));
  // Blend the last part of a short excerpt to the beginning for a smooth loop.
  const seam = THREE.MathUtils.smoothstep(local, clip.duration - 0.48, clip.duration);
  if (seam > 0) {
    const first = clip.frames[0];
    deltas.forEach((delta, i) => delta.slerp(Q().fromArray(first.q[i]).normalize(), seam));
    translation = blendArray(translation, first.p || [0, 0], seam);
    fingers = fingers.map((value, side) => blendArray(value, fingerAngles(clip, first, side), seam));
  }
  const blinkPosition = (local + 0.9) % 3.6;
  const blink = Math.max(0, 1 - Math.abs(blinkPosition - 0.11) / 0.11);
  return { deltas, position: translation.map((value, i) => value - clip.center[i]), fingers, blink, time, handStyle: clip.handStyle };
}

export function loadClientAvatar(id) {
  if (!Object.hasOwn(presets, id)) return Promise.resolve(false);
  if (library.has(id)) return Promise.resolve(true);
  if (pending.has(id)) return pending.get(id);
  resources ||= Promise.all([
    import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),
    import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js'),
    fetch(new URL('../assets/3d/client/motion.json', import.meta.url)).then((response) => {
      if (!response.ok) throw new Error('Client motion is unavailable');
      return response.json();
    }),
  ]).catch((error) => { resources = null; throw error; });
  const request = resources.then(async ([{ GLTFLoader }, { clone }, clips]) => {
    cloneSkeleton = clone;
    const loader = new GLTFLoader();
    const clip = clips[id];
    clip.id = id;
    clip.center = [0, 1].map((axis) => clip.frames.reduce((sum, frame) => sum + (frame.p?.[axis] || 0), 0) / clip.frames.length);
    clip.handStyle = id !== 'pendet' && !clip.frames.some((frame) => frame.jt || frame.j || frame.g) ? id : null;
    const lite = matchMedia('(max-width: 767px)').matches || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData;
    const load = (light) => loader.loadAsync(new URL(`../assets/3d/client/${light ? 'lite/' : ''}${id}.glb`, import.meta.url).href);
    const gltf = lite ? await import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js')
      .then(({ MeshoptDecoder }) => { loader.setMeshoptDecoder(MeshoptDecoder); return load(true); })
      .catch(() => load(false)) : await load(false);
    prepareAvatar(gltf.scene);
    const sampler = makeRig(cloneSkeleton(gltf.scene), clip, { visual: false });
    library.set(id, { clip, template: gltf.scene, sampler });
    return true;
  }).catch((error) => { console.warn(`Client dancer ${id} unavailable`, error.message); return false; })
    .finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

export function hasClientMotion(id) { return library.has(id); }

export function sampleClientPose(id, time) {
  const entry = library.get(id);
  if (!entry) return null;
  const { clip, sampler } = entry;
  const frame = sampleFrame(clip, time);
  sampler.apply(frame);
  const point = (name) => sampler.point(name);
  const delta = (part) => TURN.clone().multiply(frame.deltas[clip.bones.indexOf(part)]).multiply(TURN_INVERSE);
  const headRotation = delta('HEAD');
  const head = point('head').add(V(0, 0.065, 0).applyQuaternion(headRotation));
  const pose = {
    pelvis: point('pelvis'), spine: point('spine_02'), chest: point('spine_03'), neck: point('neck_01'), head,
    nose: head.clone().add(V(0, 0, 0.09).applyQuaternion(headRotation)),
    rotation: delta('HIP'), chestRotation: delta('UPPER_CHEST'), headRotation,
    clientFrame: frame,
  };
  for (const [name, side, part] of [['L', 'l', 'LEFT'], ['R', 'r', 'RIGHT']]) {
    const shoulder = point(`upperarm_${side}`), elbow = point(`lowerarm_${side}`), wrist = point(`hand_${side}`);
    const hip = point(`thigh_${side}`), knee = point(`calf_${side}`), ankle = point(`foot_${side}`);
    Object.assign(pose, {
      ['shoulder' + name]: shoulder, ['elbow' + name]: elbow, ['wrist' + name]: wrist, ['hand' + name]: point(`middle_02_${side}`),
      ['palm' + name]: V(0, 0, 1).applyQuaternion(delta(part + '_HAND')), ['curl' + name]: 0.15, ['spread' + name]: 0.06,
      ['uArm' + name]: midpoint(shoulder, elbow), ['fArm' + name]: midpoint(elbow, wrist),
      ['hip' + name]: hip, ['knee' + name]: knee, ['ankle' + name]: ankle, ['toe' + name]: point(`ball_${side}`),
      ['thigh' + name]: midpoint(hip, knee), ['shin' + name]: midpoint(knee, ankle),
    });
  }
  return pose;
}

export function swingClientArm(id, pose, suffix, swing) {
  if (!pose.clientFrame) return;
  const clip = library.get(id).clip;
  const correction = TURN_INVERSE.clone().multiply(swing).multiply(TURN);
  const side = suffix === 'L' ? 'LEFT' : 'RIGHT';
  for (const part of ['UPPER_ARM', 'LOWER_ARM', 'HAND']) pose.clientFrame.deltas[clip.bones.indexOf(`${side}_${part}`)].premultiply(correction);
}

export function createClientActor(id, variation = 0) {
  const entry = library.get(id);
  if (!entry) return null;
  const rig = makeRig(cloneSkeleton(entry.template), entry.clip, { variation });
  const markers = new THREE.Group(); rig.group.add(markers);
  const names = ['chest', 'spine', 'uArmL', 'uArmR', 'fArmL', 'fArmR', 'thighL', 'thighR', 'shinL', 'shinR', 'head'];
  const geometry = new THREE.BoxGeometry(0.042, 0.03, 0.026);
  const body = new THREE.MeshBasicMaterial({ color: 0xffda82, depthTest: false, depthWrite: false });
  const headset = new THREE.MeshBasicMaterial({ color: 0x86b6be, depthTest: false, depthWrite: false });
  const points = names.map((name) => {
    const point = new THREE.Mesh(geometry, name === 'head' ? headset : body);
    point.renderOrder = 5; markers.add(point); return point;
  });
  return {
    group: rig.group,
    update(pose, showMarkers) {
      rig.apply(pose.clientFrame);
      markers.visible = showMarkers;
      if (showMarkers) points.forEach((point, index) => point.position.copy(pose[names[index]]));
    },
  };
}
