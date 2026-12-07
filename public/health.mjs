import {dayKey} from './scoring.mjs';
export function createStepCollector({today,zone,now=Date.now()}) {
  const groups=new Map();
  function add(source,start,end,value) {
    const a=Date.parse(start),z=Date.parse(end),n=Number(value);
    if(!Number.isFinite(a)||!Number.isFinite(z)||!Number.isFinite(n)||n<0||n>200000||z<a||z>now)return;
    if(dayKey(new Date(a),zone)!==today||dayKey(new Date(Math.max(a,z-1)),zone)!==today)return;
    const name=source||'Unknown source';if(!groups.has(name))groups.set(name,{samples:new Map(),duplicates:0});
    const group=groups.get(name),key=a+':'+z+':'+n;if(group.samples.has(key)){group.duplicates++;return;}group.samples.set(key,{start:a,end:z,value:n});
  }
  function xml(chunk){for(const match of chunk.matchAll(/<Record\b[^>]*>/g)){if(!/type="HKQuantityTypeIdentifierStepCount"/.test(match[0]))continue;const a=Object.fromEntries([...match[0].matchAll(/([A-Za-z]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));add(a.sourceName,a.startDate,a.endDate,a.value);}}
  function finish(){return [...groups.entries()].map(([name,g])=>{let end=-Infinity,steps=0,skipped=0;for(const x of [...g.samples.values()].sort((a,b)=>a.start-b.start||b.end-a.end)){if(x.start<end){skipped++;continue;}steps+=x.value;end=x.end;}return {name,steps:Math.round(steps),skipped,duplicates:g.duplicates};}).filter(x=>x.steps<=200000);}
  return {add,xml,finish};
}
function parseCsv(text,collector){
  const line=s=>[...s.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>(m[1]??m[2]??'').replaceAll('""','"').trim()),rows=text.trim().split(/\r?\n/),headers=line(rows.shift()||'').map(x=>x.toLowerCase().replace(/^\uFEFF/,''));
  if(!['startdate','enddate','value'].every(x=>headers.includes(x)))throw new Error('CSV needs startDate, endDate, value, and optionally sourceName columns.');
  for(const row of rows){const v=line(row),r=Object.fromEntries(headers.map((h,i)=>[h,v[i]]));collector.add(r.sourcename,r.startdate,r.enddate,r.value);}
}
export function parseHealthText(text,format,options){const c=createStepCollector(options);if(format==='xml')c.xml(text);else parseCsv(text,c);return c.finish();}
export async function parseHealthFile(file,options){
  const c=createStepCollector(options);
  if(!file.name.toLowerCase().endsWith('.xml')){if(file.size>20*1024*1024)throw new Error('Choose a CSV smaller than 20 MB.');parseCsv(await file.text(),c);return c.finish();}
  // Streaming keeps a large Health export out of memory. No XML entity expansion or remote resources.
  const reader=file.stream().getReader(),decoder=new TextDecoder();let pending='';
  try{while(true){const {value,done}=await reader.read();pending+=decoder.decode(value||new Uint8Array(),{stream:!done});const cut=pending.lastIndexOf('>');if(cut>=0){c.xml(pending.slice(0,cut+1));pending=pending.slice(cut+1);}if(pending.length>1024*1024)throw new Error('The XML contains an unsupported oversized record.');if(done)break;}}finally{reader.releaseLock();}
  return c.finish();
}
