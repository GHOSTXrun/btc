const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function main() {
  const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:4174';
  const port = process.env.CDP_PORT || '9227';
  const version = await fetch('http://127.0.0.1:' + port + '/json/version').then(r => r.json());
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const callback = pending.get(message.id);
    if (callback) {
      pending.delete(message.id);
      callback(message);
    }
  });
  function call(method, params = {}, sessionId) {
    const request = { id: ++id, method, params, sessionId };
    return new Promise((resolve, reject) => {
      pending.set(request.id, response => response.error ? reject(new Error(response.error.message)) : resolve(response.result));
      ws.send(JSON.stringify(request));
    });
  }
  const contexts = [];
  async function browser(width, height) {
    const { browserContextId } = await call('Target.createBrowserContext');
    contexts.push(browserContextId);
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const session = (method, params) => call(method, params, sessionId);
    await session('Emulation.setDeviceMetricsOverride', { width, height, mobile: width < 600, deviceScaleFactor: 1 });
    await session('Page.enable');
    await session('Page.navigate', { url: origin });
    async function evaluate(expression) {
      const { result, exceptionDetails } = await session('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(result.description || exceptionDetails.text);
      return result.value;
    }
    async function wait(expression) {
      for (let attempt = 0; attempt < 50; attempt++) {
        if (await evaluate(expression)) return;
        await delay(150);
      }
      throw new Error('Timed out: ' + expression);
    }
    async function click(label) {
      const find = "[...document.querySelectorAll('button')].find(b => !b.disabled && b.textContent === " + JSON.stringify(label) + ")";
      await wait('Boolean(' + find + ')');
      await evaluate(find + '?.click()');
    }
    const text = value => wait('document.body?.innerText.includes(' + JSON.stringify(value) + ')');
    return { evaluate, wait, click, text, reload: () => session('Page.reload') };
  }
  try {
    const a = await browser(1280, 800);
    const b = await browser(390, 844);
    await a.click('加入 A · EMBER');
    await b.click('加入 B · TIDE');
    await a.text('已加入 2/2');
    await b.text('你是 B · TIDE');
    const choices = ['向交汇点开挖', '向交汇点推进', '打通最后一段'];
    for (const [index, choice] of choices.entries()) {
      await a.click(choice);
      await b.text('A：' + choice);
      if (!index) {
        await a.reload();
        await a.text('A：' + choice);
        await a.text('你是 A · EMBER');
      }
      await b.click(choice);
      await a.click('结算第 ' + (index + 1) + ' 轮');
      await b.text('第 ' + (index + 2) + ' 轮');
    }
    await Promise.all([a.text('在 1,008,432 贯通'), b.text('在 1,008,432 贯通')]);
    await a.click('提交站名');
    await b.text('A：初光站');
    await b.click('提交站名');
    const settle = "fetch('/api/action', { method:'POST', headers:{Authorization:'Bearer '+localStorage.getItem('minechy.coop.token'),'Content-Type':'application/json'},body:JSON.stringify({action:'settle',round:4}) }).then(r=>r.json())";
    const final = await Promise.all([a.evaluate(settle), b.evaluate(settle)]);
    assert.deepEqual(final.map(result => result.duplicate).sort(), [false, true]);
    await Promise.all([a.text('A · EMBER 2,400 模拟 sat'), b.text('季末已归档 · 4 轮 · 初光站')]);
    assert.equal((await a.evaluate(settle)).state.ledger.length, 4);
    await b.reload();
    await b.text('你是 B · TIDE');
    await b.text('季末已归档 · 4 轮 · 初光站');
    assert.equal(await b.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
    console.log('PASS: desktop + mobile browser contexts, shared votes, refresh recovery, four rounds, meeting, joint naming, payout, concurrent duplicate settlement, archive');
  } finally {
    for (const browserContextId of contexts) await call('Target.disposeBrowserContext', { browserContextId });
    ws.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
