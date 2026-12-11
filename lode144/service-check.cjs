const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { simulationAdapters } = require('./adapters.cjs');

async function main() {
  const dbPath = join(mkdtempSync(join(tmpdir(), 'lode144-check-')), 'test.sqlite');
  let child, endpoint, token;
  async function launch() {
    child = spawn(process.execPath, [join(__dirname, '../server.cjs')], {
      env: { ...process.env, PORT: '0', MINECHY_HOST: '127.0.0.1', LODE144_DB: dbPath, LODE144_CONTROL_CODE: 'test' },
    });
    endpoint = await new Promise((resolve, reject) => {
      child.stdout.on('data', chunk => {
        const match = /127[.]0[.]0[.]1:([0-9]+)/.exec(chunk.toString());
        if (match) resolve('http://127.0.0.1:' + match[1] + '/api/lode144/');
      });
      child.once('exit', code => reject(new Error('Server exited: ' + code)));
      child.once('error', reject);
    });
  }
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const stopped = once(child, 'exit');
    child.kill();
    await stopped;
  }
  async function api(path, input) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(endpoint + path, { headers, method: input ? 'POST' : 'GET', body: input && JSON.stringify(input) });
    return { status: res.status, ...await res.json() };
  }

  try {
    await launch();
    token = (await api('session', { role: 'controller', code: 'test' })).token;
    const { seasonId } = await api('state');
    const settle = () => api('action', { seasonId, roundId: 1, action: 'settle' });
    const connection = new DatabaseSync(dbPath);
    connection.exec("CREATE TRIGGER test_abort BEFORE UPDATE ON seasons BEGIN SELECT RAISE(ABORT, 'simulated interruption'); END");
    assert.equal((await settle()).status, 500);
    assert.equal((await api('state')).game.ledger.length, 0);
    assert.equal(connection.prepare('SELECT count(*) AS total FROM settlements').get().total, 0);
    connection.exec('DROP TRIGGER test_abort');
    connection.close();
    const first = await settle();
    assert.equal(first.status, 200);
    assert.equal(first.duplicate, false);
    await stop();
    await launch();
    const replay = await settle();
    assert.equal(replay.duplicate, true);
    assert.deepEqual(replay.settlement, first.settlement);
    assert.equal(replay.game.ledger.length, 3);
    assert.equal(replay.game.mines.EMBER.balance, 2000);
    const fake = simulationAdapters();
    assert.deepEqual(fake.snapshot(1, 'EMBER', 1).positions.map(row => row.weight), ['60','40']);
    assert.equal(fake.income(1, 'EMBER', 1).net, '1000');
    assert.equal(fake.work(1, 'EMBER', 1).units, '2');
    assert.equal(fake.payment('example', '600').status, 'simulated_due');
    console.log('PASS LODE144: transaction rollback after settlement insert, durable restart and replay, mock adapters');
  } finally {
    if (child) await stop();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
