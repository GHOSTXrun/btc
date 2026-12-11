// Minechy site: the live chain (mempool.space), the 144-block round, the network board, Etchy's live numbers,
// the sentence-form studio and the launch through Etchy's public launch API (relayed by the Minechy Worker at /api).
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const S = window.SNAP;
  const MP = 'https://mempool.space/api';
  const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => v >= 1e9 ? '$' + fmt(v / 1e9, 2) + 'B' : v >= 1e6 ? '$' + fmt(v / 1e6, 1) + 'M' : '$' + fmt(v / 1e3, 1) + 'K';
  const dur = ms => { const m = Math.max(1, Math.round(ms / 60000)); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h + ' h ' + (m % 60) + ' min'; };
  const POOLS = new Set(['foundryusa', 'antpool', 'f2pool', 'viabtc', 'spiderpool', 'marapool', 'luxor', 'ocean', 'secpool', 'braiinspool', 'cloverpool', 'trustpool', 'poolin', 'whitepool', 'binancepool', 'btccom', 'sbicrypto', 'ultimuspool', 'emcdpool', 'kucoinpool']);
  const logo = slug => `assets/pools/${POOLS.has(slug) ? slug : 'unknown'}.svg`;
  const get = (u, type = 'json', ms = 12000) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    return fetch(u, { signal: c.signal, cache: 'no-store' }).then(r => r.ok ? r[type]() : Promise.reject(new Error('HTTP_' + r.status))).finally(() => clearTimeout(t));
  };
  const setK = (k, v) => document.querySelectorAll(`[data-k="${k}"]`).forEach(el => { el.textContent = v; });

  // ---- state, seeded from the real snapshot so the first paint is full ----
  const st = {
    blocks: S.blocks.slice(),
    next: S.next,
    hashrate: S.hashrate,
    adj: S.adj,
    price: S.price,
    reward144: S.reward144,
    pools: S.pools,
    poolTotal: S.poolTotal,
    etchy: S.etchy,
  };
  const tip = () => st.blocks[0].h;
  const mapBlock = x => ({ h: x.height, id: x.id, t: x.timestamp, n: x.tx_count, pool: x.extras?.pool?.name || 'Unknown', slug: x.extras?.pool?.slug || 'unknown', fees: x.extras?.totalFees || 0 });

  // ---- the chain: the block being mined (the Minechy stone), then the real blocks as Etchy stones ----
  const rail = $('rail');
  const ago = t => { const s = Math.max(0, Date.now() / 1000 - t); if (s < 90) return 'just now'; const m = Math.round(s / 60); if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); return h + ' h ' + (m % 60) + ' min ago'; };
  const since = () => { const s = Math.max(0, Math.floor(Date.now() / 1000 - st.blocks[0].t)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const tilt = id => { let h = 7; for (let i = Math.max(0, id.length - 14); i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0; return { r: ((h % 57) - 28) / 10, y: ((h >>> 9) % 11) - 5 }; };
  // the block being mined: the stone with the pick, built once; the found blocks are redrawn beside it
  let nextEl = null;
  const drawNext = () => {
    if (!nextEl) {
      rail.innerHTML = `
    <article class="blk next">
      <div class="stone"><img src="assets/img/stone-pick.webp" alt="" width="520" height="628"><i class="chips" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i></div>
      <h3>Being mined</h3>
      <p class="nx"></p>
      <p><span class="since"></span> since the last one</p>
    </article><i class="sep" aria-hidden="true"></i><div class="found"></div>`;
      nextEl = rail.querySelector('.blk.next');
    }
    nextEl.setAttribute('aria-label', `Block ${fmt(tip() + 1)}, being mined now`);
    nextEl.querySelector('.nx').textContent = `Block ${fmt(tip() + 1)} · ${fmt(st.next.n)} txs`;
    nextEl.querySelector('.since').textContent = since();
  };
  const blkHTML = (b, fresh) => {
    const t = tilt(b.id);
    return `
    <article class="blk${fresh ? ' fresh' : ''}" style="--r:${t.r}deg;--y:${t.y}px" aria-label="Block ${fmt(b.h)}, found by ${esc(b.pool)}">
      <div class="stone"><img src="assets/img/stone.webp" alt="" width="520" height="628"><span class="cut">${fmt(b.h)}</span></div>
      <div class="pool"><img src="${logo(b.slug)}" alt="" width="20" height="20"><b>${esc(b.pool)}</b></div>
      <p>${fmt(b.n)} txs · <span class="ago" data-t="${b.t}">${ago(b.t)}</span></p>
    </article>`;
  };
  const drawChain = fresh => {
    drawNext();
    const f = rail.querySelector('.found');
    f.innerHTML = st.blocks.slice(0, 12).map((b, i) => blkHTML(b, fresh && i === 0)).join('');
    if (fresh) {
      if (f.animate) {
        const first = f.firstElementChild;
        const w = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(f).columnGap) || 0);
        f.animate([{ transform: `translateX(${-w}px)` }, { transform: 'none' }], { duration: 1100, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
      window.dispatchEvent(new CustomEvent('minechy:found', { detail: { h: tip() } }));
    }
    $('dkH').textContent = fmt(tip() + 1);
  };

  // ---- the round: 144 blocks, about a day ----
  const R = 144;
  const round = () => { const h = tip(), start = Math.floor(h / R) * R; return { done: h - start, close: start + R, left: start + R - h }; };
  const drawDial = () => {
    const { done, close, left } = round();
    let s = '';
    for (let i = 0; i < R; i++) {
      const a = (i / R) * Math.PI * 2 - Math.PI / 2, major = i % 12 === 0, cur = i === done;
      const r1 = 288, r0 = cur ? 228 : major ? 250 : 264;
      const c = Math.cos(a), n = Math.sin(a);
      s += `<line class="${i < done ? 'p' : cur ? 'c' : 'f'}" x1="${(300 + c * r0).toFixed(1)}" y1="${(300 + n * r0).toFixed(1)}" x2="${(300 + c * r1).toFixed(1)}" y2="${(300 + n * r1).toFixed(1)}"/>`;
    }
    $('dial').innerHTML = s;
    $('dLeft').textContent = fmt(left);
    $('dLeftL').textContent = left === 1 ? 'block until this round pays out' : 'blocks until this round pays out';
    $('dAt').textContent = `at block ${fmt(close)} · about ${dur(left * st.adj.timeAvg)}`;
    setK('close', 'Block ' + fmt(close));
  };

  // ---- Bitcoin right now ----
  const RAMP = ['#ffd58a', '#fdbb5c', '#fca13c', '#fb8a24', '#f07414', '#dc5f0c', '#bd4d0a', '#983d09'];
  const hashprice = () => {
    const perBlock = st.reward144 / R / 1e8, perDay = perBlock * 86400000 / st.adj.timeAvg;
    return perDay / (st.hashrate / 1e15) * st.price;
  };
  const drawNet = () => {
    const eh = st.hashrate / 1e18, hp = hashprice();
    $('hr').textContent = fmt(eh, 1);
    const ch = st.adj.change;
    $('adjC').textContent = (ch >= 0 ? '+' : '−') + fmt(Math.abs(ch), 1) + '%';
    $('adjBar').style.width = Math.max(2, Math.min(100, st.adj.progress)).toFixed(1) + '%';
    $('adjL').textContent = `in ${fmt(st.adj.remaining)} blocks, at block ${fmt(st.adj.nextHeight)}`;
    $('hp').textContent = '$' + fmt(hp, 2);
    $('btc').textContent = '$' + fmt(st.price);
    const hv = 1050000 - tip();
    $('hv').textContent = fmt(hv);
    $('hvL').textContent = 'blocks away, around ' + new Date(Date.now() + hv * st.adj.timeAvg).toLocaleString('en-US', { month: 'long', year: 'numeric' });
    setK('hashprice', '$' + fmt(hp, 2));
    setK('hashrate', fmt(eh, 1) + ' EH/s');
  };
  const drawPools = () => {
    const tot = st.poolTotal, top = st.pools.slice(0, 8), rest = tot - top.reduce((a, p) => a + p[2], 0);
    const segs = top.map((p, i) => ({ name: p[0], slug: p[1], n: p[2], c: RAMP[i] }));
    if (rest > 0) segs.push({ name: 'Other pools', slug: '', n: rest, c: '#3b2a1f' });
    $('pt').textContent = fmt(tot);
    $('pbar').innerHTML = segs.map(s => `<i style="flex:${s.n};background:${s.c}" title="${esc(s.name)} ${fmt(s.n / tot * 100, 1)}%"></i>`).join('');
    $('plist').innerHTML = segs.map(s => `<li><span class="sw" style="background:${s.c}"></span>${s.slug ? `<img src="${logo(s.slug)}" alt="" width="24" height="24">` : ''}<span>${esc(s.name)}</span><em>${fmt(s.n / tot * 100, 1)}%</em></li>`).join('');
    document.querySelectorAll('[data-k="poollogos"]').forEach(el => { el.innerHTML = top.slice(0, 5).map(p => `<img src="${logo(p[1])}" alt="">`).join(''); });
  };
  const drawEtchy = () => {
    const e = st.etchy, btc = Number(e.btcSats) / 1e8;
    $('eVol').textContent = money(e.volumeUsd);
    $('eTr').textContent = fmt(e.traders);
    $('eRu').textContent = fmt(e.onBitcoin);
    $('eBtc').textContent = fmt(btc, 2) + ' BTC';
    setK('vol24', money(e.vol24));
    setK('btcpaid', fmt(btc, 2) + ' BTC');
  };

  drawChain(false); drawDial(); drawNet(); drawPools(); drawEtchy();

  // ---- live data ----
  const loadBlocks = async fresh => {
    const bl = await get(MP + '/v1/blocks');
    if (!Array.isArray(bl) || !bl.length) return;
    const was = tip();
    st.blocks = bl.map(mapBlock);
    const isNew = st.blocks[0].h > was;
    drawChain(fresh && isNew && st.blocks[0].h === was + 1);
    drawDial(); drawNet();
  };
  const pollTip = async () => {
    if (document.hidden) return;
    try { const h = Number(await get(MP + '/blocks/tip/height', 'text')); if (h > tip()) await loadBlocks(true); } catch (e) { /* keep the last good chain */ }
  };
  const pollNext = async () => {
    if (document.hidden) return;
    try { const m = await get(MP + '/v1/fees/mempool-blocks'); if (m && m[0]) { st.next = { n: m[0].nTx, fees: m[0].totalFees }; const p = rail.querySelector('.blk.next .nx'); if (p) p.textContent = `Block ${fmt(tip() + 1)} · ${fmt(st.next.n)} txs`; } } catch (e) { }
  };
  const pollNet = async () => {
    if (document.hidden) return;
    const [h, d, p, r, po] = await Promise.allSettled([get(MP + '/v1/mining/hashrate/3d'), get(MP + '/v1/difficulty-adjustment'), get(MP + '/v1/prices'), get(MP + '/v1/mining/reward-stats/144'), get(MP + '/v1/mining/pools/1w')]);
    if (h.value?.currentHashrate) st.hashrate = h.value.currentHashrate;
    if (d.value?.timeAvg) st.adj = { progress: d.value.progressPercent, change: d.value.difficultyChange, remaining: d.value.remainingBlocks, timeAvg: d.value.timeAvg, nextHeight: d.value.nextRetargetHeight };
    if (p.value?.USD) st.price = p.value.USD;
    if (r.value?.totalReward) st.reward144 = Number(r.value.totalReward);
    if (po.value?.pools?.length) { st.pools = po.value.pools.map(x => [x.name, x.slug, x.blockCount]); st.poolTotal = po.value.blockCount; drawPools(); }
    drawNet(); drawDial();
  };
  const pollEtchy = async () => {
    if (document.hidden) return;
    try {
      const d = await get('https://api.etchy.fun/api/v1/stats');
      if (d?.trading) { st.etchy = { volumeUsd: d.trading.volumeUsd, traders: d.trading.traders, onBitcoin: d.runes?.onBitcoin ?? st.etchy.onBitcoin, btcSats: d.btcPaid?.sats ?? st.etchy.btcSats, vol24: d.trading.volume24hUsd ?? st.etchy.vol24 }; drawEtchy(); }
    } catch (e) { }
  };
  loadBlocks(false).catch(() => { }); pollNext(); pollNet().catch(() => { }); pollEtchy();
  setInterval(pollTip, 20000); setInterval(pollNext, 30000); setInterval(() => pollNet().catch(() => { }), 300000); setInterval(pollEtchy, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollTip(); });
  setInterval(() => { const s = since(); document.querySelectorAll('.since').forEach(el => { el.textContent = s; }); $('dkS').textContent = s; }, 1000);
  setInterval(() => document.querySelectorAll('.ago').forEach(el => { el.textContent = ago(+el.dataset.t); }), 30000);

  // ---- how it mines: the step in the middle of the screen drives the stage ----
  const steps = [...document.querySelectorAll('.steps li')], scenes = [...document.querySelectorAll('.scene')];
  const route = document.querySelector('.route'), rsp = route ? [...route.querySelectorAll('span')] : [];
  const show = k => {
    steps.forEach(li => li.classList.toggle('on', li.dataset.s === k)); scenes.forEach(sc => sc.classList.toggle('on', sc.dataset.s === k));
    if (route) { const n = +k; route.style.setProperty('--p', n / 4); rsp.forEach((sp, i) => { sp.classList.toggle('on', i === n); sp.classList.toggle('past', i < n); }); }
  };
  show('0');
  const stepIO = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) show(en.target.dataset.s); }), { rootMargin: '-46% 0px -46% 0px' });
  steps.forEach(li => stepIO.observe(li));

  // ---- the dock: shows once the hero is gone, hides over the studio ----
  const dock = $('dock');
  let heroOn = true, studioOn = false;
  const upDock = () => { const on = !heroOn && !studioOn; dock.classList.toggle('on', on); dock.setAttribute('aria-hidden', String(!on)); dock.querySelector('a').tabIndex = on ? 0 : -1; };
  new IntersectionObserver(([e]) => { heroOn = e.isIntersecting; upDock(); }).observe($('top'));
  new IntersectionObserver(([e]) => { studioOn = e.isIntersecting; upDock(); }, { threshold: .12 }).observe($('launch'));

  // ---- studio: the sentence form ----
  const nm = $('nm'), tk = $('tk'), db = $('db'), ds = $('ds');
  // each slot grows with its text: a hidden mirror in the same slot measures it in the same font
  const fit = inp => {
    let m = inp.parentNode.querySelector('.mirror');
    if (!m) { m = document.createElement('span'); m.className = 'mirror'; m.setAttribute('aria-hidden', 'true'); inp.parentNode.append(m); }
    m.textContent = inp.value || inp.placeholder;
    inp.style.width = Math.ceil(m.getBoundingClientRect().width + 2) + 'px';
  };
  document.querySelectorAll('.field').forEach(f => f.addEventListener('click', () => f.querySelector('input').focus()));
  const stoneImg = new Image();
  stoneImg.src = 'assets/img/stone.webp';
  // the Rune's own picture when none is given: Etchy's stone with the ticker carved in
  const drawStonePic = (cv, ticker) => {
    const W = cv.width, x = cv.getContext('2d');
    x.fillStyle = '#050505'; x.fillRect(0, 0, W, W);
    if (stoneImg.complete && stoneImg.naturalWidth) { const h = W * .8, w = h * stoneImg.naturalWidth / stoneImg.naturalHeight; x.drawImage(stoneImg, (W - w) / 2, (W - h) / 2, w, h); }
    const t = ticker || 'VEIN';
    let fs = W * .2;
    x.font = `800 ${fs}px Schibsted, sans-serif`;
    const tw = x.measureText(t).width, max = W * .44;
    if (tw > max) { fs *= max / tw; x.font = `800 ${fs}px Schibsted, sans-serif`; }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const cx = W * .52, cy = W * .49, d = Math.max(1, W / 420);
    x.fillStyle = 'rgba(255,228,170,.8)'; x.fillText(t, cx, cy + d * 1.6);
    x.fillStyle = 'rgba(84,20,0,.45)'; x.fillText(t, cx, cy - d);
    x.fillStyle = '#8a3308'; x.fillText(t, cx, cy);
  };
  let img = null;
  const pv = $('pvPic'), pvCanvas = document.createElement('canvas');
  pvCanvas.width = pvCanvas.height = 720;
  const preview = () => {
    const t = tk.value.trim() || 'VEIN';
    $('pvName').textContent = nm.value.trim() || 'Ember Vein';
    $('pvTk').textContent = '$' + t;
    if (img) { pvCanvas.remove(); pv.style.backgroundImage = `url("${img}")`; }
    else { pv.style.backgroundImage = ''; if (!pvCanvas.isConnected) pv.append(pvCanvas); drawStonePic(pvCanvas, t); }
  };
  [nm, tk, db].forEach(inp => {
    inp.addEventListener('input', () => {
      if (inp === tk) { const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v !== inp.value) inp.value = v; }
      if (inp === db) { const v = inp.value.replace(',', '.').replace(/[^0-9.]/g, ''); if (v !== inp.value) inp.value = v; }
      fit(inp); preview(); $('err').textContent = '';
    });
  });
  const refit = () => { [nm, tk, db].forEach(fit); preview(); };
  refit(); stoneImg.onload = preview;
  if (document.fonts) { document.fonts.ready.then(refit); document.fonts.addEventListener?.('loadingdone', refit); }
  addEventListener('resize', () => [nm, tk, db].forEach(fit));

  const pic = $('pic'), drop = $('drop');
  pic.addEventListener('change', () => {
    const f = pic.files && pic.files[0];
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { $('err').textContent = 'Use a PNG, JPG or WEBP picture.'; return; }
    if (f.size > 8e6) { $('err').textContent = 'The picture is too large. Keep it under 8 MB.'; return; }
    const r = new FileReader();
    r.onload = () => { img = r.result; const th = $('thumb'); th.style.backgroundImage = `url("${img}")`; th.classList.add('has'); $('dropT').textContent = 'Replace the picture'; $('dropS').textContent = f.name; preview(); };
    r.readAsDataURL(f);
  });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer?.files?.[0]; if (!f) return; const dt = new DataTransfer(); dt.items.add(f); pic.files = dt.files; pic.dispatchEvent(new Event('change')); });
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pic.click(); } });

  // ---- launch: Etchy's public launch API through the Minechy Worker; the user's own wallet signs ----
  const ERR = {
    MINES_NOT_OPEN: 'Minechy has not switched its mines on yet, so launches are closed for now. Nothing was sent and nothing was signed.',
    INSUFFICIENT_SOL: 'Your wallet does not have enough SOL for the etch, the first buy and network fees. Keep about 0.05 SOL spare.',
    INVALID_NAME: 'Etchy refused the name. Keep it to one line, 32 bytes at most.',
    INVALID_TICKER: 'The ticker must be 2 to 10 letters or digits.',
    INVALID_DESCRIPTION: 'Etchy refused the description. Keep it to one line.',
    INVALID_TWITTER: 'The X link must start with https://x.com/ or https://twitter.com/.',
    INVALID_TELEGRAM: 'The Telegram link must start with https://t.me/.',
    INVALID_WEBSITE: 'The website must be an https:// link.',
    UNSUPPORTED_SOURCE: 'Use a PNG, JPG or WEBP picture.', SOURCE_TOO_LARGE: 'The picture is too large.', IMAGE_REQUIRED: 'The picture did not come through. Pick it again.',
    FIRST_BUY_TOO_SMALL: 'The first buy must be at least 0.01 SOL.', FIRST_BUY_TOO_LARGE: 'That first buy is larger than Etchy allows.', INVALID_FIRST_BUY: 'Enter a first buy of at least 0.01 SOL.',
    RATE_LIMITED: 'Too many launches from this wallet. Wait a few minutes.',
    LAUNCH_WAITING: 'This wallet has a paid Rune name waiting on Etchy. Finish that launch on etchy.fun first.',
    BITCOIN_FEES_TOO_HIGH: 'Bitcoin fees are very high right now, so Etchy is not etching. Try again later.',
    LAUNCH_UNAVAILABLE: 'Etchy launches are paused for a moment. Try again shortly.', LAUNCH_BUSY: 'Etchy is busy. Try again in a moment.',
    PRICE_UNAVAILABLE: 'Etchy could not price the etch. Try again in a moment.', BITCOIN_FEE_UNAVAILABLE: 'Etchy could not read Bitcoin fees. Try again in a moment.',
    QUOTE_EXPIRED: 'The quote expired. Start the launch again.', LAUNCH_SIMULATION_FAILED: 'The launch transaction failed its check. Nothing moved. Try again.',
    ETCHY_UNREACHABLE: 'Etchy did not answer. Nothing moved. Try again in a moment.', ETCHY_BAD_REPLY: 'Etchy sent an answer Minechy could not read. Nothing moved. Try again in a moment.',
  };
  const why = code => ERR[code] || `Etchy answered ${code || 'with an error'}. Nothing was launched.`;
  const STEPS = ['Connect your wallet', 'Price the etch on Etchy', 'Approve in your wallet', 'Live on Solana', 'Etching the Rune on Bitcoin'];
  const modal = $('modal');
  let busy = false;
  const openM = (title, withSteps = true) => {
    $('mt').textContent = title;
    $('msteps').innerHTML = withSteps ? STEPS.map(s => `<li><i></i><span>${s}</span></li>`).join('') : '';
    $('mmsg').innerHTML = '';
    $('mx').textContent = 'Cancel';
    modal.classList.add('on');
  };
  const shut = () => { if (!busy) modal.classList.remove('on'); };
  $('mx').addEventListener('click', shut);
  modal.addEventListener('click', e => { if (e.target === modal) shut(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
  const mark = (i, s) => { const li = $('msteps').children[i]; if (li) li.className = s; };
  const say = html => { $('mmsg').innerHTML = html; };
  const fail = (i, msg) => { mark(i, 'bad'); say(esc(msg)); busy = false; $('mx').textContent = 'Close'; $('go').disabled = false; };

  const wallet = () => window.phantom?.solana || window.solflare || window.backpack?.solana || window.solana || null;
  let web3p = null;
  const web3 = () => window.solanaWeb3 ? Promise.resolve(window.solanaWeb3) : (web3p ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/web3.iife.min.js'; s.onload = () => res(window.solanaWeb3); s.onerror = () => rej(new Error('signer')); document.head.append(s); }));
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const api = async (path, body) => {
    let r;
    try { r = await fetch('/api/launch/' + path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { const err = new Error('ETCHY_UNREACHABLE'); err.code = 'ETCHY_UNREACHABLE'; throw err; }
    let j = {}; try { j = await r.json(); } catch (e) { }
    if (!r.ok || j.error) { const err = new Error(j.error || 'HTTP_' + r.status); err.code = j.error || 'HTTP_' + r.status; throw err; }
    return j;
  };
  const minesOpen = async () => { try { const r = await fetch('/api/health', { cache: 'no-store' }); if (!r.ok) return false; const j = await r.json(); return !!j.mines; } catch (e) { return false; } };
  // the picture Etchy gets: the upload padded to a square (never cropped), or the carved stone; 1024 px JPEG
  const pictureB64 = async () => {
    const W = 1024, c = document.createElement('canvas'); c.width = c.height = W;
    const x = c.getContext('2d');
    if (img) {
      const im = new Image(); im.src = img; await im.decode();
      x.fillStyle = '#050505'; x.fillRect(0, 0, W, W);
      const k = Math.min(W / im.naturalWidth, W / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      x.drawImage(im, (W - w) / 2, (W - h) / 2, w, h);
    } else {
      try { await stoneImg.decode(); } catch (e) { }
      drawStonePic(c, tk.value.trim());
    }
    return c.toDataURL('image/jpeg', .92).split(',')[1];
  };
  const link = (v, re) => { v = v.trim(); return !v ? '' : re.test(v) ? v : null; };

  const runLaunch = async (f) => {
    busy = true; $('go').disabled = true;
    openM('Launching $' + f.tk);
    if (!(await minesOpen())) { $('msteps').innerHTML = ''; $('mt').textContent = 'Launches open soon'; return fail(0, ERR.MINES_NOT_OPEN); }
    mark(0, 'run'); say('Approve the connection in your wallet.');
    const w = wallet();
    if (!w) return fail(0, 'No Solana wallet found in this browser. Install Phantom or Solflare, then try again. Nothing was sent.');
    let pk;
    try { const r = await w.connect(); pk = (r?.publicKey || w.publicKey).toString(); setConnected(pk); }
    catch (e) { return fail(0, 'The wallet did not connect. Nothing was sent.'); }
    mark(0, 'ok'); mark(1, 'run'); say('Etchy is checking the name and pricing the etch on Bitcoin.');
    let imageBase64;
    try { imageBase64 = await pictureB64(); } catch (e) { return fail(1, 'The picture could not be read. Pick another one.'); }
    const key = 'minechy-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    let L, tx, t0 = Date.now();
    try {
      const j = await api('prepare', { creatorWallet: pk, idempotencyKey: key, name: f.nm, ticker: f.tk, description: f.ds, imageBase64, firstBuyLamports: String(Math.round(f.sol * 1e9)), twitter: f.x, telegram: f.tg, website: f.web });
      L = j.launch; tx = j.transaction;
      if (!L || !tx) { const err = new Error(j.reason || 'QUOTE_EXPIRED'); err.code = j.reason || 'QUOTE_EXPIRED'; throw err; }
    } catch (e) { return fail(1, why(e.code)); }
    const etch = L.fee?.totalLamports ? Number(L.fee.totalLamports) / 1e9 : 0;
    mark(1, 'ok'); mark(2, 'run');
    say(`Approve in your wallet: ${etch ? `the etch on Bitcoin (${fmt(etch, 3)} SOL) and ` : ''}your first buy of ${fmt(f.sol, 2)} SOL, plus network fees.`);
    const signAndSend = async () => {
      const W = await web3();
      if (Date.now() - t0 > 45000) { const fr = await api(L.id + '/transaction', { creatorWallet: pk }); if (fr.transaction) tx = fr.transaction; t0 = Date.now(); }
      const vtx = W.VersionedTransaction.deserialize(unb64(tx.transactionBase64));
      const signed = await w.signTransaction(vtx);
      return api(L.id + '/submit', { signedTransaction: b64(signed.serialize()) });
    };
    try { await signAndSend(); }
    catch (e) {
      const m = String(e?.code || e?.message || e);
      if (/reject|denied|cancel|closed/i.test(m)) return fail(2, 'You declined in the wallet. Nothing was sent.');
      if (/BLOCKHASH|EXPIRED|STALE/i.test(m) && m !== 'QUOTE_EXPIRED') { try { t0 = 0; await signAndSend(); } catch (e2) { return fail(2, why(e2.code) || 'The wallet could not sign this launch. Nothing was sent.'); } }
      else return fail(2, e.code ? why(e.code) : 'The wallet could not sign this launch. Nothing was sent.');
    }
    mark(2, 'ok'); mark(3, 'run'); say('Sent. Waiting for Solana…');
    busy = false; $('mx').textContent = 'Close'; $('go').disabled = false;
    const page = () => L.mint ? ` <a href="https://etchy.fun/rune/${encodeURIComponent(L.mint)}" target="_blank" rel="noopener">Open $${esc(f.tk)} on Etchy</a>` : '';
    const LIVE = ['SOLANA_LIVE', 'ETCH_PLANNED', 'ETCH_SIGNED', 'ETCH_BROADCAST', 'RUNE_CONFIRMED', 'RUNE_FINAL', 'BRIDGE_PENDING', 'BRIDGE_ENABLED'];
    for (let i = 0; i < 360; i++) {
      try { const s = await api(L.id); L = s.launch || s; } catch (e) { }
      const status = L.status;
      if (status === 'EXPIRED') return fail(3, 'Etchy says the launch expired before it was paid. Nothing was launched.');
      if (status === 'REVIEW_REQUIRED') return fail(3, 'Etchy stopped this launch for a check' + (L.reviewReason ? ` (${L.reviewReason})` : '') + '. Contact Etchy.');
      if (LIVE.includes(status)) {
        mark(3, 'ok');
        if (status === 'BRIDGE_ENABLED') { mark(4, 'ok'); say(`$${esc(f.tk)} is a real Rune on Bitcoin, the bridge is open both ways, and its mine is working.${page()}`); return; }
        mark(4, 'run');
        say(`$${esc(f.tk)} trades on Solana now and its fees go to its mine. Etchy is etching the Rune on Bitcoin, which takes about an hour (${esc(status.replace(/_/g, ' ').toLowerCase())}${L.bitcoinConfirmations ? `, ${L.bitcoinConfirmations} of 6 blocks` : ''}). You can close this.${page()}`);
      }
      await sleep(10000);
    }
  };
  $('f').addEventListener('submit', e => {
    e.preventDefault();
    if (busy) return;
    const n = nm.value.trim(), t = tk.value.trim().toUpperCase(), sol = parseFloat(db.value.replace(',', '.'));
    const x = link($('sx').value, /^https:\/\/(x|twitter)\.com\/\S+$/i), tg = link($('stg').value, /^https:\/\/t\.me\/\S+$/i), web = link($('sw').value, /^https:\/\/\S+\.\S+$/i);
    const err = $('err');
    if (!n) { err.textContent = 'Give the Rune a name.'; nm.focus(); return; }
    if (new TextEncoder().encode(n).length > 32) { err.textContent = 'Keep the name to 32 bytes.'; nm.focus(); return; }
    if (t.length < 2) { err.textContent = 'The ticker needs 2 to 10 letters or digits.'; tk.focus(); return; }
    if (!(sol >= .01)) { err.textContent = 'The first buy must be at least 0.01 SOL.'; db.focus(); return; }
    if (x === null) { err.textContent = ERR.INVALID_TWITTER; return; }
    if (tg === null) { err.textContent = ERR.INVALID_TELEGRAM; return; }
    if (web === null) { err.textContent = ERR.INVALID_WEBSITE; return; }
    err.textContent = '';
    runLaunch({ nm: n, tk: t, sol, ds: ds.value.trim().replace(/[\r\n]+/g, ' '), x, tg, web });
  });

  // ---- connect ----
  const setConnected = pk => { $('connect').textContent = pk.slice(0, 4) + '…' + pk.slice(-4); };
  $('connect').addEventListener('click', async () => {
    const w = wallet();
    if (!w) { openM('Connect a wallet', false); say('No Solana wallet found in this browser. Install Phantom or Solflare, then reload this page.'); $('mx').textContent = 'Close'; return; }
    try { const r = await w.connect(); setConnected((r?.publicKey || w.publicKey).toString()); } catch (e) { }
  });
})();

// the contract address chips: copy on tap
document.querySelectorAll('.ca-chip').forEach((b) => b.addEventListener('click', async () => {
  const ca = b.dataset.ca, c = b.querySelector('.ca-c');
  try { await navigator.clipboard.writeText(ca); }
  catch (_) { const t = document.createElement('textarea'); t.value = ca; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  b.classList.add('ok'); c.textContent = 'Copied';
  clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('ok'); c.textContent = 'Copy'; }, 1600);
}));
