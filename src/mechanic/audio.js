// Only constructed from the sound button. Sound never gates gameplay.
const cues = {
  normal: [[0, 'shrink', 0.55]],
  restore: [[0, 'grow', 0.55]],
  boulder: [[0, 'grow', 0.55]],
  shrunk: Array.from({ length: 9 }, (_, i) => [0.12 + i * 0.094, i % 2 ? 'step' : 'step2', 0.29, 1.2]),
  grown: [
    [0.06, 'step', 0.48],
    [0.144, 'step2', 0.52],
    [0.21, 'roll', 0.57, 0.85, 2.78],
    [0.702, 'impact', 0.65, 0.82],
    [0.78, 'activate', 0.47, 0.85],
  ],
  portal: [
    [0.12, 'step', 0.46],
    [0.29, 'step2', 0.47],
    [0.46, 'step', 0.46],
    [0.63, 'step2', 0.46],
    [0.73, 'cross', 0.6, 0.72],
  ],
};

export function soundtrack(button) {
  let context,
    bus,
    rift,
    active = false,
    visible = true,
    finished = false;
  let revision = 0,
    last = -1,
    energy = 0;
  const buffers = new Map();
  function load(name) {
    if (!buffers.has(name)) {
      const file = fetch(`mechanic/audio/${name}.mp3`)
        .then((r) => {
          if (!r.ok) throw Error(name);
          return r.arrayBuffer();
        })
        .then((bytes) => context.decodeAudioData(bytes))
        .catch(() => null);
      buffers.set(name, file);
    }
    return buffers.get(name);
  }
  async function play(name, volume, rate = 1, duration = 0, loop = false) {
    const id = revision;
    const buffer = await load(name);
    if (!buffer || !active || id !== revision) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.loop = loop;
    source.connect(gain).connect(bus);
    gain.gain.value = volume;
    source.start();
    if (name === 'rift') rift = gain;
    if (duration) {
      const end = context.currentTime + duration;
      gain.gain.setValueAtTime(volume, end - 0.32);
      gain.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    }
  }
  function sync() {
    if (!context) return;
    if (visible && active && !finished) context.resume().catch(unavailable);
    else context.suspend().catch(() => {});
  }
  function stop() {
    revision++;
    if (bus) bus.disconnect();
    rift = bus = null;
    if (context) {
      context.close().catch(() => {});
      context = null;
    }
  }
  function unavailable() {
    active = false;
    stop();
    button.disabled = true;
    button.title = 'Sound unavailable';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', 'false');
  }
  function ambience() {
    if (!active) return;
    context = new AudioContext();
    bus = context.createGain();
    bus.connect(context.destination);
    sync();
    play('room', 0.2, 1, 0, true);
    play('fire', 0.17, 1, 0, true);
    play('rift', energy * 0.31, 1, 0, true);
    for (const events of Object.values(cues)) for (const [, name] of events) load(name);
  }
  button.addEventListener('click', () => {
    active = !active;
    button.setAttribute('aria-pressed', String(active));
    button.title = active ? 'Turn sound off' : 'Turn sound on';
    if (active) {
      try {
        ambience();
      } catch {
        unavailable();
      }
    } else stop();
  });
  return {
    visible(value) {
      visible = value;
      sync();
    },
    update(action, t, power) {
      energy = power;
      if (rift) rift.gain.setTargetAtTime(energy * 0.31, context.currentTime, 0.11);
      if (active) for (const [at, ...args] of cues[action]) if (at > last && at <= t) play(...args);
      last = t;
    },
    next(complete = false) {
      last = -1;
      finished = complete;
      sync();
    },
    reset() {
      stop();
      energy = 0;
      last = -1;
      finished = false;
      try {
        ambience();
      } catch {
        unavailable();
      }
    },
  };
}
