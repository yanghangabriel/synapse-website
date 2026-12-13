// World coordinates in metres, +Z into the dungeon. Keep stationary masonry in one batch.
export const radius = 1.08;
export const travel = [-2.65, 1.32];
export const gate = [0.48, 1.76, 12.1];
const tau = 2 * Math.PI;
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (p, s) => p.map((v) => v * s);
const unit = (p) => mul(p, 1 / (Math.hypot(...p) || 1));
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const mix = (a, b, t) => add(a, mul(sub(b, a), t));
const normal = (a, b, c) => unit(cross(sub(b, a), sub(c, a)));

// Little-endian mesh records: vertex/index counts, XYZ at 1/8192 unit, triangle indices.
function unpack(buffer) {
  const src = new Int16Array(buffer);
  let offset = 0;
  return Array.from({ length: 12 }, () => {
    const n = src[offset++],
      count = src[offset++];
    if (n <= 0 || count <= 0 || offset + n * 3 + count > src.length) throw Error('Incomplete prison mesh');
    const v = Array.from({ length: n }, () => [
      src[offset++] / 8192,
      src[offset++] / 8192,
      src[offset++] / 8192,
    ]);
    const i = src.subarray(offset, offset + count);
    offset += count;
    return { v, i };
  });
}

export function buildScene(buffer) {
  const [stone, aperture, ...frame] = unpack(buffer);
  const basket = frame.pop();
  const solid = [],
    effects = [];
  let seed = 7243;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  const jitter = (s) => (random() - 0.5) * s;
  const gray = () => mul([0.48 + jitter(0.055), 0.443, 0.428 + jitter(0.045)], 0.83 + random() * 0.33);
  const iron = [0.23, 0.163, 0.125],
    brass = [0.54, 0.325, 0.135],
    dark = [0.116, 0.099, 0.112];

  // Vertex format: position, normal, tint, material, aux (edge shade or sprite UV).
  function face(a, b, c, d, color, kind = 0, shade = [1, 1, 1, 1]) {
    const n = normal(a, b, c);
    const emit = (p, k) => solid.push(...p, ...n, ...color, kind, shade[k], 0);
    emit(a, 0);
    emit(b, 1);
    emit(c, 2);
    if (d) {
      emit(c, 2);
      emit(d, 3);
      emit(a, 0);
    }
  }
  function sprite(p, w, h, kind, color = [1, 1, 1], phase = random()) {
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ])
      effects.push(...p, w, h, phase, ...color, kind, u, v);
  }
  function shadow(x, z, w, d) {
    sprite([x, 0.011, z], w, d, 10);
  }
  function model(mesh, map, color, kind, smooth = 0) {
    const v = mesh.v.map(map);
    for (let j = 0; j < mesh.i.length; j += 3) {
      const tri = [v[mesh.i[j]], v[mesh.i[j + 1]], v[mesh.i[j + 2]]];
      let n = normal(...tri);
      if (smooth && n.reduce((s, x, k) => s + x * tri[0][k], 0) < 0) n = mul(n, -1);
      const tint = typeof color === 'function' ? color(j) : color;
      for (const p of tri) solid.push(...p, ...mix(n, unit(p), smooth), ...tint, kind, 1, 0);
    }
  }

  // Build the bevel as two irregular chamfered octagons so joints catch raking light.
  function slab(center, w, h, depth, axis = 2, color = gray(), bevel = 0.037, kind = 0) {
    const b = Math.min(bevel, w * 0.17, h * 0.17, depth * 0.4);
    const point = (x, y, z) => add(center, axis === 2 ? [x, y, z] : axis === 1 ? [x, -z, y] : [-z, y, x]);
    const rim = [];
    for (let i = 0; i < 4; i++) {
      const sx = [1, 1, -1, -1][i],
        sy = [-1, 1, 1, -1][i],
        corner = b * (0.6 + random() * 1.8);
      for (const flip of [i % 2, 1 - (i % 2)]) {
        const x = sx * (w * 0.5 - (flip ? 0 : corner)),
          y = sy * (h * 0.5 - (flip ? corner : 0));
        const inset = b * (0.55 + 0.85 * random());
        rim.push([
          point(x, y, depth),
          point(x, y, inset),
          point(x - sx * inset, y - sy * inset, jitter(b * 0.45)),
        ]);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = rim[i],
        c = rim[(i + 1) % 8];
      face(a[0], c[0], c[1], a[1], color, kind, [0.27, 0.27, 0.67, 0.67]);
      face(a[1], c[1], c[2], a[2], color, kind, [0.6, 0.6, 1, 1]);
      face(a[2], c[2], center, null, color, kind, [0.92, 0.92, 1]);
    }
  }
  function beam(a, b, r, color = iron, kind = 1, sides = 7) {
    const v = unit(sub(b, a));
    const u = unit(cross(v, Math.abs(v[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    const w = cross(u, v);
    const off = (i) => add(mul(u, r * Math.cos((tau * i) / sides)), mul(w, r * Math.sin((tau * i) / sides)));
    for (let i = 0; i < sides; i++) {
      const o = off(i),
        p = off(i + 1);
      face(add(a, o), add(b, o), add(b, p), add(a, p), color, kind);
    }
  }
  function loop(center, u, v, r, color = iron, n = 14) {
    const at = (i) => add(center, add(mul(u, Math.cos((tau * i) / n)), mul(v, Math.sin((tau * i) / n))));
    for (let i = 0; i < n; i++) beam(at(i), at(i + 1), r, color, 1, 6);
  }
  function wall(left, right, bottom, top, z, axis = 2) {
    for (let y = bottom; y < top - 0.01; ) {
      const height = Math.min(top - y, 0.41 + random() * 0.18);
      let x = left;
      while (x < right - 0.01) {
        let w = Math.min(right - x, 0.54 + random() * 0.61);
        if (right - x - w < 0.29) w = right - x;
        const depth = z + jitter(0.056);
        slab(
          axis === 2 ? [x + w / 2, y + height / 2, depth] : [depth, y + height / 2, x + w / 2],
          w - 0.009,
          height - 0.011,
          0.29,
          axis
        );
        x += w;
      }
      y += height;
    }
    const p = (x, y) => (axis === 2 ? [x, y, z + 0.13] : [z - 0.13, y, x]);
    face(p(left, bottom), p(right, bottom), p(right, top), p(left, top), dark);
  }
  // Floor stretches through both rooms. A flat strip under the stone prevents bumps in its channel.
  face([-6, -0.045, -2], [6, -0.045, -2], [6, -0.045, 14], [-6, -0.045, 14], dark);
  for (let z = -1; z < 13; ) {
    const h = 0.68 + random() * 0.32,
      width = z < 5 ? 3.5 : 5.6;
    for (let x = -width - random(); x < width; ) {
      const w = 0.69 + random() * 0.68;
      slab([x + w / 2, z > 7 ? 0 : jitter(0.007), z + h / 2], w - 0.009, h - 0.008, 0.14, 1, gray(), 0.022);
      x += w;
    }
    z += h;
  }
  wall(-3.1, -0.65, 0, 0.97, 3.38);
  wall(0.65, 3.8, 0, 0.97, 3.38);
  wall(-3.1, 3.8, 0.97, 5.4, 3.38);
  wall(-1, 3.45, 0, 0.77, -2.52, 0);
  wall(-1, 3.45, 3.03, 5.2, -2.52, 0);
  wall(-1, 0.68, 0.77, 3.03, -2.52, 0);
  wall(2.85, 3.45, 0.77, 3.03, -2.52, 0);
  // Deep window reveal with an iron grille and cold sky.
  for (let y of [0.77, 3.04]) slab([-2.48, y, 1.76], 0.84, 2.41, 0.21, 1, gray());
  for (let y = 0.02; y < 0.67; y += 0.32) slab([-2.39, y + 0.13, 1.75], 2.35, 0.315, 0.26, 0);
  for (const z of [0.69, 2.83])
    for (let i = 0; i < 5; i++) slab([-2.425, 0.97 + i * 0.45, z], 0.33, 0.445, 0.49, 0);
  for (let z = 0.72; z < 2.91; z += 0.32) beam([-2.29, 0.75, z], [-2.29, 3.14, z], 0.036);
  for (let y of [1.34, 2.42]) beam([-2.29, y, 0.56], [-2.29, y, 3.1], 0.045);
  face([-3.4, -1, -2], [-3.4, -1, 4], [-3.4, 6, 4], [-3.4, 6, -2], [0.25, 0.31, 0.46], 6);
  // Side returns are reflected in X so that the decorated faces point inwards.
  function side(x, start, end, top) {
    const from = solid.length;
    wall(start, end, 0, top, -Math.abs(x), 0);
    if (x > 0)
      for (let i = from; i < solid.length; i += 12) {
        solid[i] *= -1;
        solid[i + 3] *= -1;
      }
  }
  side(3.42, -0.5, 3.5, 5);
  for (const s of [-1, 1]) {
    side(s * 0.63, 3.55, 5.52, 0.98);
    for (let j = 0; j < 2; j++) slab([s * 0.725, 0.172 + 0.35 * j, 3.245], 0.267, 0.345, 0.35);
    side(s * 5.05, 5.4, 13.2, 6);
    for (const x of [2.38, 3.91]) {
      for (let i = 0; i < 9; i++) slab([s * x, 0.32 + i * 0.64, 11.98], 0.62, 0.635, 0.72);
      for (const y of [0.18, 0.48, 3.81, 4.2]) slab([s * x, y, 11.82], 0.83, 0.218, 0.75, 2, gray(), 0.035);
    }
  }
  for (let z = 3.35; z < 5.47; z += 0.51) {
    face([-0.71, 0.933, z], [0.71, 0.933, z], [0.71, 0.933, z + 0.52], [-0.71, 0.933, z + 0.52], gray());
  }
  // Chipped radial stones around the low arch.
  const arch = (a, outer, z) => [
    (outer ? 0.887 : 0.595) * Math.cos(a),
    0.59 + (outer ? 0.579 : 0.326) * Math.sin(a),
    z,
  ];
  for (let i = 0; i < 11; i++) {
    const a = (i * Math.PI) / 11,
      b = ((i + 1) * Math.PI) / 11,
      z = 3.19 + jitter(0.1);
    const p = arch(a, false, z),
      q = arch(b, false, z),
      r = arch(b, true, z),
      s = arch(a, true, z);
    const col = mul(gray(), 1.17);
    const center = mul(add(add(p, q), add(r, s)), 0.25);
    const points = [p, q, r, s],
      inset = points.map((v) => add(mix(v, center, 0.17), [0, 0, -0.033]));
    face(...inset, col);
    points.forEach((v, j) => {
      const next = (j + 1) % 4;
      face(v, points[next], inset[next], inset[j], col, 0, [0.49, 0.57, 1, 1]);
    });
    face(p, q, arch(b, false, 3.68), arch(a, false, 3.68), col);
    face(r, s, arch(a, true, 3.49), arch(b, true, 3.49), col);
    face(p, s, arch(a, true, 3.53), arch(a, false, 3.53), col);
    face(q, r, arch(b, true, 3.53), arch(b, false, 3.53), col);
  }
  wall(-5.5, 5.5, 0, 6.5, 12.8);
  face([-6, 5.25, 4], [6, 5.25, 4], [6, 5.25, 14], [-6, 5.25, 14], dark);

  function hanging(x, y, z, count) {
    for (let i = 0; i < count; i++)
      loop(
        [x, y + i * 0.148, z],
        i % 2 ? [0.061, 0, 0.024] : [0.014, 0, 0.063],
        [0, 0.104, 0],
        0.017,
        iron,
        10
      );
    loop([x, y - 0.2, z], [0.116, 0, 0.024], [0, 0.126, 0], 0.026);
    beam([x, y - 0.09, z], [x, y - 0.15, z], 0.045);
    shadow(x, z, 0.18, 0.16);
  }
  hanging(-0.785, 1.27, 2.6, 23);
  hanging(1.95, 1.08, 2.99, 26);
  hanging(-3.19, 1.08, 10.93, 22);
  hanging(3.4, 1.68, 11.02, 20);
  // Broken cuff and chain in the foreground.
  for (let i = 0; i < 10; i++) {
    const x = -0.42 - i * 0.175,
      z = 1.235 - i * 0.047;
    loop(
      [x, i % 2 ? 0.066 : 0.031, z],
      [0.128, 0, 0.055],
      i % 2 ? [0, 0.05, 0] : [-0.028, 0, 0.061],
      0.021,
      iron,
      10
    );
    shadow(x, z, 0.18, 0.1);
  }
  for (let i = 0; i < 20; i++) {
    const cuff = (a, y, r = 0.196) => [-0.145 + r * Math.cos(a), y, 1.315 + r * Math.sin(a)];
    const a = 0.48 + i * 0.261,
      b = a + 0.261;
    face(cuff(a, 0), cuff(b, 0), cuff(b, 0.135), cuff(a, 0.135), iron, 1);
    beam(cuff(a, 0.135), cuff(b, 0.135), 0.012, brass);
    beam(cuff(a, 0.012), cuff(b, 0.012), 0.012);
    if (!(i % 4)) beam(cuff(a, 0.068, 0.193), cuff(a, 0.068, 0.216), 0.021, brass);
  }
  shadow(-0.145, 1.315, 0.29, 0.27);
  function rubble(x, z, r) {
    const p = [x, 0.012, z],
      col = gray();
    const rim = Array.from({ length: 7 }, (_, i) =>
      add(p, [Math.cos((i * tau) / 7) * r * (1 + jitter(0.45)), 0, Math.sin((i * tau) / 7) * r])
    );
    const cap = rim.map((v) => add(mix(p, v, 0.63), [r * 0.1, r * (0.68 + jitter(0.35)), 0]));
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7;
      face(rim[i], rim[j], cap[j], cap[i], col, 0, [0.36, 0.37, 1, 1]);
      face(cap[i], cap[j], add(p, [r * 0.14, r * 0.82, 0]), null, col);
    }
    shadow(x, z, r * 1.54, r * 1.41);
  }
  for (let i = 0; i < 135; i++) {
    const side = i % 2 ? -1 : 1,
      large = i % 7 === 0;
    const x = side * (0.84 + random() * 1.6),
      z = 3.12 - random() ** 2 * 2.16;
    rubble(x, z, (large ? 0.094 : 0.014) + random() ** 3 * (large ? 0.27 : 0.058));
    if (i < 70) rubble(side * (2.33 + random() * 2.26), 6 + random() * 2.35, 0.035 + random() ** 3 * 0.28);
  }
  for (const p of [
    [0.43, 1.51, 0.098],
    [0.59, 1.73, 0.06],
    [0.37, 1.78, 0.036],
    [-0.29, 1.94, 0.051],
    [0.7, 2.1, 0.03],
  ])
    rubble(...p);
  // Hanging roots, folded ivy leaves and branching side shoots.
  function vine(x, y, z, len) {
    let p = [x, y, z];
    for (let j = 0; j < len; j++) {
      const q = add(p, [jitter(0.137), -0.109, jitter(0.028)]);
      beam(p, q, 0.009, [0.181, 0.155, 0.08], 0, 4);
      if (random() < 0.84) {
        const s = j % 2 ? 1 : -1,
          col = mul([0.21, 0.277, 0.148], 0.62 + random() * 0.88);
        const end = add(q, [s * (0.052 + random() * 0.09), -0.207, -0.057]);
        const mid = add(mix(q, end, 0.46), [0, 0, -0.043]);
        for (const d of [-1, 1]) {
          const tip = add(mid, [d * 0.073, s * d * 0.032, 0.032]);
          const shoulder = add(mix(q, tip, 0.57), [d * 0.028, 0.017, 0]);
          const notch = add(mix(mid, tip, 0.78), [0, -0.022, 0]);
          face(q, shoulder, mid, null, col);
          face(shoulder, tip, mid, null, col);
          face(mid, tip, notch, null, col);
          face(mid, notch, end, null, col);
        }
      }
      p = q;
    }
  }
  for (let i = 0; i < 9; i++) {
    vine(1.12 + random() * 0.99, 4, 3.09, 17 + random() * 18);
    vine(-2.32 + random() * 0.55, 3.7, 3.14, 8 + random() * 12);
    vine((i % 2 ? 1 : -1) * (2 + random() * 1.15), 5.25, 11.65, 5 + random() * 26);
  }
  for (const [x, y, z, k] of [
    [-1.58, 1.4, 3.31, 0.93],
    [-2.41, 1.49, 11.92, 1],
    [2.41, 1.49, 11.92, 1],
  ]) {
    model(
      basket,
      ([u, v, w]) => [x + k * u, y + k * v, z - k * w],
      (i) => (i < 3720 ? iron : i < 5580 ? brass : i < 6216 ? dark : [1, 0.36, 0.05]),
      1
    );
    const o = [x, y + 0.51 * k, z - 0.49 * k];
    sprite(add(o, [0, 0.17, 0]), 0.95, 0.95, 11);
    for (let j = 0; j < 7; j++)
      sprite(
        add(o, [jitter(0.19) * k, 0.224 * k, jitter(0.16)]),
        0.117 * k,
        (0.26 + random() * 0.14) * k,
        12
      );
    for (let j = 0; j < 12; j++) sprite(o, 0.009, 0.019, 13);
  }
  const place = ([x, y, z]) => add(gate, [x * 0.72, y * 0.72, -z * 0.72]);
  model(aperture, place, [1, 1, 1], 4);
  frame.forEach((m, i) => {
    model(m, place, mul([0.41, 0.394, 0.46], 0.8 + random() * 0.33), 3);
    const p = place(mul(m.v.reduce(add), 1 / m.v.length));
    const a = ((4 - i) * Math.PI) / 9;
    // Inlaid cardinal marks sit on the fronts of the nine original fragments.
    const glyph = (u, v) => [
      p[0] + u * Math.cos(a) + v * Math.sin(a),
      p[1] + v * Math.cos(a) - u * Math.sin(a),
      gate[2] - 0.365,
    ];
    for (const s of [-1, 1]) {
      beam(glyph(0, 0.165), glyph(s * 0.084, 0), 0.012, brass, 5);
      beam(glyph(0, -0.165), glyph(s * 0.084, 0), 0.012, brass, 5);
    }
    beam(glyph(0, -0.071), glyph(0, 0.071), 0.015, brass, 5);
    sprite(glyph(0, 0), 0.275, 0.31, 14);
    shadow(p[0], gate[2], 0.54, 0.5);
  });
  model(stone, (p) => mul(p, 2 * radius), [0.43, 0.421, 0.398], 2, 0.46);
  for (let i = 0; i < 91; i++) sprite([0, 0, 0], 0.009 + random() * 0.019, 0.017 + random() * 0.02, 15);
  for (let i = 0; i < 42; i++) sprite([0, 0, 0], 0.05 + random() * 0.158, 0.06 + random() * 0.12, 16);
  for (let i = 0; i < 28; i++) sprite([0, 0, 0], 0.014 + random() * 0.019, 0.013 + random() * 0.014, 17);
  for (let i = 0; i < 65; i++)
    sprite([jitter(4.5), random() * 2.8, random() * 5.4], 0.004 + random() * 0.006, 0.008, 18);

  // For a faceted mesh the true support height changes throughout the roll.
  const distance = Math.hypot(...travel),
    ux = travel[0] / distance,
    uz = travel[1] / distance;
  function roll(t) {
    const angle = (distance * t) / radius,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const y = Math.max(...stone.v.map(([x, y, z]) => (s * (ux * x + uz * z) - c * y) * 2 * radius));
    return { center: [-0.54 + travel[0] * t, y, 9.28 + travel[1] * t], rotation: [ux, uz, s, c] };
  }
  return { vertices: new Float32Array(solid.concat(effects)), opaque: solid.length / 12, roll };
}
