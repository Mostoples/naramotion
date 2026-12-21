import * as THREE from './vendor/three.module.min.js';
import { loadClientAvatars, hasClientMotion, sampleClientPose, swingClientArm } from './client-avatars.mjs?v=20261221-l';
export { loadClientAvatars, hasClientMotion };

// Illustrative choreography, informed by the three local dance references.
const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const midpoint = (a, b) => a.clone().lerp(b, 0.5);
const rotation = (pitch, yaw, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));

export const DANCES = {
  pendet: {
    name: 'Pendet', region: 'Bali', duration: 8,
    description: 'Balinese welcoming gestures, a lowered stance, expressive wrist turns and head movement.',
    targetY: 0.88, viewHeight: 1.97, viewWidth: 1.95,
    palette: { cloth: 0x8d252e, secondary: 0x3f6042, trim: 0xcda653 },
    // Wrist positions in torso space, followed by wrist pitch and palm turn.
    // The right hand carries the bokor while the left traces a flowing phrase.
    gestures: [
      [[0.43, 0.43, 0.20, 1.32, 0.20], [-0.30, 0.44, 0.30, 0.03, 0.80]],
      [[0.53, 0.49, 0.18, 0.72, -0.45], [-0.32, 0.57, 0.24, -0.05, 0.55]],
      [[0.36, 0.69, 0.24, -0.18, -0.35], [-0.33, 0.61, 0.25, 0.04, 0.40]],
      [[0.19, 0.57, 0.39, 0.45, 0.25], [-0.41, 0.52, 0.20, 0.03, 0.85]],
      [[0.30, 0.33, 0.42, 1.90, -0.20], [-0.32, 0.54, 0.27, -0.04, 0.55]],
      [[0.52, 0.46, 0.14, 1.35, 0.45], [-0.43, 0.61, 0.12, 0.06, 0.90]],
      [[0.46, 0.65, 0.21, 0.25, 0.40], [-0.28, 0.49, 0.35, 0.00, 0.50]],
      [[0.26, 0.55, 0.39, -0.30, -0.60], [-0.39, 0.48, 0.23, -0.03, 0.80]],
    ],
    // Pelvis height, torso turn, forward lean and side lean through the phrase.
    body: [
      [0.76, 0.03, 0.06, -0.035], [0.73, 0.18, 0.09, -0.06],
      [0.76, 0.25, 0.035, 0.06], [0.78, 0.08, 0.02, 0.02],
      [0.735, -0.18, 0.10, 0.07], [0.75, -0.26, 0.04, 0.035],
      [0.78, -0.08, 0.015, -0.07], [0.75, 0.06, 0.045, -0.04],
    ],
    // Start and end of each swing, then the planted foot's x, z and heading.
    steps: [
      [[0.045, 0.195, 0.24, 0.10, 0.28], [0.545, 0.695, 0.13, 0.02, 0.15]],
      [[0.295, 0.445, -0.23, 0.02, -0.23], [0.795, 0.945, -0.14, -0.035, -0.12]],
    ],
  },
  saman: {
    name: 'Saman', region: 'Gayo Lues, Aceh', duration: 5.4,
    description: 'Three dancers kneeling in formation, alternating thigh taps, chest strikes, claps and sways.',
    targetY: 0.53, viewHeight: 1.34, viewWidth: 2.65,
    palette: { cloth: 0x212120, secondary: 0xa4352c, trim: 0xd3ad56 },
    // Alternate thigh taps, chest strikes and claps. Wrist flexion, turn and
    // roll are timed alongside the position, from preparation to contact.
    gestures: [
      [[0.16, -0.025, 0.22, 1.67, 0, 0], [-0.16, -0.025, 0.22, 1.67, 0, 0]],
      [[0.032, 0.32, 0.34, 0, 1.57, 0], [-0.032, 0.32, 0.34, 0, 1.57, 0]],
      [[0.13, 0.30, 0.15, 0.22, 2.90, 0.58], [-0.16, -0.025, 0.22, 1.67, 0, 0]],
      [[0.16, -0.025, 0.22, 1.67, 0, 0], [-0.13, 0.30, 0.15, 0.22, 2.90, 0.58]],
      [[0.032, 0.42, 0.34, 0, 1.57, 0], [-0.032, 0.42, 0.34, 0, 1.57, 0]],
      [[0.25, 0.32, 0.25, 0.20, 0.55, 0.1], [-0.25, 0.32, 0.25, 0.20, 0.55, 0.1]],
      [[0.16, -0.025, 0.22, 1.67, 0, 0], [-0.16, -0.025, 0.22, 1.67, 0, 0]],
      [[0.032, 0.32, 0.35, 0, 1.57, 0], [-0.032, 0.32, 0.35, 0, 1.57, 0]],
      [[0.13, 0.30, 0.15, 0.22, 2.90, 0.58], [-0.15, -0.025, 0.22, 1.67, 0, 0]],
      [[0.16, -0.025, 0.22, 1.67, 0, 0], [-0.13, 0.30, 0.15, 0.22, 2.90, 0.58]],
      [[0.032, 0.44, 0.32, 0, 1.57, 0], [-0.032, 0.44, 0.32, 0, 1.57, 0]],
      [[0.22, 0.33, 0.28, 0.20, 0.55, 0.10], [-0.22, 0.33, 0.28, 0.20, 0.55, 0.10]],
      [[0.16, -0.025, 0.22, 1.67, 0, 0], [-0.16, -0.025, 0.22, 1.67, 0, 0]],
      [[0.10, 0.32, 0.16, 0.22, 2.90, 0.55], [-0.10, 0.32, 0.16, 0.22, 2.90, 0.55]],
      [[0.032, 0.36, 0.34, 0, 1.57, 0], [-0.032, 0.36, 0.34, 0, 1.57, 0]],
      [[0.23, 0.14, 0.28, 1.00, 0.40, 0.10], [-0.23, 0.14, 0.28, 1.00, 0.40, 0.10]],
    ],
    body: [
      [0.26, 0, 0.14, 0], [0.26, -0.10, 0.06, 0.20],
      [0.26, -0.17, 0.16, -0.04], [0.26, 0.14, 0.10, -0.22],
      [0.26, 0.04, 0.03, 0], [0.26, 0.13, 0.21, 0.18],
      [0.26, 0, 0.27, 0], [0.26, -0.08, 0.05, -0.19],
    ],
  },
  piring: {
    name: 'Piring', region: 'Minangkabau, West Sumatra', duration: 8,
    description: 'Minangkabau plate dance with high and low sweeps, palm rotation, quick steps and body turns.',
    targetY: 0.90, viewHeight: 2.05, viewWidth: 2.35,
    palette: { cloth: 0x242322, secondary: 0xa55b30, trim: 0xe0b261 },
    // Opposing high and low arcs, with tilting and rotating plate-bearing wrists.
    gestures: [
      [[0.24, 0.28, 0.40, 0.20, 0.20], [-0.35, 0.74, 0.23, -0.40, 0.80]],
      [[0.48, 0.38, 0.23, 0.35, 1.10], [-0.39, 0.72, 0.21, -0.28, 0.65]],
      [[0.51, 0.59, 0.18, -0.32, 1.30], [-0.31, 0.45, 0.36, 0.32, 0.40]],
      [[0.30, 0.77, 0.25, -0.42, 0.72], [-0.31, 0.20, 0.42, 0.16, 0.05]],
      [[0.38, 0.70, 0.23, -0.24, 0.55], [-0.51, 0.32, 0.20, 0.36, 1.10]],
      [[0.42, 0.43, 0.33, 0.26, 0.80], [-0.51, 0.59, 0.18, -0.31, 1.25]],
      [[0.25, 0.21, 0.43, 0.16, 0.15], [-0.33, 0.76, 0.26, -0.43, 0.75]],
      [[0.38, 0.34, 0.41, 0.31, 0.55], [-0.45, 0.63, 0.16, -0.24, 1.00]],
      [[0.49, 0.56, 0.30, -0.25, 1.15], [-0.39, 0.35, 0.34, 0.24, 0.55]],
      [[0.33, 0.77, 0.25, -0.40, 0.70], [-0.24, 0.19, 0.43, 0.14, 0.20]],
      [[0.45, 0.53, 0.21, -0.12, 1.05], [-0.49, 0.42, 0.25, 0.32, 1.20]],
      [[0.35, 0.32, 0.40, 0.28, 0.50], [-0.43, 0.68, 0.21, -0.30, 0.95]],
    ],
    body: [
      [0.76, -0.12, 0.07, -0.02], [0.705, 0.38, 0.22, -0.09],
      [0.75, 0.68, 0.10, 0.04], [0.645, 0.25, 0.28, 0.12],
      [0.735, -0.38, 0.09, 0.04], [0.76, -0.67, 0.05, -0.09],
      [0.66, -0.25, 0.27, -0.12], [0.73, 0.20, 0.12, 0.08],
      [0.75, 0.48, 0.09, 0.04], [0.65, 0.10, 0.25, -0.09],
      [0.74, -0.34, 0.11, 0.10], [0.76, -0.52, 0.03, 0.04],
    ],
    steps: [
      [[0.035, 0.135, 0.39, 0.22, 0.55], [0.365, 0.465, 0.08, 0.34, 0.10], [0.695, 0.795, 0.22, -0.02, 0.16]],
      [[0.20, 0.30, -0.40, 0.14, -0.45], [0.53, 0.63, -0.35, -0.17, -0.58], [0.865, 0.965, -0.20, 0.04, -0.20]],
    ],
  },
};

