import {dayKey,addDays,nextReset,scoreDay,scoredRecord,streakInfo,weeklyScore,makeState,round,splitFocus} from './scoring.mjs';
import {catalog,normalizeProduct,normalizeRestaurant} from './foods.mjs';
import {catalogSummary,searchCatalog} from './catalog.mjs';

export class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new ApiError(status,message);};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const parse=(s,fallback)=>{try{return JSON.parse(s)}catch{return fallback}};
const id=()=>crypto.randomUUID();
const string=(v,label,max=100)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,`${label} must be 1–${max} characters.`);return v.trim();};
const number=(v,label,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail(400,`${label} must be between ${min} and ${max}.`);return v;};
const nutrients=data=>Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,number(data[k],k,0,k==='calories'?20000:2000)]));
function nutritionReference(data){
 if(!data)return null;
 if(!['g','ml','serving'].includes(data.unit))fail(400,'Confirm the food portion unit.');
 const ref={foodId:string(data.foodId,'Food ID',180),provider:string(data.provider,'Food source',100),unit:data.unit,amount:number(data.amount,'Food amount',.01,10000),basis:number(data.basis,'Food nutrient basis',.01,10000)};
 if(data.year!==undefined)ref.year=number(data.year,'Menu year',1900,2100);
 if(data.url){let url;try{url=new URL(string(data.url,'Source URL',1500));}catch{fail(400,'The food source URL is invalid.');}if(url.protocol!=='https:')fail(400,'Food source links must use HTTPS.');ref.url=url.href;}
 return ref;
}
function targets(data){const n=nutrients(data);if(Object.values(n).some(v=>v<=0))fail(400,'Each target must be greater than zero.');return n;}
function validZone(zone){try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return zone;}catch{fail(400,'Choose a valid IANA time zone.');}}
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(v=>v.toString(16).padStart(2,'0')).join('');
const invite=()=>Array.from(crypto.getRandomValues(new Uint8Array(9))).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
export function sessionElapsed(t,now){return Math.min(t.duration*60000,t.elapsed+(t.status==='running'?Math.max(0,now-t.started_at):0));}
function profile(row){return row?{id:row.id,name:row.name,zone:row.zone,targets:parse(row.targets,{}),split:parse(row.split,[]),blacklist:parse(row.blacklist,[]),createdAt:row.created_at}:null;}
async function cipher(value,key,decrypt=false){
  if(!key)fail(503,'Secure integration storage is not configured.');
  const bytes=Uint8Array.from(atob(key),x=>x.charCodeAt(0));
  const k=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
  if(decrypt){const [iv,data]=value.split('.').map(x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},k,data));}
  const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(value)));
  const b64=v=>btoa(String.fromCharCode(...v));return b64(iv)+'.'+b64(encrypted);
}

