const { DatabaseSync } = require('node:sqlite');
const { randomBytes } = require('node:crypto');
const { mkdirSync, readFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
const rules = require('./rules.cjs');

const { MINES, ORDER, NAMES, LIMIT, newGame, vote, invite, nameVote, weighted, closeRound } = rules;
const folder = resolve(__dirname, '../site/lode144');
const roles = ORDER.flatMap(mine => ['A', 'B'].map((label, person) => ({
  id: mine + '-' + label, mine, person, label, weight: MINES[mine].weights[person],
})));
const { simulationAdapters } = require('./adapters.cjs');
const adapters = simulationAdapters();
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const now = () => new Date().toISOString();
const addEvent = (game, round, message) => game.history.push({ round, height: null, message });

function createService() {
  const file = resolve(process.env.LODE144_DB || '.minechy/lode144.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS seasons (id INTEGER PRIMARY KEY, updated TEXT NOT NULL, state TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, role TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS settlements (
      season_id INTEGER NOT NULL, round_id INTEGER NOT NULL, result TEXT NOT NULL,
      PRIMARY KEY (season_id, round_id)
    ) STRICT;
  `);
  const insert = db.prepare('INSERT INTO seasons(updated,state) VALUES (?,?)');
  const get = db.prepare('SELECT id, updated, state FROM seasons WHERE id = ?');
  const latest = db.prepare('SELECT id, updated, state FROM seasons ORDER BY id DESC LIMIT 1');
  const update = db.prepare('UPDATE seasons SET updated=?, state=? WHERE id=?');
  const getResult = db.prepare('SELECT result FROM settlements WHERE season_id=? AND round_id=?');
  const insertResult = db.prepare('INSERT INTO settlements VALUES (?,?,?)');
  const findSession = db.prepare('SELECT role FROM sessions WHERE token=?');
  const insertSession = db.prepare('INSERT INTO sessions VALUES (?,?)');

  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function createSeason() {
    const game = { ...newGame(), revision: 0, responses: {}, version: '1.0' };
    return Number(insert.run(now(), JSON.stringify(game)).lastInsertRowid);
  }

  transaction(() => { if (!latest.get()) createSeason(); });

  function identity(req) {
    const token = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization || '')?.[1];
    const id = token && findSession.get(token)?.role;
    return id === 'controller' ? { id } : roles.find(role => role.id === id) || null;
  }

  function row(id) {
    const record = id == null ? latest.get() : get.get(id);
    if (!record) fail(404, '矿季不存在');
    return record;
  }

  function projection(record, role) {
    const game = JSON.parse(record.state);
    for (const id of ORDER) {
      const mine = game.mines[id];
      mine.tallies = Object.fromEntries(['hub','relic'].map(path =>
        [path, weighted(mine.ballots, MINES[id].weights, path)]));
      mine.myVote = role?.mine === id ? mine.ballots[role.person] : null;
      mine.myEarned = role?.mine === id ? mine.earned[role.person] : null;
      delete mine.earned;
      delete mine.ballots;
    }
    if (game.station) {
      const station = game.station;
      station.tallies = Object.fromEntries(station.founders.map(id => [id,
        Object.fromEntries(NAMES.map(name => [name, weighted(station.votes[id], MINES[id].weights, name)]))]));
      station.myVote = station.votes[role?.mine]?.[role?.person] || null;
      delete station.votes;
    }
    for (const item of game.ledger) {
      item.myAmount = role?.mine === item.id ? item.distribution[role.person] : null;
      delete item.distribution;
    }
    delete game.responses;
    game.history = game.history.map((event, index) => ({ ...event, id: record.id + ':' + (index + 1) }));
    return { game, seasonId: record.id, updated: record.updated, role, roles };
  }

  function command(input, role) {
    const { seasonId, roundId, action, value } = input;
    if (!role) fail(401, '请先选择演示身份');
    if (!Number.isSafeInteger(seasonId) || !Number.isInteger(roundId) || roundId < 1 || roundId > LIMIT) fail(400, '矿季或轮次无效');
    return transaction(() => {
      const record = row(seasonId);
      const game = JSON.parse(record.state);
      const controller = role.id === 'controller';
      if (action === 'settle') {
        if (!controller) fail(403, '演示控制端才能结算');
        const existing = getResult.get(seasonId, roundId);
        if (existing) return { duplicate: true, settlement: JSON.parse(existing.result), ...projection(record, role) };
      }
      if (game.round >= LIMIT || game.round + 1 !== roundId) fail(409, '当前轮已关闭，请刷新后重试');
      let changed, settlement;
      if (action === 'settle') {
        const opening = Object.fromEntries(ORDER.map(id => [id, game.mines[id].balance]));
        const fixtures = Object.fromEntries(ORDER.map(id => {
          const treasury = adapters.treasury(seasonId, id, roundId);
          const work = adapters.work(seasonId, id, roundId);
          const income = adapters.income(seasonId, id, roundId);
          return [id, { fee: Number(treasury.fee), rent: Number(treasury.rent), net: Number(income.net), work: Number(work.units) }];
        }));
        changed = closeRound(game, roundId, fixtures);
        if (!changed) fail(409, '无法结算该轮');
        const settledAt = now();
        const clock = adapters.clock(seasonId, roundId);
        game.history.push({ round: roundId, height: clock.height, message: '本轮施工与模拟分配已结算' });
        const entries = game.ledger.filter(item => item.round === roundId);
        for (const entry of entries) Object.assign(entry, {
          opening: opening[entry.id], closing: game.mines[entry.id].balance, settledAt,
          payment: '模拟应分', workStatus: '已确认', incomeStatus: '已确认', revisionStatus: '原始',
        });
        settlement = { seasonId, roundId, height: clock.height, settledAt, mines: entries.map(({ distribution, ...publicFields }) => publicFields) };
        insertResult.run(seasonId, roundId, JSON.stringify(settlement));
      } else {
        if (!role.mine) fail(403, '请选择持有人身份');
        const { mine, person } = role;
        if (action === 'vote') changed = vote(game, mine, person, value);
        if (action === 'invite') {
          changed = ORDER.includes(value) && invite(game, mine, value);
          if (changed) addEvent(game, roundId, mine + ' 向 ' + value + ' 插旗');
        }
        if (action === 'reply' && game.invites.some(flag => flag.from === value && flag.to === mine)) {
          changed = vote(game, mine, person, 'hub');
          const key = [roundId, value, role.id].join(':');
          if (changed && !game.responses[key]) {
            game.responses[key] = true;
            addEvent(game, roundId, mine + ' 响应 ' + value + ' 的会师邀请');
          }
        }
        if (action === 'name') changed = nameVote(game, mine, person, value);
      }
      if (!changed) fail(409, '当前状态下无法执行该操作');
      game.revision++;
      update.run(now(), JSON.stringify(game), seasonId);
      return { duplicate: false, settlement, ...projection(row(seasonId), role) };
    });
  }

  const assets = {
    '/lode144/app.js': ['app.js','text/javascript; charset=utf-8'],
    '/lode144/rules.js': [null,'text/javascript; charset=utf-8'],
    '/lode144/assets/LODE144-logo.png': ['assets/LODE144-logo.png','image/png'],
  };

  return async function handle(req, res, path, json, payload) {
    if (!path.startsWith('/lode144') && !path.startsWith('/api/lode144/')) return false;
    const role = identity(req);
    if (req.method === 'GET' && path in assets) {
      const [asset, type] = assets[path];
      res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
      res.end(readFileSync(asset ? resolve(folder, asset) : resolve(__dirname, 'rules.cjs')));
    } else if (req.method === 'GET' && /^\/lode144(?:\/|\/(?:seasons\/\d+|stations\/\d+\/H-07|mines\/(?:EMBER|TIDE|MOSS)))?$/.test(path)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(readFileSync(resolve(folder, 'index.html')));
    } else if (req.method === 'GET' && path === '/api/lode144/state') {
      const id = new URL(req.url, 'http://localhost').searchParams.get('season');
      json(res, 200, projection(row(id === null ? null : Number(id)), role));
    } else if (req.method === 'POST' && path === '/api/lode144/session') {
      const input = await payload(req);
      if (!roles.some(item => item.id === input.role) && input.role !== 'controller') fail(400, '样例角色无效');
      if (input.role === 'controller' && input.code !== (process.env.LODE144_CONTROL_CODE || 'lode144-demo')) fail(403, '演示控制码错误');
      const token = randomBytes(24).toString('hex');
      insertSession.run(token, input.role);
      json(res, 200, { token });
    } else if (req.method === 'POST' && path === '/api/lode144/action') {
      json(res, 200, command(await payload(req), role));
    } else if (req.method === 'POST' && path === '/api/lode144/new') {
      if (role?.id !== 'controller') fail(403, '演示控制端才能开新矿季');
      json(res, 201, projection(row(transaction(createSeason)), role));
    } else {
      json(res, 404, { error: '入口不存在' });
    }
    return true;
  };
}

module.exports = { createService };