const handTracks = Object.fromEntries(Object.entries(DANCES).map(([id, dance]) =>
  [id, [0, 1].map((index) => dance.gestures.map((frame) => frame[index]))]));

// Cyclic cubic interpolation: tangents are carried through neighbouring poses
// and become zero at extrema, keeping contacts precise without snap or overshoot.
function sampleTrack(frames, phase) {
  const count = frames.length;
  const position = phase * count;
  const index = Math.floor(position);
  const u = position - index, u2 = u * u, u3 = u2 * u;
  const previous = frames[(index + count - 1) % count];
  const current = frames[index % count];
  const next = frames[(index + 1) % count];
  const following = frames[(index + 2) % count];
  const tangent = (a, b) => a * b > 0 ? 2 * a * b / (a + b) : 0;
  return current.map((value, i) => {
    const change = next[i] - value;
    const start = tangent(value - previous[i], change);
    const end = tangent(change, following[i] - next[i]);
    return (2 * u3 - 3 * u2 + 1) * value + (u3 - 2 * u2 + u) * start
      + (-2 * u3 + 3 * u2) * next[i] + (u3 - u2) * end;
  });
}

function footAt(steps, phase, clearance) {
  let index = steps.length - 1;
  for (let i = 0; i < steps.length; i++) {
    if (phase >= steps[i][0]) index = i;
  }
  const [start, end, x, z, yaw] = steps[index];
  const [, , previousX, previousZ, previousYaw] = steps[(index + steps.length - 1) % steps.length];
  const swing = phase < start ? 1 : THREE.MathUtils.clamp((phase - start) / (end - start), 0, 1);
  const travel = THREE.MathUtils.smootherstep(swing, 0, 1);
  const lift = 16 * swing * swing * (1 - swing) * (1 - swing);
  const heading = THREE.MathUtils.lerp(previousYaw, yaw, travel);
  const ankle = V(THREE.MathUtils.lerp(previousX, x, travel), 0.065 + clearance * lift,
    THREE.MathUtils.lerp(previousZ, z, travel));
  const toe = ankle.clone().add(V(0, -0.028 - 0.040 * lift * Math.cos(Math.PI * swing), 0.13).applyAxisAngle(Y, heading));
  return { ankle, toe, heading };
}

