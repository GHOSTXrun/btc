// Minechy block edges: a coloured band breaks into blocks where it meets the black page.
// Stepped terrain (plateaus a few blocks wide), then loose blocks that thin out row by row: an ordered (Bayer 4x4) dither
// mixed with noise, so the edge dissolves block by block instead of fading. Drawn as an SVG mask at the band's real width,
// so every block stays square and crisp. <section data-edge="top|bottom|both">
'use strict';
(() => {
  const els = [...document.querySelectorAll('[data-edge]')];
  if (!els.length) return;
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const ROWS = 7, LOOSE = [.62, .37, .17, .06];
  const rngOf = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const cellPx = () => innerWidth < 700 ? 10 : innerWidth < 1100 ? 13 : 16;

  // one edge, solid side at the bottom of the SVG; flip=true mirrors it for a band's bottom edge
  function svg(cols, C, seed, flip) {
    const r = rngOf(seed), H = ROWS * C;
    const line = [];
    let h = 1;
    while (line.length < cols) {
      const run = 2 + Math.floor(r() * 5);
      if (r() < .78) h = Math.max(0, Math.min(2, h + (r() < .5 ? -1 : 1)));
      for (let k = 0; k < run && line.length < cols; k++) line.push(4 + h);
    }
    const cells = [];
    const put = (x, y, w = 1, hh = 1) => cells.push([x * C, flip ? H - (y + hh) * C : y * C, w * C, hh * C]);
    // ground: whole columns below the terrain line, merged into plateaus; the top row of the ground has a few holes
    for (let x = 0; x < cols;) {
      let e = x; while (e + 1 < cols && line[e + 1] === line[x]) e++;
      const y = line[x];
      if (y + 1 < ROWS) put(x, y + 1, e - x + 1, ROWS - y - 1);
      for (let k = x; k <= e; k++) if (r() > .05) put(k, y);
      x = e + 1;
    }
    // loose blocks above the line
    for (let x = 0; x < cols; x++) for (let d = 1; d <= LOOSE.length; d++) {
      const y = line[x] - d; if (y < 0) continue;
      const th = (B4[(y & 3) * 4 + (x & 3)] + .5) / 16 * .55 + r() * .45;
      if (th < LOOSE[d - 1]) put(x, y);
    }
    const d = cells.map(([x, y, w, hh]) => `M${x} ${y}h${w}v${hh}h-${w}z`).join('');
    const W = cols * C;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges"><path d="${d}"/></svg>`)}")`;
  }

  const solid = 'linear-gradient(#000 0 0)';
  let lastW = 0, lastC = 0;
  function draw() {
    const C = cellPx();
    els.forEach((el, i) => {
      const w = el.clientWidth; if (!w) return;
      if (w === +el.dataset.ew && C === lastC) return;
      const cols = Math.ceil(w / C) + 1, mode = el.dataset.edge;
      el.style.setProperty('--eh', ROWS * C + 'px');
      el.style.setProperty('--ew', cols * C + 'px');
      el.style.setProperty('--et', mode === 'bottom' ? solid : svg(cols, C, 0x51ed + i * 977, false));
      el.style.setProperty('--eb', mode === 'top' ? solid : svg(cols, C, 0x9a3c + i * 613, true));
      el.dataset.ew = w;
      el.classList.add('edged');
    });
    lastC = C;
  }
  draw();
  let t = 0;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 120); }, { passive: true });
})();
