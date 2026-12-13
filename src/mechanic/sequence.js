// The level's 0.88 camera offset and 3.630946 player scale, at half Unity units.
// Arrays contain X, eye height, Z, yaw, pitch and vertical field of view.
const height = (0.88 * 3.630946) / 2;
const small = height * 0.2;
const start = [0.82, height, 0.08, -0.346, -0.268, 75];
const low = [0.82, small, 0.08, -0.373, -0.021, 50];
const discovery = [0.22, small, 6.23, -0.045, 0.282, 50];
const standing = [0.22, height, 6.23, -0.045, -0.112, 75];
const contact = [0.47, height, 7.89, -0.45, -0.21, 69];
const exit = [-0.69, height, 7.72, 0.243, 0.038, 65];
const through = [0.48, height, 12.18, 0, 0.048, 65];

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (x) => Math.max(0, Math.min(1, x));
const interval = (t, a, b) => smooth(clamp((t - a) / (b - a)));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const wave = (t) => Math.sin(t * Math.PI);

function walk(from, to, t, steps) {
  const pose = mix(from, to, t);
  pose[1] += Math.sin(t * steps * Math.PI) * wave(t) * 0.016;
  return pose;
}

function passage(t) {
  const pose = walk(low, discovery, smooth(t), 14);
  const align = interval(t, 0, 0.44);
  const reveal = interval(t, 0.69, 1);
  pose[0] = low[0] * (1 - align) + discovery[0] * reveal;
  pose[3] = low[3] * (1 - align) + discovery[3] * reveal;
  pose[4] = low[4] * (1 - align) + discovery[4] * reveal;
  return pose;
}

// A narrow interaction graph keeps growing inside the tunnel and early pushes unreachable.
export const states = {
  normal: ['Try shrinking', 'Normal form', 'The passage is too small.', 0],
  shrunk: ['Enter passage', 'Shrunk form', 'A new path is within reach.', 1],
  boulder: ['Grow', '', 'A giant boulder blocks the portal gate. You are too small to move it.', 1],
  grown: ['Push boulder', 'Normal form restored', 'You can now move the boulder.', 2],
  portal: ['Enter portal', 'The portal has awakened', 'Your way out is open.', 3],
  complete: ['Play again', '', 'Interactive preview complete.', 4],
};

export const actions = {
  normal: ['shrunk', 930, 'Shrinking…'],
  restore: ['normal', 930, 'Restoring…'],
  shrunk: ['boulder', 3350, 'Entering…'],
  boulder: ['grown', 960, 'Growing…'],
  grown: ['portal', 5350, 'Pushing…'],
  portal: ['complete', 2470, 'Escaping…'],
};

export function sample(action, t) {
  const frame = { travel: 0, energy: 0, pulse: 0, fade: 0, lower: 0 };
  const k = smooth(t);
  switch (action) {
    case 'normal':
    case 'restore':
      frame.pose = mix(start, low, action === 'restore' ? 1 - k : k);
      frame.pulse = wave(t);
      break;
    case 'shrunk':
      frame.pose = passage(t);
      break;
    case 'boulder':
      frame.pose = mix(discovery, standing, k);
      frame.pulse = wave(t);
      break;
    case 'grown': {
      const approach = interval(t, 0, 0.21);
      const roll = interval(t, 0.21, 0.72);
      const release = interval(t, 0.24, 0.83);
      frame.pose = mix(walk(standing, contact, approach, 3), exit, release);
      // Follow the initial effort, then ease back to watch the channel clear.
      frame.pose[0] -= 0.26 * wave(roll);
      frame.pose[2] += 0.26 * wave(roll);
      frame.travel = roll;
      frame.energy = interval(t, 0.72, 1);
      frame.lower = interval(t, 0.1, 0.23) - interval(t, 0.67, 0.85);
      break;
    }
    case 'portal':
      frame.pose = walk(exit, through, k, 7);
      frame.travel = frame.energy = 1;
      frame.fade = interval(t, 0.75, 0.985);
      frame.lower = interval(t, 0.5, 0.83);
      break;
  }
  return frame;
}
