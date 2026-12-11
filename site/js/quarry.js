// Minechy quarry: the voxel block of ground in the hero, and the mine thumbnails.
// The block keeps getting mined while Bitcoin's next block is searched for; a burst when a real block is found.
import { createWorld, thumb } from './world.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.getElementById('quarry');
if (cv) {
  const box = cv.parentElement;
  let w = null;
  try {
    w = createWorld(cv, { seed: 'minechy', shape: 'block', size: 15, palette: 'ember', clouds: false, glowK: 0, fit: .8, offsetY: -.01, sway: !still, yaw: 45, pitch: 33, dpr: 2, onReady: () => { box.classList.add('on'); box.classList.remove('nogl'); } });
  } catch (e) { w = null; }
  // the still stands in if the live block has not drawn within a few seconds
  setTimeout(() => { if (!box.classList.contains('on')) box.classList.add('nogl'); }, 4000);
  if (!w) box.classList.add('nogl');
  else {
    // the pool keeps hashing: a block comes out every couple of seconds
    const tick = () => { if (!document.hidden) w.mine(); setTimeout(tick, 1400 + Math.random() * 1600); };
    if (!still) setTimeout(tick, 900);
    // a real Bitcoin block was found: a short burst
    addEventListener('minechy:found', () => { for (let i = 0; i < 5; i++) setTimeout(() => w.mine(), i * 160); });
  }
}

// mine thumbnails: the Rune's own mine in ember, open slots in slate
for (const el of document.querySelectorAll('[data-mine]')) {
  thumb(el.dataset.mine, 344, 292, el.dataset.pal || 'ember', 'block').then(url => { if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('on'); } }).catch(() => { });
}
