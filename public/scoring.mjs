export const RULES = Object.freeze({focusCap:30, trainingCap:25, nutritionCap:25, movementCap:20, cardioMinutes:30, streakThreshold:70, freezeEvery:7, freezeCap:2});
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,Number(n)||0));
export const round = n => Math.round((n+Number.EPSILON)*10)/10;
export const addDays = (key,n) => { const d=new Date(key+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
export function localParts(date=new Date(),zone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
}
export function dayKey(date=new Date(),zone) {
  const p=localParts(date,zone),key=`${p.year}-${p.month}-${p.day}`;
  return Number(p.hour)<4?addDays(key,-1):key;
}
function zonedFourAM(key,zone) {
  const target=Date.parse(key+'T04:00:00Z'); let guess=target;
  for(let i=0;i<4;i++) { const p=localParts(new Date(guess),zone); const wall=Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`); guess+=target-wall; }
  return guess;
}
export function nextReset(date=new Date(),zone) { return zonedFourAM(addDays(dayKey(date,zone),1),zone); }
export function splitFocus(start,end,zone) {
  const segments=[]; let cursor=start;
  while(cursor<end) { const stop=Math.min(end,nextReset(new Date(cursor),zone)); if(stop<=cursor)break; segments.push({key:dayKey(new Date(cursor),zone),minutes:(stop-cursor)/60000,at:new Date(cursor).toISOString()});cursor=stop; }
  return segments;
}
export function nutritionScore(actual,targets) {
  const keys=['calories','protein','carbs','fat'];
  if(!keys.every(k=>Number(targets[k])>0))return 0;
  // Full credit within 5%; linear decline to zero at 25% deviation, equally weighted.
  return keys.reduce((sum,k)=>sum+clamp(1-Math.max(0,Math.abs((Number(actual[k])||0)-targets[k])/targets[k]-.05)/.2,0,1),0)/4*25;
}
export function scoreDay(record={},profile={}) {
  const entries=record.entries||[],sum=(type,key='minutes')=>entries.filter(e=>e.type===type).reduce((s,e)=>s+Math.max(0,Number(e[key])||0),0);
  const focusMinutes=sum('focus'),distractionMinutes=entries.filter(e=>e.type==='distraction'&&e.reviewStatus!=='approved').reduce((s,e)=>s+Math.max(0,Number(e.minutes)||0),0);
  const focusBaseline=Math.min(30,focusMinutes/60*5),deduction=distractionMinutes/60*5;
  const focus=clamp(focusBaseline-deduction,0,30);
  const workout=entries.some(e=>e.type==='workout')?15:0,cardioMinutes=sum('cardio'),cardio=clamp(cardioMinutes/30*10,0,10),training=workout+cardio;
  const actual=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,sum('food',k)]));
  const nutrition=nutritionScore(actual,record.targets||profile.targets||{}),steps=clamp(record.steps,0,200000),movement=clamp(steps/1000*2,0,20);
  const pillars={focus:round(focus),training:round(training),nutrition:round(nutrition),movement:round(movement)};
  return {...pillars,focusBaseline,deduction,focusMinutes,distractionMinutes,workout,cardio,cardioMinutes,actual,steps,base:round(Object.values(pillars).reduce((sum,n)=>sum+n,0))};
}
export function streakInfo(state,today) {
  const records=state.records||{},keys=Object.keys(records).filter(k=>k<=today).sort();let streak=0,last=null,monthActive=0,monthUsed=0;
  for(const key of keys) {
    const r=records[key],qualifies=scoreDay(r,state.profile).base>=70;
    if(key.slice(0,7)===today.slice(0,7)){if(qualifies)monthActive++;if(r.frozen)monthUsed++;}
    if(last&&addDays(last,1)!==key)streak=0;
    if(qualifies)streak++; else if(!r.frozen&&key!==today)streak=0;
    last=key;
  }
  if(last&&last<addDays(today,-1))streak=0;
  const earned=Math.min(2,Math.floor(monthActive/7)),available=Math.max(0,earned-monthUsed),multiplier=1+Math.min(3,Math.floor(streak/7))*.05;
  return {streak,multiplier,earned,available,monthActive,monthUsed};
}
export function scoredRecord(state,key) { const score=scoreDay(state.records[key],state.profile);const info=streakInfo(state,key);const bonus=round(score.base*(info.multiplier-1));return {...score,...info,total:round(score.base+bonus),bonus}; }
export function weeklyScore(state,today) {
  const weekday=new Date(today+'T12:00:00Z').getUTCDay(),monday=addDays(today,-((weekday+6)%7));
  return round(Object.keys(state.records).filter(k=>k>=monday&&k<=today).reduce((sum,k)=>sum+scoredRecord(state,k).total,0));
}
export function makeRecord(profile) {return {entries:[],steps:0,frozen:false,targets:{...profile.targets}};}
export function makeState(today,zone) {
  const profile={name:'You',zone,targets:{calories:2200,protein:150,carbs:250,fat:65},split:['Recovery','Upper body','Lower body','Recovery','Push','Pull','Legs']};
  return {version:1,demo:false,profile,records:{[today]:makeRecord(profile)},timer:null};
}
export function makeDemo(today,zone) {
  const state=makeState(today,zone);state.demo=true;
  for(let i=13;i>=0;i--) {
    const key=addDays(today,-i),r=makeRecord(state.profile),at=key+'T18:00:00Z',id='demo-'+key;
    r.entries=[{id:id+'f',type:'focus',title:i?'Deep work':'Product design · Deep work',minutes:i?260+(i%3)*20:240,at,source:'manual'},
      {id:id+'w',type:'workout',title:'Scheduled training completed',minutes:55,at,source:'manual'},
      {id:id+'c',type:'cardio',title:'Afternoon walk · Dedicated cardio',minutes:i?25:20,at,source:'manual'},
      {id:id+'n',type:'food',title:'Meals logged today',calories:i?2110:2050,protein:145,carbs:235,fat:62,at,source:'manual'}];
    if(!i)r.entries.push({id:id+'d',type:'distraction',title:'Social media',minutes:15,at,source:'manual'});
    r.steps=i?7800+(i%4)*450:7350;state.records[key]=r;
  }
  return state;
}
