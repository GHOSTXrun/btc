const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { readFileSync, mkdirSync, writeFileSync, renameSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const { initial, apply, crews, rounds } = require('./model/rules.cjs');

const file = resolve(process.env.MINECHY_STATE || '.minechy/state.json');
const port = Number(process.env.PORT || 4173);
const host = process.env.MINECHY_HOST || '127.0.0.1';
let state;
try { state = JSON.parse(readFileSync(file, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; state = initial(); }

function save(next) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + '.tmp', JSON.stringify(next));
  renameSync(file + '.tmp', file);
  state = next;
}

function view(role) {
  const { players, ...publicState } = state;
  return { ...publicState, role, crews, rounds, seats: Object.keys(players) };
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function payload(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 4096) throw Object.assign(new Error('请求过大'), { status: 413 });
  }
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch { throw Object.assign(new Error('请求格式无效'), { status: 400 }); }
}

const lode144 = require('./lode144/service.cjs').createService();

const assets = new Map([
  ['/', ['coop/index.html', 'text/html']],
  ['/coop.js', ['coop/app.js', 'text/javascript']],
  ['/coop.css', ['coop/style.css', 'text/css']],
  ['/minechy.css', ['css/minechy.css', 'text/css']],
]);

http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (await lode144(req, res, path, json, payload)) return;
    const token = req.headers.authorization?.split(' ')[1];
    const role = Object.keys(state.players).find(key => state.players[key] === token) || null;
    if (req.method === 'GET' && path === '/api/state') return json(res, 200, view(role));
    if (req.method === 'POST' && path === '/api/join') {
      const { seat } = await payload(req);
      if (role) return json(res, 200, { token, state: view(role) });
      if (!Object.hasOwn(crews, seat)) return json(res, 400, { error: '请选择 A 或 B' });
      if (state.players[seat]) return json(res, 409, { error: '该席位已被占用' });
      const newToken = randomBytes(24).toString('hex');
      const next = structuredClone(state);
      next.players[seat] = newToken;
      next.revision++;
      save(next);
      return json(res, 200, { token: newToken, state: view(seat) });
    }
    if (req.method === 'POST' && path === '/api/action') {
      if (!role) return json(res, 401, { error: '请先加入矿区' });
      const input = await payload(req);
      const next = structuredClone(state);
      const changed = apply(next, role, input);
      if (changed) save(next);
      return json(res, 200, { duplicate: !changed, state: view(role) });
    }
    if (req.method === 'GET' && assets.has(path)) {
      const [name, type] = assets.get(path);
      const body = readFileSync(resolve(__dirname, 'site', name));
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
      return res.end(body);
    }
    return json(res, 404, { error: '页面不存在' });
  } catch (error) {
    if (!error.status) console.error(error);
    json(res, error.status || 500, { error: error.status ? error.message : '服务器无法保存操作' });
  }
}).listen(port, host, function () { console.log('Minechy http://' + host + ':' + this.address().port); });
