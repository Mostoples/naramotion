import {
  Builder, ByteBuffer, MessageBundle, MessageBundleT,
  StartDataFeedT, DataFeedConfigT, DataFeedMessage, DataFeedMessageHeaderT,
  DeviceDataMaskT, TrackerDataMaskT, BodyPart, TrackerStatus,
} from './vendor/solarxr-protocol.mjs';

// SolarXR data feed, as used by the Nara Motion client and SlimeVR v21.1.0.
// Request physical tracker data and the server's solved skeleton in one read-only feed.
export function startDataFeed(rate = 20) {
  const trackerMask = new TrackerDataMaskT();
  Object.assign(trackerMask, {
    info: true, status: true, rotation: true, rotationReferenceAdjusted: true,
    rawAcceleration: true, rawAngularVelocity: true, rawMagneticVector: true,
    linearAcceleration: true, tps: true,
  });
  const mask = new DeviceDataMaskT(trackerMask, true);
  const config = new DataFeedConfigT(Math.round(1000 / rate), mask);
  config.boneMask = true;
  const start = new StartDataFeedT([config]);
  const message = new DataFeedMessageHeaderT(DataFeedMessage.StartDataFeed, start);
  const bundle = new MessageBundleT([message]);
  const builder = new Builder(256);
  builder.finish(bundle.pack(builder));
  return builder.asUint8Array();
}

const PART = {
  [BodyPart.HEAD]: 'head',
  [BodyPart.UPPER_CHEST]: 'torso', [BodyPart.CHEST]: 'torso',
  [BodyPart.HIP]: 'abdomen', [BodyPart.WAIST]: 'abdomen',
  [BodyPart.LEFT_UPPER_ARM]: 'uArmL', [BodyPart.RIGHT_UPPER_ARM]: 'uArmR',
  [BodyPart.LEFT_LOWER_ARM]: 'fArmL', [BodyPart.RIGHT_LOWER_ARM]: 'fArmR',
  [BodyPart.LEFT_UPPER_LEG]: 'thighL', [BodyPart.RIGHT_UPPER_LEG]: 'thighR',
  [BodyPart.LEFT_LOWER_LEG]: 'shinL', [BodyPart.RIGHT_LOWER_LEG]: 'shinR',
};
const priorities = { [BodyPart.UPPER_CHEST]: 1, [BodyPart.CHEST]: 2, [BodyPart.HIP]: 1, [BodyPart.WAIST]: 2 };

function vector(value, factor = 1) {
  if (!value) return null;
  const v = [value.x, value.y, value.z];
  return v.every(Number.isFinite) ? v.map((x) => x * factor) : null;
}

function quaternion(value) {
  if (!value) return null;
  const q = [value.w, value.x, value.y, value.z];
  if (!q.every(Number.isFinite)) return null;
  const length = Math.hypot(...q);
  return length >= 0.5 && length <= 1.5 ? q.map((v) => v / length) : null;
}

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (a, n) => a.map((v) => v * n);
const mid = (a, b) => scale(add(a, b), 0.5);
const distance = (a, b) => Math.hypot(...sub(a, b));

function rotate(q, v) {
  const [w, x, y, z] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}

function poseFromBones(bones) {
  // SlimeVR bone rotations use -Y for the tail. Bone endpoints are supplied
  // in world coordinates; the preview centres the skeleton around its pelvis.
  const byPart = new Map();
  for (const b of bones) {
    const head = vector(b.headPositionG), q = quaternion(b.rotationG);
    if (!head || !q || head.some((p) => Math.abs(p) > 1000) || !(b.boneLength >= 0 && b.boneLength < 2)) continue;
    byPart.set(b.bodyPart, { head, tail: add(head, rotate(q, [0, -b.boneLength, 0])), q });
  }
  const required = [
    BodyPart.HEAD, BodyPart.UPPER_CHEST, BodyPart.CHEST, BodyPart.WAIST, BodyPart.HIP,
    BodyPart.LEFT_UPPER_ARM, BodyPart.RIGHT_UPPER_ARM, BodyPart.LEFT_LOWER_ARM, BodyPart.RIGHT_LOWER_ARM,
    BodyPart.LEFT_UPPER_LEG, BodyPart.RIGHT_UPPER_LEG, BodyPart.LEFT_LOWER_LEG, BodyPart.RIGHT_LOWER_LEG,
  ];
  if (!required.every((part) => byPart.has(part))) return null;
  const get = (part) => byPart.get(part);
  const head = get(BodyPart.HEAD), hip = get(BodyPart.HIP);
  const J = {
    head: head.head[1] - get(BodyPart.UPPER_CHEST).head[1] > 0.08
      ? head.head : add(get(BodyPart.UPPER_CHEST).head, rotate(head.q, [0, 0.20, 0])),
    nose: null,
    neck: get(BodyPart.UPPER_CHEST).head, chest: get(BodyPart.CHEST).head,
    spine: get(BodyPart.WAIST).head, pelvis: hip.tail,
  };
  J.nose = add(J.head, rotate(head.q, [0, 0, -0.09]));
  for (const [side, upperArm, lowerArm, hand, upperLeg, lowerLeg, foot] of [
    ['L', BodyPart.LEFT_UPPER_ARM, BodyPart.LEFT_LOWER_ARM, BodyPart.LEFT_HAND, BodyPart.LEFT_UPPER_LEG, BodyPart.LEFT_LOWER_LEG, BodyPart.LEFT_FOOT],
    ['R', BodyPart.RIGHT_UPPER_ARM, BodyPart.RIGHT_LOWER_ARM, BodyPart.RIGHT_HAND, BodyPart.RIGHT_UPPER_LEG, BodyPart.RIGHT_LOWER_LEG, BodyPart.RIGHT_FOOT],
  ]) {
    const u = get(upperArm), f = get(lowerArm), th = get(upperLeg), sh = get(lowerLeg);
    J['shoulder' + side] = u.head; J['elbow' + side] = u.tail;
    // A controller can reverse the lower arm's parent; use the endpoint near the elbow.
    J['wrist' + side] = distance(f.head, u.tail) < distance(f.tail, u.tail) ? f.tail : f.head;
    const h = get(hand);
    J['hand' + side] = h ? (distance(h.head, J['wrist' + side]) < distance(h.tail, J['wrist' + side]) ? h.tail : h.head)
      : add(J['wrist' + side], scale(sub(J['wrist' + side], u.tail), 0.32));
    J['hip' + side] = th.head; J['knee' + side] = sh.head; J['ankle' + side] = sh.tail;
    J['toe' + side] = get(foot)?.tail || add(sh.tail, [0, -0.025, -0.1]);
    J['uArm' + side] = mid(J['shoulder' + side], J['elbow' + side]);
    J['fArm' + side] = mid(J['elbow' + side], J['wrist' + side]);
    J['thigh' + side] = mid(J['hip' + side], J['knee' + side]);
    J['shin' + side] = mid(J['knee' + side], J['ankle' + side]);
  }
  const origin = J.pelvis;
  // Rotate the neutral -Z heading to match the Studio's +Z-facing view.
  const floor = Math.min(J.ankleL[1], J.ankleR[1], J.toeL[1], J.toeR[1]);
  return Object.fromEntries(Object.entries(J).map(([key, [x, y, z]]) => [key, [origin[0] - x, y - floor + 0.04, origin[2] - z]]));
}

