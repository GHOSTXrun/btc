const byId = id => document.getElementById(id);
const format = number => number.toLocaleString('en-US');
let token = localStorage.getItem('minechy.coop.token');
let snapshot;
let busy = false;
let draft = '初光站';

async function api(path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch('/api/' + path, { headers, method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function accept(next) {
  if (snapshot && (next.revision < snapshot.revision ||
      (next.revision === snapshot.revision && next.role === snapshot.role))) return;
  snapshot = next;
  render();
}

async function command(path, body) {
  if (busy) return;
  busy = true;
  byId('notice').textContent = '';
  try {
    const result = await api(path, body);
    if (result.token) {
      token = result.token;
      localStorage.setItem('minechy.coop.token', token);
    }
    accept(result.state);
    if (result.duplicate) byId('notice').textContent = '该轮已结算，账本保持原记录。';
  } catch (error) { byId('notice').textContent = error.message; }
  finally { busy = false; }
}

function button(label, handler, disabled = false) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.disabled = disabled;
  node.addEventListener('click', handler);
  return node;
}

function paragraph(text) {
  const node = document.createElement('p');
  node.textContent = text;
  return node;
}

function render() {
  const { role, round, rounds, seats, tunnels, meeting, station, ledger, balances, archive, ballots, proposals } = snapshot;
  const step = rounds[round - 1];
  const submit = (action, value) => command('action', { action, round, value });
  byId('round').textContent = archive ? '本季结束' : '第 ' + round + ' 轮 · ' + step.title;
  byId('block').textContent = '模拟区块 ' + format(step.block);
  byId('meeting').textContent = meeting
    ? 'EMBER 与 TIDE 在 ' + format(meeting.block) + ' 贯通' + (station ? ' · ' + station : '')
    : 'EMBER ' + tunnels.A + '/3  ·  TIDE ' + tunnels.B + '/3';
  const cells = ['A', '', '', meeting ? '◆' : '×', '', '', 'B'].map((label, i) => {
    const cell = document.createElement('span');
    cell.textContent = label;
    if (i < tunnels.A) cell.className = 'ember';
    if (6 - i < tunnels.B) cell.className = 'tide';
    if (i === 3 && meeting) cell.className = 'joined';
    return cell;
  });
  byId('map').replaceChildren(...cells);
  byId('balances').replaceChildren(...['A', 'B'].map(player =>
    paragraph(player + ' · ' + snapshot.crews[player] + ' ' + format(balances[player]) + ' 模拟 sat')));
  byId('ledger').replaceChildren(...ledger.map(entry => {
    const row = document.createElement('li');
    row.textContent = '第 ' + entry.round + ' 轮 · ' + format(entry.block) + ' · A +' + entry.payouts.A +
      ' / B +' + entry.payouts.B + ' 模拟 sat';
    return row;
  }));
  byId('archive').textContent = archive ? '季末已归档 · ' + archive.rounds + ' 轮 · ' +
    (archive.station || '无站名') + ' · 区块 ' + format(archive.block) : '';
  const target = byId('controls');
  const focused = document.activeElement?.id === 'station-name';
  const selection = focused ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  target.replaceChildren();
  if (!role) {
    for (const seat of ['A', 'B']) target.append(button(
      seats.includes(seat) ? seat + ' · ' + snapshot.crews[seat] + ' 已加入' : '加入 ' + seat + ' · ' + snapshot.crews[seat],
      () => command('join', { seat }), seats.includes(seat)));
    return;
  }
  target.append(paragraph('你是 ' + role + ' · ' + snapshot.crews[role] + ' ｜已加入 ' + seats.length + '/2'));
  if (archive) return;
  if (round < 4) {
    for (const choice of step.choices) {
      const vote = button(choice, () => submit('vote', choice));
      vote.setAttribute('aria-pressed', String(ballots[role] === choice));
      target.append(vote);
    }
    target.append(paragraph('A：' + (ballots.A || '待投票') + ' ｜ B：' + (ballots.B || '待投票')));
  } else if (meeting) {
    const input = document.createElement('input');
    input.id = 'station-name';
    input.setAttribute('aria-label', '联合站名');
    input.maxLength = 48;
    input.value = draft;
    input.addEventListener('input', () => { draft = input.value; });
    target.append(input, button('提交站名', () => submit('name', input.value)));
    target.append(paragraph('A：' + (proposals.A || '待提交') + ' ｜ B：' + (proposals.B || '待提交')));
    if (focused) { input.focus(); input.setSelectionRange(...selection); }
  }
  const ready = round < 4 ? ballots.A && ballots.B : !meeting || proposals.A && proposals.A === proposals.B;
  target.append(button('结算第 ' + round + ' 轮', () => submit('settle'), !ready || seats.length < 2));
}

async function sync() {
  if (busy) return;
  try {
    accept(await api('state'));
    byId('connection').textContent = '已同步';
  } catch { byId('connection').textContent = '重连中'; }
}

sync();
setInterval(sync, 650);
