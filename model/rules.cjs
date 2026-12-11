const crews = { A: 'EMBER', B: 'TIDE' };
const rounds = [
  { block: 1008416, title: '开挖', choices: ['向交汇点开挖', '加固支线'] },
  { block: 1008424, title: '推进', choices: ['向交汇点推进', '加固支线'] },
  { block: 1008432, title: '会师', choices: ['打通最后一段', '加固支线'] },
  { block: 1008440, title: '联合命名', choices: [] },
];

function initial() {
  return {
    round: 1, revision: 0, players: {}, ballots: {}, proposals: {},
    tunnels: { A: 0, B: 0 }, balances: { A: 0, B: 0 },
    meeting: null, station: null, ledger: [], archive: null,
  };
}

function requireRule(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 409 });
}

function apply(state, role, { action, round, value }) {
  requireRule(Number.isInteger(round) && round >= 1 && round <= rounds.length, '轮次无效');
  if (action === 'settle' && state.ledger.some(entry => entry.round === round)) return false;
  requireRule(!state.archive && round === state.round, '当前轮次已结束，请刷新');
  const scenario = rounds[round - 1];
  if (action === 'vote') {
    requireRule(scenario.choices.includes(value), '投票选项无效');
    state.ballots[role] = value;
  } else if (action === 'name') {
    requireRule(round === 4 && state.meeting, '贯通后才能联合命名');
    const name = typeof value === 'string' ? value.trim().normalize('NFC') : '';
    requireRule(name.length >= 1 && [...name].length <= 24 && !/[\u0000-\u001f\u007f]/.test(name), '站名须为 1–24 个字符');
    state.proposals[role] = name;
  } else if (action === 'settle') {
    requireRule(state.players.A && state.players.B, '等待两位持有人加入');
    if (round < 4) {
      requireRule(state.ballots.A && state.ballots.B, '双方投票后才能结算');
      for (const player of Object.keys(crews)) {
        if (state.ballots[player] === scenario.choices[0]) state.tunnels[player]++;
      }
      if (state.tunnels.A === 3 && state.tunnels.B === 3) {
        state.meeting = { block: scenario.block, round };
      }
    } else if (state.meeting) {
      requireRule(state.proposals.A && state.proposals.A === state.proposals.B, '双方提交相同站名后才能结算');
      state.station = state.proposals.A;
    }
    const payouts = { A: 600, B: 600 };
    for (const player of Object.keys(crews)) state.balances[player] += payouts[player];
    state.ledger.push({
      round, block: scenario.block, votes: { ...state.ballots },
      tunnels: { ...state.tunnels }, payouts, station: state.station,
    });
    state.ballots = {};
    state.proposals = {};
    if (round === rounds.length) {
      state.archive = {
        block: scenario.block, balances: { ...state.balances },
        meeting: state.meeting, station: state.station, rounds: state.ledger.length,
      };
    } else {
      state.round++;
    }
  } else {
    requireRule(false, '操作无效');
  }
  state.revision++;
  return true;
}

module.exports = { initial, apply, crews, rounds };