export async function handleApi(request,ctx){
 try {
  const {db,identity,env={}}=ctx,now=ctx.now??Date.now(),stamp=new Date(now).toISOString(),url=new URL(request.url),path=url.pathname.replace(/^\/api\/?/,'').split('/').filter(Boolean),method=request.method;
  if(!identity?.id) return json({error:'Sign in to save your progress.',signIn:'/signin-with-chatgpt?return_to=/'},401);
  if(!db)fail(503,'The database is not available yet. Please try again shortly.');
  if(method!=='GET') {
    const origin=request.headers.get('origin');if(origin&&origin!==url.origin)fail(403,'This request must come from Stride.');
    if(!request.headers.get('content-type')?.startsWith('application/json'))fail(415,'Send JSON data.');
    if(Number(request.headers.get('content-length'))>131072)fail(413,'That request is too large.');
  }
  const raw=method==='GET'?'':await request.text();if(raw.length>131072)fail(413,'That request is too large.');
  let body={};if(raw){try{body=JSON.parse(raw);}catch{fail(400,'That JSON could not be read.');}if(!body||Array.isArray(body)||typeof body!=='object')fail(400,'Send a JSON object.');}
  const q=(sql,...args)=>db.prepare(sql).bind(...args),all=async(sql,...args)=>(await q(sql,...args).all()).results;
  const first=(sql,...args)=>q(sql,...args).first(),run=(sql,...args)=>q(sql,...args).run();
  const actor=identity.id;
  const auditStmt=(action,detail)=>q('INSERT INTO audit (id,user_id,action,detail,at) VALUES (?,?,?,?,?)',id(),actor,action,JSON.stringify(detail),stamp);
  async function limit(key,max,windowMs=60000){const k=`${key}:${Math.floor(now/windowMs)}`;const row=await first('INSERT INTO limits (key,count) VALUES (?,1) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',k);if(row.count>max)fail(429,'A little too fast. Please wait a minute and try again.');}
  let user=profile(await first('SELECT * FROM users WHERE id=?',actor));
  if(path[0]==='setup'&&method==='POST'){
    if(user)fail(409,'Your account is already set up.');
    const zone=validZone(string(body.zone,'Time zone')),name=string(body.name,'Name',36),defaults=makeState(dayKey(new Date(now),zone),zone).profile;
    await run('INSERT OR IGNORE INTO users (id,name,zone,targets,split,blacklist,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',actor,name,zone,JSON.stringify(body.targets?targets(body.targets):defaults.targets),JSON.stringify(defaults.split),JSON.stringify(['Instagram','TikTok','YouTube','Reddit','X']),stamp,stamp);
    user=profile(await first('SELECT * FROM users WHERE id=?',actor));
  }
  if(!user){if(path[0]==='bootstrap')return json({needsSetup:true,identity:{name:identity.name},serverTime:now});fail(409,'Set up your profile first.');}
  const today=dayKey(new Date(now),user.zone);
  async function ensureDay(key=today){await run('INSERT OR IGNORE INTO days (user_id,day,targets,planned_split) VALUES (?,?,?,?)',actor,key,JSON.stringify(user.targets),user.split[new Date(key+'T12:00:00Z').getUTCDay()]||'Recovery');}
  await ensureDay();
  async function loadState(uid=actor){
    const p=uid===actor?user:profile(await first('SELECT * FROM users WHERE id=?',uid));if(!p)fail(404,'Member not found.');
    const [rows,events]=await Promise.all([all('SELECT * FROM days WHERE user_id=? ORDER BY day LIMIT 5000',uid),all("SELECT a.*,r.status AS review_status FROM activity a LEFT JOIN reviews r ON r.event_id=a.id WHERE a.user_id=? AND a.removed_at IS NULL ORDER BY a.at LIMIT 50000",uid)]);
    const records=Object.fromEntries(rows.map(r=>[r.day,{entries:[],steps:r.steps,stepSource:r.step_source,frozen:!!r.frozen,targets:parse(r.targets,{}),plannedSplit:r.planned_split,ruleVersion:r.rule_version}]));
    for(const e of events)if(records[e.day])records[e.day].entries.push({id:e.id,type:e.type,title:e.title,minutes:e.minutes,calories:e.calories,protein:e.protein,carbs:e.carbs,fat:e.fat,nutrition:parse(e.nutrition,null),source:e.source,sourceId:e.source_id,at:e.at,reviewStatus:e.review_status});
    return {version:2,profile:p,records};
  }
  async function member(leagueId){const m=await first('SELECT l.*,m.joined_at FROM leagues l JOIN members m ON m.league_id=l.id WHERE l.id=? AND m.user_id=?',leagueId,actor);if(!m)fail(403,'You are not a member of this league.');return m;}
  function activityStmt(data,key=today,source='manual',sourceId=data.id){return q('INSERT OR IGNORE INTO activity (id,user_id,day,type,title,minutes,calories,protein,carbs,fat,nutrition,source,source_id,at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',data.id,actor,key,data.type,data.title,data.minutes||0,data.calories||0,data.protein||0,data.carbs||0,data.fat||0,data.nutrition?JSON.stringify(data.nutrition):null,source,sourceId,data.at||stamp,stamp);}
  async function finishFocus(t){
    const elapsed=sessionElapsed(t,now);if(elapsed<1000)fail(400,'Focus for at least a second before finishing.');
    const intervals=parse(t.intervals,[]);if(t.status==='running')intervals.push([t.started_at,Math.min(now,t.started_at+Math.max(0,t.duration*60000-t.elapsed))]);
    let left=elapsed;const segments=new Map();
    for(const [start,end] of intervals){const stop=Math.min(end,start+left);if(stop<=start)continue;for(const seg of splitFocus(start,stop,user.zone)){const old=segments.get(seg.key);segments.set(seg.key,{minutes:(old?.minutes||0)+seg.minutes,at:old?.at||seg.at});}left-=stop-start;if(left<=0)break;}
    for(const key of segments.keys())await ensureDay(key);
    const stmts=[q("UPDATE focus_sessions SET status='finished',started_at=NULL,elapsed=?,version=version+1 WHERE user_id=? AND id=? AND status!='finished'",elapsed,actor,t.id)];
    for(const [key,seg] of segments)stmts.push(activityStmt({id:t.id+'_'+key,type:'focus',title:t.title,minutes:seg.minutes,at:seg.at},key,'timer',t.id+'_'+key));
    stmts.push(auditStmt('focus.finished',{sessionId:t.id,minutes:round(elapsed/60000)}));await db.batch(stmts);
  }
  const activeSession=()=>first("SELECT * FROM focus_sessions WHERE user_id=? AND status!='finished'",actor);
  if(path[0]==='timer'&&method==='POST'){
    await limit(actor+':timer',40);const t=await activeSession(),action=body.action;
    if(action==='start'){
      if(t)fail(409,'A focus session is already active.');const duration=number(body.duration,'Duration',1,90);if(![25,50,90].includes(duration))fail(400,'Choose a 25, 50, or 90 minute session.');
      const row=await first("INSERT INTO focus_sessions (user_id,id,title,duration,status,started_at,elapsed,intervals,version) VALUES (?,?,?,?,'running',?,0,'[]',0) ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,title=excluded.title,duration=excluded.duration,status='running',started_at=excluded.started_at,elapsed=0,intervals='[]',version=focus_sessions.version+1 WHERE focus_sessions.status='finished' RETURNING id",actor,id(),string(body.title||'Deep work','Session name'),duration,now);if(!row)fail(409,'A focus session is already active.');
    }else{
      if(!t)fail(409,'There is no active focus session.');
      if(action==='finish'||sessionElapsed(t,now)>=t.duration*60000)await finishFocus(t);
      else if(action==='pause'&&t.status==='running'){const intervals=[...parse(t.intervals,[]),[t.started_at,now]];await run("UPDATE focus_sessions SET status='paused',elapsed=?,started_at=NULL,intervals=?,version=version+1 WHERE user_id=? AND version=?",sessionElapsed(t,now),JSON.stringify(intervals),actor,t.version);}
      else if(action==='resume'&&t.status==='paused')await run("UPDATE focus_sessions SET status='running',started_at=?,version=version+1 WHERE user_id=? AND version=?",now,actor,t.version);
      else fail(409,'Refresh to see the latest session state.');
    }
    return json({ok:true});
  }
  if(path[0]==='activity'&&method==='POST'){
    await limit(actor+':activity',80);const eventId=string(body.id,'Activity ID',100),type=body.type;
    if(!['focus','workout','cardio','food','distraction'].includes(type))fail(400,'Choose a valid activity type.');
    const data={id:eventId,type,title:string(body.title,'Activity name'),at:stamp};
    if(['focus','cardio','distraction'].includes(type))data.minutes=number(body.minutes,'Minutes',1,1440);
    if(type==='food')Object.assign(data,nutrients(body),{nutrition:nutritionReference(body.nutrition)});
    if(body.day&&body.day!==today)fail(400,'Manual activity can only be logged in the current scoring day.');
    const existing=await first('SELECT id,user_id FROM activity WHERE id=?',eventId);if(existing){if(existing.user_id!==actor)fail(409,'Choose a new activity ID.');return json({ok:true,duplicate:true});}
    const statements=[activityStmt(data),auditStmt('activity.created',{id:eventId,type})];
    if(type==='distraction'&&body.exception){
      const leagueId=string(body.leagueId,'League');await member(leagueId);let evidence;try{evidence=new URL(body.evidence);}catch{fail(400,'Add a valid evidence link.');}if(evidence.protocol!=='https:')fail(400,'Evidence links must use HTTPS.');
      statements.push(q('INSERT INTO reviews (id,event_id,league_id,user_id,reason,evidence,status,created_at) VALUES (?,?,?,?,?,?,?,?)',id(),eventId,leagueId,actor,string(body.reason,'Reason',500),evidence.href,'pending',stamp));
    }
    await db.batch(statements);return json({ok:true},201);
  }
  if(path[0]==='activity'&&path[1]&&method==='DELETE'){
    const e=await first('SELECT * FROM activity WHERE id=? AND user_id=?',path[1],actor);if(!e)fail(404,'Activity not found.');if(e.day!==today)fail(409,'Closed scoring days cannot be edited.');if(e.source==='hevy')fail(409,'Synced workouts cannot be edited. Disconnecting a source does not erase its audit trail.');
    await db.batch([q('UPDATE activity SET removed_at=? WHERE id=? AND user_id=?',stamp,e.id,actor),q("UPDATE reviews SET status='cancelled',reviewed_at=? WHERE event_id=? AND status='pending'",stamp,e.id),auditStmt('activity.removed',{id:e.id})]);return json({ok:true});
  }
  if(path[0]==='steps'&&method==='POST'){
    const steps=number(body.steps,'Steps',0,200000);if(!Number.isInteger(steps))fail(400,'Steps must be a whole number.');
    const source=body.source==='health-import'?'health-import':'manual';
    await db.batch([q('UPDATE days SET steps=?,step_source=? WHERE user_id=? AND day=?',steps,source,actor,today),auditStmt('steps.updated',{steps,source})]);return json({ok:true});
  }
  if(path[0]==='freeze'&&method==='POST'){
    const s=await loadState(),info=streakInfo(s,today);if(s.records[today].frozen)return json({ok:true});if(!info.available)fail(409,'You have no earned freezes available this month.');if(scoreDay(s.records[today],user).base>=70)fail(409,'Your consistency goal is already reached. Save the freeze for another day.');
    await db.batch([q('UPDATE days SET frozen=1 WHERE user_id=? AND day=? AND frozen=0',actor,today),auditStmt('freeze.used',{day:today})]);return json({ok:true});
  }
  if(path[0]==='profile'&&method==='PATCH'){
    const name=string(body.name,'Name',36),t=targets(body.targets);if(!Array.isArray(body.split)||body.split.length!==7)fail(400,'Provide a plan for all seven days.');
    const split=body.split.map(x=>string(x,'Workout split',60)),blacklist=(Array.isArray(body.blacklist)?body.blacklist:[]).slice(0,30).map(x=>string(x,'App name',60));
    if(body.zone&&body.zone!==user.zone)fail(409,'Your scoring time zone is locked to keep streaks and competition consistent.');
    await db.batch([q('UPDATE users SET name=?,targets=?,split=?,blacklist=?,updated_at=? WHERE id=?',name,JSON.stringify(t),JSON.stringify(split),JSON.stringify(blacklist),stamp,actor),auditStmt('profile.updated',{targetsEffective:addDays(today,1)})]);return json({ok:true});
  }
  if(path[0]==='leagues'&&method==='POST'){
    await limit(actor+':leagues',12,3600000);
    if(path[1]==='join'){
      const code=string(body.code,'Invite code',80).replace(/\s/g,'').toUpperCase(),l=await first('SELECT * FROM leagues WHERE invite_hash=?',await hash(code));if(!l)fail(404,'That invite code is invalid or has been rotated.');
      if(await first('SELECT user_id FROM members WHERE league_id=? AND user_id=?',l.id,actor))return json({ok:true,leagueId:l.id});
      const joined=await first('SELECT count(*) AS n FROM members WHERE user_id=?',actor);if(joined.n>=10)fail(409,'You can join up to 10 leagues.');
      const count=await first('SELECT count(*) AS n FROM members WHERE league_id=?',l.id);if(count.n>=50)fail(409,'This league has reached its 50-member limit.');
      await db.batch([q('INSERT OR IGNORE INTO members (league_id,user_id,joined_at) VALUES (?,?,?)',l.id,actor,stamp),auditStmt('league.joined',{leagueId:l.id})]);return json({ok:true,leagueId:l.id});
    }
    if(path[1]&&path[2]==='invite'){
      const l=await member(path[1]);if(l.owner_id!==actor)fail(403,'Only the league owner can rotate invitations.');const code=invite();await db.batch([q('UPDATE leagues SET invite_hash=? WHERE id=?',await hash(code),l.id),auditStmt('league.invite_rotated',{leagueId:l.id})]);return json({code,leagueId:l.id});
    }
    if(path[1])fail(404,'League action not found.');
    const count=await first('SELECT count(*) AS n FROM members WHERE user_id=?',actor);if(count.n>=10)fail(409,'You can join up to 10 leagues.');
    const leagueId=id(),code=invite();await db.batch([q('INSERT INTO leagues (id,name,owner_id,invite_hash,created_at) VALUES (?,?,?,?,?)',leagueId,string(body.name,'League name',60),actor,await hash(code),stamp),q('INSERT INTO members (league_id,user_id,joined_at) VALUES (?,?,?)',leagueId,actor,stamp),auditStmt('league.created',{leagueId})]);return json({leagueId,code},201);
  }
  if(path[0]==='reviews'&&path[1]&&method==='POST'){
    const r=await first('SELECT r.*,a.day,a.removed_at FROM reviews r JOIN activity a ON a.id=r.event_id WHERE r.id=?',path[1]);if(!r)fail(404,'Review request not found.');await member(r.league_id);
    if(r.user_id===actor)fail(403,'You cannot review your own exception.');if(r.status!=='pending'||r.removed_at)fail(409,'This request has already been resolved or removed.');
    if(!['approved','rejected'].includes(body.status))fail(400,'Choose approve or reject.');
    const row=await first("UPDATE reviews SET status=?,reviewer_id=?,note=?,reviewed_at=? WHERE id=? AND status='pending' RETURNING id",body.status,actor,String(body.note||'').slice(0,500),stamp,r.id);if(!row)fail(409,'Another member has already reviewed this request.');
    await auditStmt('review.'+body.status,{reviewId:r.id,eventId:r.event_id}).run();return json({ok:true});
  }
  if(path[0]==='challenges'&&method==='POST'){
    await member(string(body.leagueId,'League'));if(!['focus','steps','consistent'].includes(body.metric))fail(400,'Choose a valid challenge metric.');
    const duration=number(body.days,'Days',1,30),goal=number(body.target,'Target',1,body.metric==='steps'?1000000:body.metric==='focus'?10000:30);if(!Number.isInteger(duration))fail(400,'Choose a whole number of days.');
    await run('INSERT INTO challenges (id,league_id,creator_id,title,metric,target,start_day,end_day,created_at) VALUES (?,?,?,?,?,?,?,?,?)',id(),body.leagueId,actor,string(body.title,'Challenge name',80),body.metric,goal,today,addDays(today,duration-1),stamp);return json({ok:true},201);
  }
  if(path[0]==='favorites'&&method==='POST'){
    const n=nutrients(body);await run('INSERT INTO favorites (id,user_id,title,nutrition,created_at) VALUES (?,?,?,?,?)',id(),actor,string(body.title,'Meal name'),JSON.stringify(n),stamp);return json({ok:true});
  }
  if(path[0]==='legacy-import'&&method==='POST'){
    if(body.day!==today)fail(400,'Only the current scoring day can be imported into competition.');
    if(!Array.isArray(body.entries)||body.entries.length>100)fail(400,'Import up to 100 current-day activities at a time.');
    const statements=[];
    for(const old of body.entries){
      if(!old||!['focus','workout','cardio','food','distraction'].includes(old.type))fail(400,'The archive contains an unsupported activity.');
      const oldId=string(old.id,'Original activity ID',150),data={id:'legacy_'+await hash(actor+':'+oldId),type:old.type,title:string(old.title,'Activity name'),at:stamp};
      if(['focus','cardio','distraction'].includes(old.type))data.minutes=number(old.minutes,'Minutes',.001,1440);
      if(old.type==='food')Object.assign(data,nutrients(old));
      statements.push(activityStmt(data));
    }
    const steps=number(body.steps??0,'Steps',0,200000);if(!Number.isInteger(steps))fail(400,'Steps must be a whole number.');
    statements.push(q('UPDATE days SET steps=MAX(steps,?) WHERE user_id=? AND day=?',steps,actor,today),auditStmt('legacy.imported',{day:today,entries:body.entries.length}));
    await db.batch(statements);return json({ok:true});
  }
  if(path[0]==='foods'&&method==='GET'){
    if(path[1]==='sources')return json({catalog:catalogSummary()});
    const query=(url.searchParams.get('q')||'').trim().slice(0,100),provider=url.searchParams.get('provider')||(url.searchParams.get('remote')==='1'?'off':'catalog'),collection=url.searchParams.get('collection')||'all',chain=url.searchParams.get('chain')||'';
    if(!['catalog','restaurant-live','off'].includes(provider))fail(400,'Choose a food database.');
    if(!['all','general','indian','restaurant','grocery'].includes(collection))fail(400,'Choose a food collection.');
    let local;
    try{local=await searchCatalog(query,{assets:env.ASSETS,collection,chain,offset:url.searchParams.get('offset'),origin:url.origin});}
    catch(error){if(env.ASSETS)console.warn('Food catalog asset search failed:',error.message);local={foods:catalog.filter(x=>x.name.toLowerCase().includes(query.toLowerCase())),source:'starter',warning:'The full catalog is temporarily unavailable. Reference foods and manual entry are available.'};}
    if(provider==='catalog'||query.length<2)return json(local);
    if(provider==='restaurant-live'){
      if(env.ENABLE_LIVE_RESTAURANTS==='false')fail(503,'Live restaurant search is disabled. Use the menu archive or manual entry.');
      await limit('restaurant-live-global',4);await limit(actor+':restaurant-live',3);
      try{
        const endpoint=new URL('https://www.healthyfastfood.org/api/v1/search');
        for(const [k,v] of Object.entries({q:query,market:'US',limit:'25',offset:String(Math.max(0,Math.min(1000,Number(url.searchParams.get('offset'))||0)))}))endpoint.searchParams.set(k,v);
        const res=await (ctx.fetcher||fetch)(endpoint,{headers:{'User-Agent':'StrideFocusHealth/3.0 (https://github.com/asthanatanuj/stride-focus-health)'},signal:AbortSignal.timeout(12000)});
        if(!res.ok)throw new Error('provider unavailable');
        const payload=await res.json(),foods=(payload.items||[]).map(normalizeRestaurant).filter(Boolean);
        return json({foods,source:'healthyfastfood',nextOffset:payload.offset+payload.item_count<payload.total_matches?payload.offset+payload.item_count:null,
          attribution:'Nutrition data: HealthyFastFood',attributionUrl:'https://healthyfastfood.org',hint:'Live provider lookup · United States · Check item size and location.'});
      }catch{return json({...local,warning:'Live restaurant search is unavailable or rate limited. Showing the local catalog; archive entries show their historical year.'});}
    }
    await limit('food-search-global',8);await limit(actor+':food-search',5);
    try{
      const endpoint=new URL('https://world.openfoodfacts.org/cgi/search.pl');for(const [k,v] of Object.entries({search_terms:query,search_simple:'1',action:'process',json:'1',page_size:'15',fields:'code,product_name,brands,nutriments,quantity,serving_quantity_unit'}))endpoint.searchParams.set(k,v);
      const res=await (ctx.fetcher||fetch)(endpoint,{headers:{'User-Agent':'StrideFocusHealth/2.0 (https://github.com/asthanatanuj/stride-focus-health)'},signal:AbortSignal.timeout(12000)});if(!res.ok)throw new Error('provider unavailable');
      const payload=await res.json(),foods=(payload.products||[]).map(normalizeProduct).filter(Boolean);return json({foods,source:'Open Food Facts',attribution:'Open Food Facts contributors · ODbL',attributionUrl:'https://world.openfoodfacts.org'});
    }catch{return json({...local,warning:'Open Food Facts is temporarily unavailable. Showing the local catalog instead.'});}
  }
  if(path[0]==='integrations'&&path[1]==='hevy'&&method==='DELETE'){
    await db.batch([q("DELETE FROM connections WHERE user_id=? AND provider='hevy'",actor),auditStmt('hevy.disconnected',{})]);return json({ok:true});
  }
  if(path[0]==='integrations'&&path[1]==='hevy'&&method==='POST'){
    await limit(actor+':hevy',6);let connection=await first("SELECT * FROM connections WHERE user_id=? AND provider='hevy'",actor),key;
    if(path[2]==='connect')key=string(body.key,'Hevy API key',300);else{if(!connection)fail(409,'Connect your Hevy account first.');key=await cipher(connection.secret,env.INTEGRATION_ENCRYPTION_KEY,true);}
    let response;try{response=await (ctx.fetcher||fetch)('https://api.hevyapp.com/v1/workouts?page=1&pageSize=10',{headers:{'api-key':key},signal:AbortSignal.timeout(12000)});}catch{fail(502,'Hevy did not respond. Please try again.');}
    if(!response.ok)fail(response.status===401||response.status===403?400:502,'Hevy could not authorize this key or return workouts. Check your API key and try again.');
    const payload=await response.json();
    if(path[2]==='connect'){
      const secret=await cipher(key,env.INTEGRATION_ENCRYPTION_KEY),keyword=String(body.keyword||'').trim().slice(0,80);
      await db.batch([q("INSERT INTO connections (user_id,provider,secret,settings,last_sync) VALUES (?,'hevy',?,?,NULL) ON CONFLICT(user_id,provider) DO UPDATE SET secret=excluded.secret,settings=excluded.settings",actor,secret,JSON.stringify({keyword})),auditStmt('hevy.connected',{})]);return json({ok:true});
    }
    const keyword=parse(connection.settings,{}).keyword||'',plan=(await first('SELECT planned_split FROM days WHERE user_id=? AND day=?',actor,today)).planned_split;
    const matched=(payload.workouts||[]).filter(w=>{const at=Date.parse(w.end_time||w.start_time);return Number.isFinite(at)&&at<=now&&dayKey(new Date(at),user.zone)===today&&String(w.title||'').toLowerCase().includes((keyword||plan).toLowerCase());});
    const before=(await first("SELECT count(*) AS n FROM activity WHERE user_id=? AND day=? AND source='hevy'",actor,today)).n;
    const stmts=matched.map(w=>activityStmt({id:'hevy_'+actor+'_'+w.id,type:'workout',title:String(w.title).slice(0,100),at:new Date(w.end_time||w.start_time).toISOString()},today,'hevy',String(w.id)));
    stmts.push(q("UPDATE connections SET last_sync=? WHERE user_id=? AND provider='hevy'",stamp,actor),auditStmt('hevy.synced',{matched:matched.length}));await db.batch(stmts);
    const after=(await first("SELECT count(*) AS n FROM activity WHERE user_id=? AND day=? AND source='hevy'",actor,today)).n;
    return json({ok:true,imported:after-before,matched:matched.length,message:matched.length?'Matching workouts synced. Duplicate workouts count once.':`No workout matched “${keyword||plan}” in today’s scoring window.`});
  }
  if(path[0]==='export'&&method==='GET'){const s=await loadState(),trail=await all('SELECT action,detail,at FROM audit WHERE user_id=? ORDER BY at DESC LIMIT 5000',actor);return json({...s,audit:trail,exportedAt:stamp});}
  if(path[0]==='bootstrap'||path[0]==='setup'){
    const active=await activeSession();if(active?.status==='running'&&sessionElapsed(active,now)>=active.duration*60000)await finishFocus(active);
    const s=await loadState(),myLeagues=await all('SELECT l.id,l.name,l.owner_id,(SELECT count(*) FROM members mm WHERE mm.league_id=l.id) AS member_count FROM leagues l JOIN members m ON m.league_id=l.id WHERE m.user_id=? ORDER BY l.created_at',actor);
    const selected=myLeagues.find(x=>x.id===url.searchParams.get('league'))||myLeagues[0]||null;
    const period=url.searchParams.get('period')==='today'?'today':'week';let leaders=[],requests=[],challengeRows=[];
    if(selected){
      const people=await all('SELECT u.id,u.name,m.joined_at FROM users u JOIN members m ON m.user_id=u.id WHERE m.league_id=? ORDER BY m.joined_at,u.id',selected.id);
      for(const p of people){const other=p.id===actor?s:await loadState(p.id),key=dayKey(new Date(now),other.profile.zone),sc=scoredRecord(other,key);leaders.push({id:p.id,name:p.name,self:p.id===actor,score:period==='today'?sc.total:weeklyScore(other,key),today:sc.total,streak:sc.streak,pillars:[sc.focus,sc.training,sc.nutrition,sc.movement],joinedAt:p.joined_at,trust:(other.records[key]?.entries||[]).some(e=>e.source==='hevy')?'Synced + self-reported':(other.records[key]?.entries||[]).some(e=>e.reviewStatus==='approved')?'Community reviewed':'Self-reported'});}
      leaders.sort((a,b)=>b.score-a.score||a.joinedAt.localeCompare(b.joinedAt)||a.id.localeCompare(b.id));let lastScore=null,lastRank=0;leaders=leaders.map((p,i)=>{if(p.score!==lastScore)lastRank=i+1;lastScore=p.score;return {...p,rank:lastRank};});
      requests=await all("SELECT r.id,r.event_id,r.user_id,r.reason,r.evidence,r.status,r.note,r.created_at,r.reviewed_at,u.name,a.title,a.minutes,a.day FROM reviews r JOIN users u ON u.id=r.user_id JOIN activity a ON a.id=r.event_id WHERE r.league_id=? ORDER BY r.created_at DESC LIMIT 100",selected.id);
      challengeRows=await all('SELECT * FROM challenges WHERE league_id=? ORDER BY created_at DESC LIMIT 30',selected.id);
      challengeRows=challengeRows.map(c=>{const days=Object.entries(s.records).filter(([k])=>k>=c.start_day&&k<=c.end_day);const progress=days.reduce((sum,[,r])=>sum+(c.metric==='steps'?r.steps:c.metric==='focus'?scoreDay(r,s.profile).focusMinutes:scoreDay(r,s.profile).base>=70?1:0),0);return {...c,progress:round(progress),complete:progress>=c.target};});
    }
    const [favs,connections,timer,trail]=await Promise.all([all('SELECT id,title,nutrition FROM favorites WHERE user_id=? ORDER BY created_at DESC LIMIT 50',actor),all('SELECT provider,settings,last_sync FROM connections WHERE user_id=?',actor),activeSession(),all('SELECT action,detail,at FROM audit WHERE user_id=? ORDER BY at DESC LIMIT 30',actor)]);
    return json({...s,today,serverTime:now,resetAt:nextReset(new Date(now),user.zone),leagues:myLeagues,league:selected,leaders,reviews:requests,challenges:challengeRows,favorites:favs.map(f=>({...f,...parse(f.nutrition,{})})),connections:connections.map(c=>({...c,settings:parse(c.settings,{})})),timer:timer?{id:timer.id,title:timer.title,duration:timer.duration,status:timer.status,elapsedMs:sessionElapsed(timer,now),serverTime:now}:null,audit:trail,capabilities:{hevy:!!env.INTEGRATION_ENCRYPTION_KEY}});
  }
  fail(404,'That action was not found.');
 }catch(error){if(error instanceof ApiError)return json({error:error.message},error.status);console.error('Stride API failure:',error.name);return json({error:'Something went wrong. Your saved activity is safe. Please refresh and try again.'},500);}
}
