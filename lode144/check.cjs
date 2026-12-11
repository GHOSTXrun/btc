'use strict';
const a=require('node:assert/strict');
const {MINES,ORDER,H0,LIMIT,newGame,vote,invite,nameVote,splitUnits,closeRound}=require('./rules.cjs');
let count=0;
function check(label,fn){fn();console.log('PASS',++count,label);}
function next(s){a.equal(closeRound(s,s.round+1),true);}
function fourRound(){
  const s=newGame();vote(s,'EMBER',0,'hub');next(s);a.ok(invite(s,'EMBER','TIDE'));
  vote(s,'TIDE',0,'hub');next(s);next(s);
  nameVote(s,'EMBER',0,'初光站');nameVote(s,'TIDE',0,'初光站');next(s);return s;
}
check('无人投票照常分配并结转工点',()=>{const s=newGame();next(s);a.equal(s.mines.EMBER.work,2);a.deepEqual(s.mines.EMBER.earned,[600,400]);a.equal(s.mines.EMBER.locked,null);});
check('改票覆盖旧票',()=>{const s=newGame();vote(s,'EMBER',0,'hub');vote(s,'EMBER',0,'relic');next(s);a.equal(s.mines.EMBER.discovered,1);a.equal(s.mines.EMBER.progress.hub,0);});
check('平票留存储备',()=>{const s=newGame();vote(s,'MOSS',0,'hub');vote(s,'MOSS',1,'relic');next(s);a.equal(s.mines.MOSS.work,1);a.equal(s.mines.MOSS.locked,null);});
check('施工锁路与邀请去重',()=>{const s=newGame();a.equal(invite(s,'EMBER','TIDE'),false);vote(s,'EMBER',0,'hub');next(s);a.equal(vote(s,'EMBER',0,'relic'),false);a.ok(invite(s,'EMBER','TIDE'));a.equal(invite(s,'EMBER','TIDE'),false);a.deepEqual(s.mines.TIDE.ballots,[null,null]);});
check('重放或跳轮不写账',()=>{const s=newGame();next(s);const before=JSON.stringify(s);a.equal(closeRound(s,1),false);a.equal(closeRound(s,3),false);a.equal(JSON.stringify(s),before);});
check('四轮样例的高度、创站、站名和分配',()=>{const s=fourRound();a.equal(s.station.height,1008432);a.deepEqual(s.station.founders,['EMBER','TIDE']);a.equal(s.station.title,'初光站');a.deepEqual([s.mines.EMBER.netTotal,s.mines.EMBER.earned[0],s.mines.EMBER.balance],[4000,2400,8000]);});
check('第三矿接入不覆盖署名',()=>{const s=fourRound();vote(s,'MOSS',0,'hub');next(s);a.deepEqual(s.station.members,['EMBER','TIDE','MOSS']);a.deepEqual(s.station.founders,['EMBER','TIDE']);a.equal(s.station.title,'初光站');});
check('单方或恰好半数不能命名',()=>{const s=newGame();vote(s,'TIDE',0,'hub');vote(s,'MOSS',0,'hub');for(let i=0;i<5;i++)next(s);nameVote(s,'TIDE',0,'初光站');next(s);a.equal(s.station.title,null);nameVote(s,'MOSS',0,'初光站');next(s);a.equal(s.station.title,null);nameVote(s,'MOSS',1,'初光站');next(s);a.equal(s.station.title,'初光站');});
check('单轮单路与余量结转',()=>{const s=newGame();for(let i=0;i<3;i++)next(s);vote(s,'EMBER',0,'relic');next(s);a.deepEqual(s.mines.EMBER.progress,{hub:0,relic:2});a.equal(s.mines.EMBER.work,6);});
check('不同矿分别发现同一遗迹',()=>{const s=newGame();vote(s,'TIDE',0,'relic');vote(s,'MOSS',0,'relic');for(let i=0;i<3;i++)next(s);a.equal(s.mines.TIDE.discovered,2);a.equal(s.mines.MOSS.discovered,3);});
check('零工作与零收入独立',()=>{const s=newGame();vote(s,'EMBER',0,'hub');closeRound(s,1,{...MINES,EMBER:{...MINES.EMBER,work:0},TIDE:{...MINES.TIDE,net:0}});a.equal(s.mines.EMBER.progress.hub,0);a.equal(s.mines.EMBER.netTotal,1000);a.equal(s.mines.TIDE.work,1);a.equal(s.mines.TIDE.netTotal,0);});
check('整数分配守恒及同余数顺序',()=>{for(const n of [0,1,3,101,12345])for(const id of ORDER)a.equal(splitUnits(n,MINES[id].weights).reduce((a,b)=>a+b,0),n);a.deepEqual(splitUnits(3,[50,50]),[2,1]);});
check('同时到达只建一站',()=>{const s=newGame();for(let i=0;i<4;i++)next(s);for(const id of ORDER)vote(s,id,0,'hub');next(s);a.deepEqual(s.station.founders,['EMBER','TIDE']);a.equal(s.station.members.length,3);a.equal(s.history.filter(e=>e.message.includes('车站建成')).length,1);});
check('封季档案只读',()=>{const s=fourRound();while(s.round<LIMIT)next(s);const before=JSON.stringify(s);a.equal(closeRound(s,LIMIT+1),false);a.equal(vote(s,'MOSS',0,'hub'),false);a.equal(invite(s,'EMBER','MOSS'),false);a.equal(nameVote(s,'EMBER',0,'初光站'),false);a.equal(JSON.stringify(s),before);a.equal(s.history.at(-1).height,H0+LIMIT*144);});
console.log('LODE144 ·',count,'checks passed.');
