const $=id=>document.getElementById(id), num=n=>n.toLocaleString('en-US');
const STORAGE='lode144.shared.token';
const pathname=location.pathname.split('/');
const seasonPath=['seasons','stations'].includes(pathname[2]) ? Number(pathname[3]) : null;
let seasonId=null, role=null, roles=[], updated='', busy=false;
let token=localStorage.getItem(STORAGE);
let game=newGame(), mine=MINES[pathname[3]] ? pathname[3] : 'EMBER', notice='';
const controller=()=>role?.id==='controller';
const canVote=()=>role?.mine===mine && !finished();
const seasonQuery=seasonPath ? '?season='+seasonPath : '';
const finished=()=>game.round===LIMIT;
const tracks={
 EMBER:{start:[126,130],hub:'M126 130H210L246 166H312L370 222',relic:'M126 130L79 177V252L116 289'},
 TIDE:{start:[625,125],hub:'M625 125H521L464 182H410L370 222',relic:'M625 125L671 171V246L596 321'},
 MOSS:{start:[342,374],hub:'M342 374L300 332V292L370 222',relic:'M342 374H504L557 321H596'}
};
function marker(id){
 const [x,y]=tracks[id].start,c=MINES[id].color;
 return '<g transform="translate('+x+' '+y+')">'+(id===mine?'<circle r="25" stroke="'+c+'" stroke-dasharray="3 4" fill="none"/>':'')+'<path d="m-17 5 5 -15 12 -7 13 7 4 16 -12 8 -14 -1Z" fill="'+c+'" stroke="#151a15" stroke-width="3"/><path d="m-12 -10 13 4 -1 -11m1 11 4 20 12 -8m-16 -12 -10 19" fill="none" stroke="#24362b" stroke-width="2"/><text y="'+(id==='MOSS'?55:-34)+'" text-anchor="middle" font-size="15" font-weight="700" fill="'+c+'">'+id+'</text></g>';
}
function relic(id,x,y){
 const found=ORDER.some(k=>MINES[k].site===id&&game.mines[k].discovered);
 return '<g transform="translate('+x+' '+y+')"><path d="M0 -12 12 0 0 12 -12 0Z" stroke="#d4be97" stroke-width="2" fill="'+(found?'#efb776':'#252d24')+'"/><circle r="3" fill="#c5b58c"/><text y="30" text-anchor="middle" font-size="13" fill="#ded9c0">'+RELICS[id]+'</text></g>';
}
function drawMap(){
 let art='<title id="map-title">LODE144 第一矿区地下路线图</title><desc id="map-desc">三座矿分别通向遗迹和中央会师点。可在控制台阅读各条路线的数值进度。</desc><defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" stroke="#344033" stroke-opacity=".58" fill="none"/><circle r="1.5" fill="#55604b"/></pattern></defs><rect width="760" height="440" fill="#191e19"/>';
 for(const line of ['M-40 67 64 43 142 74 226 31 324 66 427 24 520 43 632 8 790 46','M-20 305 33 318 94 364 197 349 255 370 316 353','M431 435 470 399 561 409 653 361 701 377 795 327','M569 39 613 59 679 48 718 80 790 85'])
 for(let i=0;i<4;i++)art+='<path d="'+line+'" transform="translate(0 '+i*10+')" fill="none" stroke="#4b513c" opacity=".35"/>';
 art+='<rect width="760" height="440" fill="url(#grid)"/>';
 for(const id of ORDER)for(const route of ['hub','relic']){
   const d=tracks[id][route],pct=100*game.mines[id].progress[route]/MINES[id][route];
   art+='<path d="'+d+'" fill="none" stroke="#829078" stroke-width="2.5" stroke-dasharray="4 7"/>';
   if(pct)art+='<path d="'+d+'" fill="none" stroke="'+MINES[id].color+'" stroke-width="5" stroke-linejoin="round" pathLength="100" stroke-dasharray="'+pct+' '+(101-pct)+'"/>';
 }
 const color=game.station?'#ffbe6c':'#bbc7a5';
 art+=relic('R1',116,289)+relic('R2',596,321)+ORDER.map(marker).join('');
 art+='<g transform="translate(370 222)"><path d="m0 -19 18 10v19l-18 10 -18 -10v-19Z" stroke="'+color+'" stroke-width="2" fill="#293126"/><path d="m-8 4 8 -9 8 9v5H-8Z" fill="'+color+'"/><text text-anchor="middle" y="-34" font-size="14" font-weight="700" fill="'+color+'">'+(game.station?(game.station.title||'联合车站'):'交会点 H-07')+'</text></g>';
 $('map').innerHTML=art;
}
function render(){
 const focused = document.activeElement;
 const key = focused?.matches('button') ? Object.keys(focused.dataset)[0] : null;
 const openRows=Array.from(document.querySelectorAll('.ledger-row[open]'),row=>row.dataset.round);
 const m=game.mines[mine],cfg=MINES[mine],st=game.station;
 document.documentElement.style.setProperty('--c',cfg.color);
 $('clock').innerHTML='<div class="k">'+(finished()?'矿季已归档':'第 '+String(game.round+1).padStart(2,'0')+' / 12 轮')+'</div><div class="badge">已结区块 '+num(H0+game.round*144)+'</div>';
 $('advance').hidden=!controller();
 $('advance').disabled=finished();
 $('reset').hidden=!controller();
 $('minepick').innerHTML=ORDER.map(id=>'<button data-mine="'+id+'" aria-pressed="'+(id===mine)+'" style="--c:'+MINES[id].color+'">'+id+'</button>').join('');
 $('role').innerHTML=['<option value="">访客</option>',...roles.map(r=>'<option value="'+r.id+'">'+r.mine+' 持有人 '+r.label+' · '+r.weight+'% 票权</option>'),'<option value="controller">演示控制端</option>'].join('');
 $('role').value=role?.id||'';
 $('work').textContent='储备 '+m.work+' 工点';
 $('routes').innerHTML=['hub','relic'].map(route=>{
   const done=m.progress[route]===cfg[route],chosen=m.myVote===route;
   return '<button class="route" data-route="'+route+'" '+(!canVote()||m.locked||done?'disabled':'')+' aria-pressed="'+chosen+'"><span><b>'+(route==='hub'?'交会点 H-07':RELICS[cfg.site])+'</b><small>'+m.progress[route]+' / '+cfg[route]+' 工点 · 本轮 '+m.tallies[route]+' 票权</small></span><span>'+(done?'已到达':m.locked===route?'掘进中':chosen?'✓ 已投':canVote()?'投票':'查看')+'</span></button>';
 }).join('');
 $('statehint').textContent=finished()?'矿季封存，可查看矿志和账本。':m.locked?'施工持续至目的地，剩余工点自动结转。':m.arrival&&m.discovered?'两条路线均已完成。':'平票或无人投票时储存工点。你可以在结算前改票。';
 const incoming=game.invites.filter(i=>i.to===mine&&!m.arrival);
 let flags='<h3>会师邀请</h3>';
 for(const i of incoming)flags+='<div class="chips"><span class="minor flag">'+i.from+' 在交界处等你</span><button data-reply="'+i.from+'" '+(!canVote()||m.locked?'disabled':'')+'>响应并投会师路线</button></div>';
 if((m.locked==='hub'||m.arrival)&&canVote()){
   const options=ORDER.filter(id=>id!==mine&&!game.mines[id].arrival);
   flags+='<div class="chips">'+options.map(id=>{const sent=game.invites.some(i=>i.from===mine&&i.to===id);return '<button data-to="'+id+'" '+(sent?'disabled':'')+'>'+(sent?'已邀请 ':'向其插旗 · ')+id+'</button>';}).join('')+'</div>';
   if(!options.length)flags+='<p class="minor">各矿均已抵达交会点。</p>';
 }else if(!incoming.length)flags+='<p class="minor">会师路线开工后，可以邀请邻矿从另一侧掘进。</p>';
 $('flags').innerHTML=flags;
 const joined=ORDER.filter(id=>game.mines[id].arrival);
 $('mapfoot').innerHTML='<span><strong>'+joined.length+' / 3</strong> 矿站抵达 H-07</span><span>已发现遗迹 <strong>'+new Set(ORDER.filter(id=>game.mines[id].discovered).map(id=>MINES[id].site)).size+' / 2</strong></span>';
 if(!st)$('station').innerHTML='<h3>联合车站</h3><p class="minor">'+(joined.length?joined[0]+' 已经抵达，等待第二座矿打通另一侧。':'任意两座矿连到 H-07 后，车站将记下创站矿与贯通区块。')+'</p>';
 else{
   let panel='<h2><strong>'+(st.title||'H-07 联合车站')+'</strong></h2><p class="minor">创站 '+st.founders.join(' × ')+' · 贯通区块 '+num(st.height)+' · 已接入 '+st.members.join(' / ')+'</p>';
   if(!st.title){
     panel+='<p class="minor">两座创站矿各自超过 50% 的票权同意同一站名，结算时正式命名。</p>';
     if(st.founders.includes(mine)&&role?.mine===mine)panel+='<div class="chips">'+NAMES.map(n=>'<button data-title="'+n+'" '+(finished()?'disabled':'')+'>'+(st.myVote===n?'✓ ':'')+n+'</button>').join('')+'</div>';

   }
   panel+='<p class="minor">'+NAMES.map(n=>n+' '+st.founders.map(id=>id+' '+st.tallies[id][n]+'%').join(' / ')).join('　')+'</p>';
   $('station').innerHTML=panel+'<p class="history-link"><a href="/lode144/stations/'+seasonId+'/H-07">永久站牌 H-07</a> · <a href="/lode144/seasons/'+seasonId+'">'+(finished()?'季末矿志':'本季矿志')+'</a></p>';
 }
 $('ledger-title').textContent=mine+' 矿库与分配';
 $('metrics').innerHTML=[['租赁预算余额',m.balance],['累计矿池净到账',m.netTotal],['当前持有人累计分配',m.myEarned]].map(([label,v])=>'<div class="metric"><small>'+label+'</small><strong>'+(v===null?'—':num(v))+'</strong></div>').join('');
 $('ledger-note').textContent='每轮样例为手续费入库 '+num(cfg.fee)+'，租赁支出 '+num(cfg.rent)+'，矿池净到账 '+num(cfg.net)+'，有效工作量 '+cfg.work+' 工点。';
 $('map-text').innerHTML=ORDER.map(id=>{const m=game.mines[id], c=MINES[id]; return '<li><a href="/lode144/mines/'+id+'">'+id+'</a> · 交会 '+m.progress.hub+'/'+c.hub+' · '+RELICS[c.site]+' '+m.progress.relic+'/'+c.relic+' · 储备 '+m.work+' 工点'+(m.discovered?' · 第 '+m.discovered+' 轮发现':'')+'</li>';}).join('');
 $('ledger-rows').innerHTML=game.ledger.filter(e=>e.id===mine).reverse().map(e=>'<details class="ledger-row" data-round="'+e.round+'" '+(openRows.includes(String(e.round))?'open':'')+'><summary>第 '+e.round+' 轮 · 净到账 '+num(e.net)+' 模拟 sat</summary><p class="minor">期初 '+num(e.opening)+' · 手续费 '+num(e.fee)+' · 租金 '+num(e.rent)+' · 期末 '+num(e.closing)+'</p><p class="minor">工作 '+num(e.work)+' 工点（'+e.workStatus+'） · 净到账 '+num(e.net)+'（'+e.incomeStatus+'） · 本人应分 '+(e.myAmount===null?'—':num(e.myAmount))+'</p><p class="minor">'+e.payment+' · '+e.revisionStatus+' · '+e.settledAt+'</p></details>').join('');
 if(finished()&&!st) $('station').insertAdjacentHTML('beforeend','<p><a href="/lode144/seasons/'+seasonId+'">季末矿志</a></p>');
 $('log').innerHTML=game.history.length?game.history.slice().reverse().map(e=>'<li>第 '+e.round+' 轮 · '+e.message+'</li>').join(''):'<li>三座矿已就位，第一轮路线开放投票。</li>';
 $('message').textContent=notice;drawMap();
}

