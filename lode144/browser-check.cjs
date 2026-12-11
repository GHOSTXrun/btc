const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function main() {
  const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:4181';
  const port = process.env.CDP_PORT || '9228';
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
    await session('Page.navigate', { url: origin + '/lode144' });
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

  const path = '/api/lode144/';
  const bearer = "localStorage.getItem('lode144.shared.token')";
  async function api(browser, endpoint, payload) {
    const options = "{headers:{'Content-Type':'application/json',Authorization:'Bearer '+" + bearer + "}" +
      (payload ? ",method:'POST',body:" + JSON.stringify(JSON.stringify(payload)) : "") + "}";
    return browser.evaluate("fetch(" + JSON.stringify(path + endpoint) + "," + options +
      ").then(async r=>({status:r.status,...await r.json()}))");
  }
  async function select(browser, role) {
    await browser.wait("Boolean(document.querySelector('#role option[value=" + role + "]'))");
    await browser.evaluate("(()=>{const s=document.querySelector('#role');s.value=" + JSON.stringify(role) + ";s.dispatchEvent(new Event('change'));})()");
    await browser.wait("document.querySelector('#role').value===" + JSON.stringify(role));
    await browser.wait("fetch('/api/lode144/state',{headers:{Authorization:'Bearer '+"+bearer+"}}).then(r=>r.json()).then(d=>d.role?.id===" + JSON.stringify(role) + ")");
  }
  async function button(browser, selector) {
    const element = 'document.querySelector(' + JSON.stringify(selector) + ')';
    await browser.wait('Boolean(' + element + ' && !' + element + '.disabled && !' + element + '.hidden)');
    await browser.evaluate(element + '.click()');
  }
  try {
    const a=await browser(1280,800), b=await browser(390,844), control=await browser(1024,768);
    const visitor=await api(a,'state');
    assert.equal(visitor.role,null);
    assert.equal((await api(a,'action',{seasonId:visitor.seasonId,roundId:1,action:'vote',value:'hub'})).status,401);
    await select(a,'EMBER-A');
    await select(b,'TIDE-A');
    const session=await api(control,'session',{role:'controller',code:'lode144-demo'});
    assert.equal(session.status,200);
    await control.evaluate("localStorage.setItem('lode144.shared.token',"+JSON.stringify(session.token)+")");
    await control.reload();
    const seasonId=visitor.seasonId;
    const action=(client,action,roundId,value)=>api(client,'action',{seasonId,roundId,action,value});
    const settle=(round)=>action(control,'settle',round);
    await button(a,'[data-route=hub]');
    await a.text('✓ 已投');
    await a.reload();
    await a.text('✓ 已投');
    assert.equal((await action(a,'settle',1)).status,403);
    assert.equal((await settle(1)).game.mines.EMBER.progress.hub,2);
    await button(a,'[data-to=TIDE]');
    await b.text('EMBER 在交界处等你');
    assert.equal((await action(a,'invite',2,'TIDE')).status,409);
    await button(b,'[data-reply=EMBER]');
    await b.text('✓ 已投');
    const r2=await settle(2);
    assert.equal(r2.game.station,null);
    assert.equal(r2.game.mines.TIDE.progress.hub,2);
    const r3=await settle(3);
    assert.equal(r3.game.station.height,1008432);
    await Promise.all([a.text('1,008,432'),b.text('1,008,432')]);
    await button(a,'[data-title="初光站"]');
    await button(b,'[data-title="初光站"]');
    await b.text('TIDE 55%');
    const pair=await Promise.all([settle(4),settle(4)]);
    assert.deepEqual(pair.map(x=>x.duplicate).sort(),[false,true]);
    assert.deepEqual(pair[0].settlement,pair[1].settlement);
    await a.text('2,400');
    await b.text('初光站');
    const afterFour=await api(a,'state');
    assert.equal(afterFour.game.mines.EMBER.myEarned,2400);
    assert.equal(afterFour.game.mines.EMBER.balance,8000);
    assert.equal(afterFour.game.mines.TIDE.myEarned,null);
    assert.equal(afterFour.game.ledger.length,12);
    await select(b,'MOSS-A');
    assert.equal((await action(b,'vote',5,'hub')).status,200);
    const r5=await settle(5);
    assert.deepEqual(r5.game.station.founders,['EMBER','TIDE']);
    assert.deepEqual(r5.game.station.members,['EMBER','TIDE','MOSS']);
    for(let round=6;round<=12;round++) assert.equal((await settle(round)).status,200);
    assert.equal((await action(b,'vote',12,'relic')).status,409);
    assert.equal((await settle(12)).duplicate,true);
    await a.text('矿季已归档');
    const next=await api(control,'new',{});
    assert.equal(next.status,201);
    const archived=await api(a,'state?season='+seasonId);
    assert.equal(archived.game.round,12);
    assert.equal(archived.game.station.title,'初光站');
    assert.equal(await b.evaluate('document.documentElement.scrollWidth <= innerWidth'),true);
    console.log('PASS LODE144: independent desktop/mobile contexts, role isolation, refresh, invite, first arrival, four-round naming and allocation, idempotency, third mine, 12-round archive and new season');
  } finally {
    for(const browserContextId of contexts) await call('Target.disposeBrowserContext',{browserContextId});
    ws.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
