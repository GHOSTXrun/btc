const assert = require('node:assert/strict');
const { initial, apply, rounds } = require('./rules.cjs');
const state = initial();
state.players = { A: 'demo-a', B: 'demo-b' };
const act = (role, action, round, value) => apply(state, role, { action, round, value });
assert.throws(() => act('A', 'settle', 1), /投票/);
assert.throws(() => act('A', 'vote', 1, 'invalid'), /无效/);
for (let round = 1; round <= 3; round++) {
  for (const role of ['A', 'B']) act(role, 'vote', round, rounds[round - 1].choices[0]);
  assert.equal(act('A', 'settle', round), true);
  const before = JSON.stringify(state);
  assert.equal(act('B', 'settle', round), false);
  assert.equal(JSON.stringify(state), before);
}
assert.deepEqual(state.meeting, { block: 1008432, round: 3 });
act('A', 'name', 4, '初光站');
act('B', 'name', 4, '另一站');
assert.throws(() => act('B', 'settle', 4), /相同/);
act('B', 'name', 4, ' 初光站 ');
assert.equal(act('B', 'settle', 4), true);
assert.equal(act('A', 'settle', 4), false);
assert.equal(state.ledger.length, 4);
assert.equal(state.archive.station, '初光站');
assert.deepEqual(state.archive.balances, { A: 2400, B: 2400 });
console.log('PASS: votes, construction, 1,008,432 meeting, joint naming, allocation, idempotency, archive');
