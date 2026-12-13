
import './mechanic/preview.js';

// Original visual & interactive page behaviors
const rm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const io = new IntersectionObserver(
  (entries) =>
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    }),
  { threshold: 0.2 }
);
document.querySelectorAll('.rv,.beat').forEach((el) => io.observe(el));

const bar = document.getElementById('bar');
const down = document.getElementById('down');
const glow = document.getElementById('torch');

addEventListener(
  'scroll',
  () => {
    const h = document.documentElement;
    const maxScroll = h.scrollHeight - h.clientHeight;
    bar.style.width = maxScroll > 0 ? `${(h.scrollTop / maxScroll) * 100}%` : '0%';
    down.classList.toggle('gone', h.scrollTop > 80);
  },
  { passive: true }
);

if (!rm) {
  addEventListener('pointermove', (e) => {
    glow.style.setProperty('--x', `${e.clientX}px`);
    glow.style.setProperty('--y', `${e.clientY}px`);
  });
}

const links = [...document.querySelectorAll('nav li a')];
const so = new IntersectionObserver(
  (entries) =>
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        links.forEach((a) =>
          a.classList.toggle('on', a.getAttribute('href') === `#${entry.target.id}`)
        );
      }
    }),
  { rootMargin: '-45% 0px -50% 0px' }
);
document.querySelectorAll('section').forEach((s) => so.observe(s));

// Lightbox for gallery and level art
const lb = document.getElementById('lightbox');
if (lb) {
  const lbImg = document.getElementById('lb-img');
  const lbCap = document.getElementById('lb-cap');
  let opener = null;
  const openLb = (src, alt, cap, from) => {
    lbImg.src = src;
    lbImg.alt = alt || '';
    lbCap.textContent = cap || '';
    opener = from;
    lb.showModal();
  };
  document.querySelectorAll('.g-open').forEach((b) => {
    b.addEventListener('click', () => {
      const im = b.querySelector('img');
      openLb(b.dataset.full || im.src, im.alt, b.dataset.cap, b);
    });
  });
  document.querySelectorAll('img.art[data-full]').forEach((im) => {
    im.addEventListener('click', () => openLb(im.dataset.full, im.alt, im.alt, null));
  });
  document.getElementById('lb-close').addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener('close', () => { lbImg.removeAttribute('src'); if (opener) opener.focus(); });
}

// Video: prefer Supabase Storage if preview.mp4 is uploaded, fall back cleanly to local assets/preview.mp4.
// The public URL is plain string building, so supabase-js is not needed on first load.
const vid = document.getElementById('vid');
const sbUrl = import.meta.env.VITE_SUPABASE_URL;
if (vid && sbUrl) {
  const publicUrl = `${sbUrl}/storage/v1/object/public/synapse-media/preview.mp4`;
  fetch(publicUrl, { method: 'HEAD' })
    .then((res) => { if (res.ok) vid.src = publicUrl; })
    .catch(() => { /* local assets/preview.mp4 stays active */ });
}

// Leaderboard: load supabase-js and the board only when the section is near the viewport.
const lbSection = document.getElementById('leaderboard');
if (lbSection) {
  const lbIo = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    lbIo.disconnect();
    import('./leaderboard.js').then((mod) => mod.initLeaderboard());
  }, { rootMargin: '600px 0px' });
  lbIo.observe(lbSection);
}