export function readDataFeed(bytes) {
  const bundle = MessageBundle.getRootAsMessageBundle(new ByteBuffer(bytes)).unpack();
  const frames = [];
  for (const header of bundle.dataFeedMsgs) {
    if (header.messageType !== DataFeedMessage.DataFeedUpdate || !header.message) continue;
    const update = header.message;
    const nodes = {};
    const picked = {};
    for (const device of update.devices) {
      for (const tracker of device.trackers) {
        const { info, status } = tracker;
        if (!info || info.isComputed || status !== TrackerStatus.OK) continue;
        const id = info.isHmd ? 'head' : PART[info.bodyPart];
        if (!id || (id === 'head' ? !info.isHmd : !info.isImu)) continue;
        const priority = priorities[info.bodyPart] || 1;
        if (picked[id] && picked[id] >= priority) continue;
        const adjusted = quaternion(tracker.rotationReferenceAdjusted);
        const q = adjusted || quaternion(tracker.rotation);
        if (!q) continue;
        const rawAcc = vector(tracker.rawAcceleration);
        const linearAcc = vector(tracker.linearAcceleration);
        nodes[id] = {
          q, adjusted: !!adjusted,
          acc: id === 'head' ? null : rawAcc || linearAcc,
          accKind: rawAcc ? 'raw' : linearAcc ? 'linear' : null,
          gyr: id === 'head' ? null : vector(tracker.rawAngularVelocity, 180 / Math.PI),
          mag: id === 'head' ? null : vector(tracker.rawMagneticVector, 0.1), // mG to µT
          tps: Number.isFinite(tracker.tps) && tracker.tps > 0 ? tracker.tps : null,
          headset: !!info.isHmd,
        };
        picked[id] = priority;
      }
    }
    frames.push({ nodes, pose: poseFromBones(update.bones) });
  }
  return frames;
}

export class LiveTracker {
  constructor(onState, onFrame) {
    this.onState = onState;
    this.onFrame = onFrame;
    this.socket = null;
    this.timer = null;
  }

  connect(address) {
    const url = new URL(address);
    if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password || url.hash) throw new Error('Enter a valid ws:// or wss:// tracker address.');
    this.disconnect();
    const socket = new WebSocket(url.href);
    this.socket = socket;
    socket.binaryType = 'arraybuffer';
    this.onState('connecting');
    this.timer = setTimeout(() => {
      if (this.socket !== socket || socket.readyState !== WebSocket.CONNECTING) return;
      this.disconnect();
      this.onState('error');
    }, 10000);
    socket.onopen = () => {
      if (this.socket !== socket) return;
      clearTimeout(this.timer);
      socket.send(startDataFeed());
      this.onState('waiting');
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket || !(event.data instanceof ArrayBuffer) || event.data.byteLength > 2_000_000) return;
      try {
        for (const frame of readDataFeed(new Uint8Array(event.data))) this.onFrame(frame);
      } catch (error) {
        console.warn('Could not decode the SolarXR data feed', error);
        this.onState('invalid');
      }
    };
    socket.onerror = () => { if (this.socket === socket) this.onState('error'); };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      clearTimeout(this.timer);
      this.socket = null;
      this.onState('closed');
    };
  }

  disconnect() {
    clearTimeout(this.timer);
    if (!this.socket) return;
    const socket = this.socket;
    this.socket = null;
    if (socket.readyState < WebSocket.CLOSING) socket.close();
  }
}
