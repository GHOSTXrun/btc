'use strict';

const MINES = {
  EMBER: {name:'烬岩矿',color:'#ffac56',hub:4,relic:2,site:'R1',work:2,weights:[60,40],fee:12000,rent:10000,net:1000},
  TIDE: {name:'潮汐矿',color:'#65ceff',hub:3,relic:2,site:'R2',work:1,weights:[55,45],fee:8000,rent:7200,net:600},
  MOSS: {name:'苔原矿',color:'#8cd7a6',hub:5,relic:3,site:'R2',work:1,weights:[50,50],fee:6000,rent:5400,net:400}
};
const ORDER=Object.keys(MINES), H0=1008000, LIMIT=12;
const RELICS={R1:'琥珀化石',R2:'潮纹石碑'};
const NAMES=['初光站','三岔灯塔','琥珀渡口'];
const blankMine=()=>({progress:{hub:0,relic:0},arrival:null,locked:null,work:0,ballots:[null,null],balance:0,earned:[0,0],netTotal:0,discovered:null});
function newGame(){
  return {round:0,mines:Object.fromEntries(ORDER.map(id=>[id,blankMine()])),invites:[],station:null,history:[],ledger:[]};
}
function vote(s,id,person,path){
  const m=s.mines[id],cfg=MINES[id];
  if(s.round>=LIMIT||!['hub','relic'].includes(path)||![0,1].includes(person)||m.locked||m.progress[path]>=cfg[path])return false;
  m.ballots[person]=path;
  return true;
}
function invite(s,from,to){
  const m=s.mines[from];
  if(s.round>=LIMIT||from===to||!MINES[to]||(!m.arrival&&m.locked!=='hub')||s.mines[to].arrival||s.invites.some(i=>i.from===from&&i.to===to))return false;
  s.invites.push({from,to,round:s.round+1});
  return true;
}
function nameVote(s,id,person,name){
  const st=s.station;
  if(s.round>=LIMIT||!st||st.title||!st.founders.includes(id)||!NAMES.includes(name)||![0,1].includes(person))return false;
  st.votes[id][person]=name;
  return true;
}
function weighted(ballots,weights,choice){
  return ballots.reduce((sum,v,i)=>sum+(v===choice?weights[i]:0),0);
}
function splitUnits(units,weights){
  const sum=weights.reduce((a,b)=>a+b,0);
  const amounts=weights.map(w=>Math.floor(units*w/sum));
  const remainder=units-amounts.reduce((a,b)=>a+b,0);
  const ranked=weights.map((w,i)=>[i,(units*w)%sum]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
  for(let i=0;i<remainder;i++)amounts[ranked[i][0]]++;
  return amounts;
}
function closeRound(s,expectedRound,fixtures=MINES){
  if(expectedRound!==s.round+1||expectedRound>LIMIT)return false;
  const round=expectedRound,height=H0+round*144;
  const log=message=>s.history.push({round,height,message});
  for(const id of ORDER){
    const m=s.mines[id],cfg=MINES[id],f=fixtures[id],distribution=splitUnits(f.net,cfg.weights);
    m.balance+=f.fee-f.rent;
    m.netTotal+=f.net;
    distribution.forEach((v,i)=>m.earned[i]+=v);
    m.work+=f.work;
    s.ledger.push({round,id,fee:f.fee,rent:f.rent,net:f.net,distribution,work:f.work});
    if(!m.locked){
      const h=weighted(m.ballots,cfg.weights,'hub'),r=weighted(m.ballots,cfg.weights,'relic');
      if(h!==r)m.locked=h>r?'hub':'relic';
    }
    m.ballots=[null,null];
    if(!m.locked)continue;
    const route=m.locked,n=Math.min(cfg[route]-m.progress[route],m.work);
    m.progress[route]+=n;
    m.work-=n;
    if(m.progress[route]===cfg[route]){
      if(route==='hub'){m.arrival=round;log(id+' 抵达交会点 H-07');}
      else{m.discovered=round;log(id+' 发现「'+RELICS[cfg.site]+'」');}
      m.locked=null;
    }
  }
  const members=ORDER.filter(id=>s.mines[id].arrival).sort((a,b)=>s.mines[a].arrival-s.mines[b].arrival||ORDER.indexOf(a)-ORDER.indexOf(b));
  if(s.station){
    const st=s.station;
    if(members.length>st.members.length)log('新隧道接入车站 · '+members.filter(v=>!st.members.includes(v)).join('、'));
    st.members=members;
    if(!st.title){
      for(const name of NAMES){
        if(st.founders.every(id=>weighted(st.votes[id],MINES[id].weights,name)>50)){
          st.title=name;log('两座创站矿共同命名「'+name+'」');break;
        }
      }
    }
  }else if(members.length>=2){
    const founders=members.slice(0,2);
    s.station={members,founders,round,height,title:null,votes:Object.fromEntries(founders.map(id=>[id,[null,null]]))};
    log(founders.join(' × ')+' 双向贯通，H-07 车站建成');
  }
  if(round===LIMIT)log('第一矿季地图归档');
  s.round=round;
  return true;
}
if(typeof module!=='undefined'&&module.exports)module.exports={MINES,ORDER,H0,LIMIT,RELICS,NAMES,newGame,vote,invite,nameVote,weighted,splitUnits,closeRound};
