import './preview.css';
import { actions, states, sample } from './sequence.js';
import { soundtrack } from './audio.js';

const root = document.querySelector('.trial');
if (root) mount(root);

function mount(root) {
  const find = (selector) => root.querySelector(selector);
  const canvas = find('canvas');
  const still = find('.trial-still');
  const next = find('.trial-next');
  const restore = find('.trial-restore');
  const reset = find('.trial-reset');
  const message = find('.trial-message');
  const status = find('#trial-status');
  const sound = soundtrack(find('.trial-sound'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  let renderer,
    state,
    motion,
    frame = sample('normal', 0);
  let intersecting = false,
    visible = false,
    raf = 0,
    last = 0,
    clock = 0,
    deadline = 0;

  function paint() {
    const view = find('.trial-view');
    view.style.setProperty('--pulse', frame.pulse);
    view.style.setProperty('--lower', frame.lower * 106 + '%');
    view.style.setProperty('--fade', state === 'complete' ? 0 : frame.fade);
    if (renderer) renderer(frame, reduce.matches ? 0 : clock / 1000);
  }

  function show(key) {
    const [label, form, description, step] = states[key];
    state = root.dataset.state = key;
    const complete = state === 'complete';
    motion = null;
    sound.next(complete);
    next.setAttribute('aria-disabled', 'false');
    find('.trial-next span').textContent = label;
    restore.hidden = state !== 'shrunk';
    reset.disabled = false;
    find('.trial-end').hidden = !complete;
    find('.trial-actions a').hidden = !complete;
    find('.trial-hand').hidden = complete;
    status.replaceChildren();
    if (form) {
      const strong = document.createElement('strong');
      strong.textContent = form;
      const separator = document.createElement('span');
      separator.className = 'vh';
      separator.textContent = ' — ';
      status.append(strong, separator);
    }
    const copy = document.createElement('span');
    copy.textContent = description;
    status.append(copy);
    root.querySelectorAll('.trial-steps li').forEach((li, i) => {
      li.classList.toggle('done', i < step);
      if (i === step) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    message.hidden = true;
    if (!renderer) {
      still.src = 'mechanic/' + (complete ? 'portal' : state) + '.webp';
      still.hidden = false;
    }
    if (complete) frame = sample('grown', 1);
    paint();
    schedule();
  }

  function schedule() {
    if (renderer && visible && !raf && state !== 'complete' && (motion || !reduce.matches)) {
      raf = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    raf = 0;
    if (!visible || !renderer) return;
    // Keep a rolling deadline so 90/120/144 Hz displays don't overdraw the preview.
    if (last && now < deadline - 0.8) return schedule();
    const period = motion ? 1000 / 60 : 1000 / 20;
    deadline = last ? Math.max(deadline + period, now) : now + period;
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    clock += dt;
    if (motion) {
      motion.elapsed += dt;
      const { action, elapsed } = motion;
      const [destination, duration] = actions[action];
      const t = reduce.matches ? 1 : Math.min(1, elapsed / duration);
      frame = sample(action, t);
      sound.update(action, t, frame.energy);
      if (action === 'grown' && t >= 0.72 && root.dataset.state !== 'awakening') {
        root.dataset.state = 'awakening';
        find('.trial-next span').textContent = 'Awakening…';
        status.textContent = 'The boulder is clear. The gate begins to glow.';
      }
      if (t === 1) show(destination);
      else paint();
    } else paint();
    schedule();
  }
  function restart() {
    if (!state) return;
    sound.reset();
    frame = sample('normal', 0);
    show('normal');
  }
  function begin(action) {
    if (!state || motion) return;
    if (action === 'complete') return restart();
    const [destination, , label] = actions[action];
    if (!renderer || reduce.matches) {
      frame = sample(action, 1);
      // Skip timed footstep trains and the long grind when motion is reduced.
      sound.update(action, 0, frame.energy);
      show(destination);
      return;
    }
    motion = { action, elapsed: 0 };
    last = 0;
    next.setAttribute('aria-disabled', 'true');
    restore.hidden = true;
    find('.trial-next span').textContent = label;
    schedule();
  }
  next.addEventListener('click', () => begin(state));
  next.addEventListener('keydown', (e) => {
    if (e.repeat && ['Enter', ' '].includes(e.key)) e.preventDefault();
  });
  restore.addEventListener('click', () => {
    if (state !== 'shrunk' || motion) return;
    next.focus({ preventScroll: true });
    begin('restore');
  });
  reset.addEventListener('click', restart);

  function updateVisibility() {
    visible = intersecting && !document.hidden;
    if (visible && renderer) paint();
    sound.visible(visible);
    last = 0;
    if (visible) schedule();
    else {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }
  document.addEventListener('visibilitychange', updateVisibility);
  new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    updateVisibility();
  }).observe(canvas.parentElement);
  reduce.addEventListener('change', () => {
    paint();
    schedule();
  });
  new ResizeObserver(() => {
    if (renderer && visible) paint();
  }).observe(canvas.parentElement);

  still.addEventListener('error', () => {
    still.hidden = true;
    message.hidden = false;
    message.textContent = 'Scene image unavailable. Use the controls to continue the story.';
    find('.trial-hand').hidden = true;
  });
  function fallback() {
    controller.abort();
    renderer = null;
    canvas.hidden = true;
    root.dataset.mode = 'stills';
    if (motion) {
      frame = sample(motion.action, 1);
      show(actions[motion.action][0]);
    } else show(state || 'normal');
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback();
  });
  const preload = new IntersectionObserver(
    async (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      preload.disconnect();
      const timeout = setTimeout(fallback, 9000);
      try {
        const { createRenderer } = await import('./renderer.js');
        const draw = await createRenderer(canvas, controller.signal);
        if (!controller.signal.aborted) {
          renderer = draw;
          root.dataset.mode = 'webgl';
          show('normal');
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          console.warn('Using still preview.', e.message);
          fallback();
        }
      } finally {
        clearTimeout(timeout);
      }
    },
    { rootMargin: '480px 0px' }
  );
  preload.observe(root);
}