// A two-segment chain keeps elbows and knees bent without stretching the limbs.
function bendChain(start, goal, upper, lower, pole) {
  const delta = goal.clone().sub(start);
  const distance = THREE.MathUtils.clamp(delta.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
  const direction = delta.normalize();
  const end = start.clone().addScaledVector(direction, distance);
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const outward = pole.clone().addScaledVector(direction, -pole.dot(direction)).normalize();
  const middle = start.clone().addScaledVector(direction, along)
    .addScaledVector(outward, Math.sqrt(Math.max(0, upper * upper - along * along)));
  return [middle, end];
}

export function dancerPose(id, time) {
  const reference = sampleClientPose(id, time);
  if (reference) return reference;
  const dance = DANCES[id];
  const phase = ((time / dance.duration) % 1 + 1) % 1;
  const wave = phase * TAU;
  const seated = id === 'saman', piring = id === 'piring';
  const sway = -Math.sin(wave * (piring ? 3 : 2));
  const [height, yaw, pitch, roll] = sampleTrack(dance.body, phase);

  // Transfer weight to the supporting foot while the other foot lifts.
  const feet = seated ? null : dance.steps.map((steps) => footAt(steps, phase, piring ? 0.24 : 0.065));
  const pelvis = seated ? V(0, height, -0.105) : feet[1].ankle.clone().lerp(feet[0].ankle, 0.5 + sway * (piring ? 0.28 : 0.24));
  pelvis.y = height;
  const hipRotation = rotation(0, seated ? 0 : yaw * 0.62, 0);
  const lowerRotation = rotation(pitch * 0.35, yaw * 0.62, roll * 0.35 + (seated ? 0 : sway * 0.065));
  const chestRotation = rotation(pitch, yaw, roll - (seated ? 0 : sway * 0.075));
  const spine = V(0, 0.18, 0).applyQuaternion(lowerRotation).add(pelvis);
  const local = (x, y, z) => V(x, y - 0.18, z).applyQuaternion(chestRotation).add(spine);
  const neck = local(0, 0.51, 0);
  const headRotation = chestRotation.clone().multiply(rotation(
    seated ? 0.10 * Math.sin(wave * 8 - 0.35) : -pitch * 0.55 + 0.045 * Math.sin(wave * 3),
    seated ? 0.16 * Math.sin(wave * 4 - 0.3) : (piring ? 0.24 : 0.37) * Math.sin(wave * 2 - 0.4),
    -roll * 0.42 + (seated ? 0 : 0.055 * Math.sin(wave * 3 - 0.2))));
  const head = neck.clone().add(V(0, 0.13, 0).applyQuaternion(headRotation));
  const pose = { pelvis, rotation: lowerRotation, chestRotation, spine, chest: local(0, 0.36, 0), neck, head, headRotation,
    nose: head.clone().add(V(0, 0, 0.10).applyQuaternion(headRotation)) };

  for (const [i, suffix, side] of [[0, 'L', 1], [1, 'R', -1]]) {
    const [x, y, z, wristPitch, palmTurn, wristRoll = 0] = sampleTrack(handTracks[id][i], phase);
    const shoulder = local(side * (seated ? 0.17 : 0.185), 0.45, 0);
    const elbowPole = seated ? V(side * 0.50, -0.94, -0.20)
      : piring ? V(side * 0.88, -0.58 + 0.18 * Math.sin(wave * 2 + side), -0.24)
        : V(side, -0.22 + 0.32 * Math.sin(wave * 2 + side), -0.32);
    const [elbow, wrist] = bendChain(shoulder, local(x, y, z), 0.285, 0.255, elbowPole.applyQuaternion(chestRotation));
    const holdsProp = piring || (!seated && side < 0);
    let hand, palm, curl, spread;
    if (holdsProp) {
      // Keep each dish on the palm, including when the body turns.
      palm = V(side * Math.sin(wristPitch), Math.cos(wristPitch), (piring ? 0.20 : 0.055) * Math.sin(wave * 3 + side))
        .applyAxisAngle(Y, yaw).normalize();
      hand = V(side * Math.sin(palmTurn), 0, Math.cos(palmTurn)).applyAxisAngle(Y, yaw);
      hand.addScaledVector(palm, -hand.dot(palm)).normalize();
      curl = piring ? 0.10 + 0.06 * Math.sin(wave * 3 + side) : 0.08;
      spread = 0.06;
    } else {
      let wristRotation;
      if (seated) {
        const clap = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.025, 0.11);
        const chest = 1 - THREE.MathUtils.smoothstep(z, 0.16, 0.28);
        wristRotation = rotation(wristPitch, -side * palmTurn, side * wristRoll);
        curl = 0.09 + 0.15 * chest * (1 - clap);
        spread = 0.035 + 0.045 * (1 - clap);
      } else {
        wristRotation = rotation(0.24 + 0.14 * Math.sin(wave * 3), 0, -side * wristPitch)
          .multiply(new THREE.Quaternion().setFromAxisAngle(Y, palmTurn));
        curl = 0.25 + 0.20 * Math.sin(wave * 4 - 0.45);
        spread = 0.15 + 0.055 * Math.sin(wave * 4 + 0.15);
      }
      wristRotation.premultiply(chestRotation);
      hand = Y.clone().applyQuaternion(wristRotation);
      palm = V(0, 0, 1).applyQuaternion(wristRotation);
    }
    pose['shoulder' + suffix] = shoulder;
    pose['elbow' + suffix] = elbow;
    pose['wrist' + suffix] = wrist;
    pose['hand' + suffix] = wrist.clone().addScaledVector(hand, 0.09);
    pose['palm' + suffix] = palm;
    pose['curl' + suffix] = curl;
    pose['spread' + suffix] = spread;

    const hip = V(side * 0.105, 0, 0).applyQuaternion(hipRotation).add(pelvis);
    let knee, ankle, toe;
    if (seated) {
      knee = V(side * 0.145, 0.066, 0.255);
      ankle = V(side * 0.12, 0.05, -0.15);
      toe = V(side * 0.12, 0.027, -0.27);
    } else {
      const foot = feet[i];
      [knee, ankle] = bendChain(hip, foot.ankle, 0.43, 0.415,
        V(side * (piring ? 0.21 : 0.10), 0, 1).applyAxisAngle(Y, (yaw + foot.heading) * 0.5));
      toe = foot.toe.clone().add(ankle).sub(foot.ankle);
    }
    pose['hip' + suffix] = hip;
    pose['knee' + suffix] = knee;
    pose['ankle' + suffix] = ankle;
    pose['toe' + suffix] = toe;
    pose['uArm' + suffix] = midpoint(shoulder, elbow);
    pose['fArm' + suffix] = midpoint(elbow, wrist);
    pose['thigh' + suffix] = midpoint(hip, knee);
    pose['shin' + suffix] = midpoint(knee, ankle);
  }
  return pose;
}

// A sample learner follows the same illustrative phrase with a skill-dependent
// timing and arm-angle difference. This is a visualization of assessment.
export function studentDancePose(id, time, skill) {
  const error = 1 - skill;
  const pose = dancerPose(id, time - error * 0.34);
  const axis = V(0, 0, 1).applyQuaternion(pose.chestRotation);
  for (const [suffix, sign] of [['L', 1], ['R', -1]]) {
    const pivot = pose['shoulder' + suffix];
    const angle = sign * error * (0.38 + 0.20 * Math.sin(time * 1.8 + sign));
    const swing = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    for (const part of ['elbow', 'wrist', 'hand', 'uArm', 'fArm']) {
      pose[part + suffix].sub(pivot).applyQuaternion(swing).add(pivot);
    }
    pose['palm' + suffix].applyQuaternion(swing);
    swingClientArm(id, pose, suffix, swing);
  }
  return pose;
}
