import vertex from './dungeon.vert?raw';
import fragment from './dungeon.frag?raw';
import { buildScene, gate } from './scene.js';

function programFor(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
    throw Error(logs.join(' ') + gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  return (name) => gl.getUniformLocation(program, name);
}

export async function createRenderer(canvas, signal) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
  if (!gl) throw Error('WebGL 2 unavailable');
  const load = async (name) => {
    const response = await fetch(`mechanic/${name}`, { signal });
    if (!response.ok) throw Error(name);
    return response;
  };
  const [mesh, texture] = await Promise.all([
    load('prison.bin').then((r) => r.arrayBuffer()),
    load('stone.webp')
      .then((r) => r.blob())
      .then(createImageBitmap),
  ]);
  const { vertices, opaque, roll } = buildScene(mesh);
  const uniform = programFor(gl);
  const loc = Object.fromEntries(
    'eye angles focal aspect resolution rock rotation time activation pulse roll'
      .split(' ')
      .map((k) => [k, uniform(k)])
  );
  gl.uniform3fv(uniform('gate'), gate);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  let offset = 0;
  [3, 3, 3, 1, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 48, offset);
    offset += size * 4;
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture);
  texture.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0.08, 0.065, 0.109, 1);
  return ({ pose, travel, energy, pulse }, time) => {
    const size = Math.min(devicePixelRatio, 1.65, 1240 / Math.max(1, canvas.clientWidth));
    const w = Math.max(1, Math.round(canvas.clientWidth * size));
    const h = Math.max(1, Math.round(canvas.clientHeight * size));
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const [x, y, z, yaw, pitch, fov] = pose;
    const { center, rotation } = roll(travel);
    gl.uniform3f(loc.eye, x, y, z);
    gl.uniform2f(loc.angles, yaw, pitch);
    gl.uniform1f(loc.focal, 1 / Math.tan((fov * Math.PI) / 360));
    gl.uniform1f(loc.aspect, w / h);
    gl.uniform2f(loc.resolution, w, h);
    gl.uniform3fv(loc.rock, center);
    gl.uniform4fv(loc.rotation, rotation);
    gl.uniform1f(loc.time, time);
    gl.uniform1f(loc.activation, energy);
    gl.uniform1f(loc.pulse, pulse);
    gl.uniform1f(loc.roll, travel);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, opaque);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, opaque, vertices.length / 12 - opaque);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