async function api(path, body) {
 const headers={'Content-Type':'application/json'};
 if(token) headers.Authorization='Bearer '+token;
 const res=await fetch('/api/lode144/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
 const data=await res.json();
 if(!res.ok) throw new Error(data.error);
 return data;
}
function accept(data, selectMine=false) {
 if(!selectMine && seasonId===data.seasonId && game.revision===data.game.revision && role?.id===data.role?.id) return;
 if(seasonId===data.seasonId && game.revision>data.game.revision) return;
 ({game,seasonId,role,roles,updated}=data);
 if(selectMine&&role?.mine)mine=role.mine;
 render();
}
async function run(operation) {
 if(busy || seasonId===null)return;
 busy=true;
 try{await operation();}catch(error){notice=error.message;}
 finally{busy=false;if(seasonId!==null)render();}
}
async function sync() {
 if(busy)return;
 try{
  const result=await api('state'+seasonQuery);
  if(!busy)accept(result,seasonId===null&&!MINES[pathname[3]]);
 }catch(error){$('message').textContent=error.message;}
}
async function submit(action,value) {
 await run(async()=>{
  const result=await api('action',{seasonId,roundId:game.round+1,action,value});
  notice=result.duplicate?'该轮已经结算。':({vote:'已记录你的路线票。',reply:'已响应邀请并记录你的路线票。',invite:'已向 '+value+' 插旗。',name:'已记录站名票。',settle:'本轮结算完成。'})[action];
  accept(result);
 });
}
document.addEventListener('click',ev=>{
 const button=ev.target.closest('button');if(!button||button.disabled||seasonId===null)return;
 if(button.dataset.mine){mine=button.dataset.mine;notice='';render();return;}
 if(button.dataset.route)return submit('vote',button.dataset.route);
 if(button.dataset.reply)return submit('reply',button.dataset.reply);
 if(button.dataset.to)return submit('invite',button.dataset.to);
 if(button.dataset.title)return submit('name',button.dataset.title);
 if(button.id==='advance')return submit('settle');
 if(button.id==='reset')return run(async()=>{
   if(!window.confirm('开一份新矿季？当前矿季链接仍可访问。'))return;
   await api('new',{});
   location.assign('/lode144');
 });
});
$('role').addEventListener('change',ev=>{
 const chosen=ev.target.value;
 run(async()=>{
  if(!chosen){token=null;localStorage.removeItem(STORAGE);}
  else{
   const code=chosen==='controller'?window.prompt('输入演示控制码'):undefined;
   if(code===null)return;
   const session=await api('session',{role:chosen,code});
   token=session.token;localStorage.setItem(STORAGE,token);
  }
  notice='';accept(await api('state'+seasonQuery),true);
 });
});
sync();
setInterval(sync,800);
