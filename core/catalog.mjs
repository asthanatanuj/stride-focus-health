import manifest from './catalog-manifest.json' with {type:'json'};
export {manifest};

// Parsed static shards are cached with a small, bounded LRU. The large catalog
// never enters the Worker bundle, the user's initial download, or the D1 quota.
const caches = new WeakMap();
const normalize = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export {normalize as normalizeFoodQuery};
async function shardKey(token) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token.slice(0,2))));
  return Array.from(digest).map(n=>n.toString(16).padStart(2,'0')).join('').slice(0,3);
}
async function readAsset(assets, path, origin) {
  if (!assets?.fetch) throw new Error('Catalog assets unavailable');
  let cache = caches.get(assets);
  if (!cache) { cache = new Map(); caches.set(assets, cache); }
  if (cache.has(path)) { const entry=cache.get(path);cache.delete(path);cache.set(path,entry);return entry.value; }
  const response = await assets.fetch(new Request(new URL(`/food-catalog/${manifest.version}/${path}.json`,origin)));
  if (response.status === 404 && path.startsWith('index/')) return {};
  if (!response.ok) throw new Error('Catalog shard returned '+response.status);
  const raw = await response.text(), value=JSON.parse(raw);
  // Conservative estimate of parsed-object overhead, limited to ~24 MB.
  if (raw.length < 2_000_000) {
    cache.set(path,{value,bytes:raw.length});
    let size = [...cache.values()].reduce((n,e)=>n+e.bytes,0);
    while(size>6_000_000 && cache.size>1){const first=cache.keys().next().value;size-=cache.get(first).bytes;cache.delete(first);}
  }
  return value;
}
function contains(list, value) {
  let lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid]<value)lo=mid+1;else hi=mid;}
  return list[lo]===value;
}
// K-way merge produces just the requested page, even for common prefixes with
// hundreds of thousands of matches. No giant union array is allocated.
function* merged(lists) {
  const heap=[];
  const push=e=>{let i=heap.length;heap.push(e);while(i){const p=(i-1)>>>1;if(heap[p].value<=e.value)break;heap[i]=heap[p];i=p;}heap[i]=e;};
  const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1].value<heap[j].value)j++;if(heap[j].value>=last.value)break;heap[i]=heap[j];i=j;}heap[i]=last;}return first;};
  lists.forEach((list,i)=>{if(list.length)push({value:list[0],list:i,index:0});});
  let previous=-1;
  while(heap.length){const e=pop();if(e.value!==previous){previous=e.value;yield e.value;}const next=e.index+1;if(next<lists[e.list].length)push({value:lists[e.list][next],list:e.list,index:next});}
}
export function decorateFood(food) {
  const source=manifest.sources[food.sourceKey];
  return {...food,source:source?.name || food.source,license:source?.license,
    sourceUrl:source?.url,
    url:food.url || (food.id.startsWith('usda:') ? `https://fdc.nal.usda.gov/food-details/${food.id.slice(5)}/nutrients` : source?.url)};
}
export function catalogSummary() {
  return {version:manifest.version,total:manifest.total,complete:manifest.complete,collections:manifest.collections,
    sources:manifest.sources,chains:manifest.chains,notes:manifest.notes};
}
export async function searchCatalog(query,{assets,collection='all',chain='',offset=0,limit=25,origin='https://stride-assets.invalid'}={}) {
  const words=[...new Set(normalize(query).split(' ').filter(x=>x.length>=2))].slice(0,6);
  const filters=normalize(chain).split(' ').filter(x=>x.length>=2);
  if(!words.length) return {foods:[],source:'catalog',catalog:catalogSummary(),hint:'Search at least two letters, a brand, a chain or a barcode.'};
  if(collection!=='all'&&!manifest.ranges[collection]) throw new Error('Unknown food collection');
  if(chain&&!Object.hasOwn(manifest.chains,chain)) throw new Error('Unknown restaurant chain');
  const terms=[...words.map((word,i)=>({word,prefix:i===words.length-1})),...filters.map(word=>({word,prefix:false}))];
  const indexes = await Promise.all(terms.map(async({word})=>readAsset(assets,'index/'+await shardKey(word),origin)));
  const groups=[];
  for(let i=0;i<terms.length;i++) {
    const {word,prefix}=terms[i],index=indexes[i];
    const variants=prefix ? Object.keys(index).filter(t=>t.startsWith(word)) : (index[word] ? [word] : []);
    if(variants.length>128)return {foods:[],source:'catalog',refine:true,hint:'Try a longer word or add another food name.'};
    const lists=variants.map(t=>index[t]);
    if(!lists.length)return {foods:[],source:'catalog'};
    groups.push({lists,size:lists.reduce((n,a)=>n+a.length,0)});
  }
  groups.sort((a,b)=>a.size-b.size);
  const [first,...rest]=groups,range=manifest.ranges[chain?'restaurant':collection],ids=[];
  let matched=0,scanned=0,refine=false;
  const pageSize=Math.max(1,Math.min(30,Number(limit)||25)),skip=Math.max(0,Math.min(1000,Math.trunc(Number(offset)||0)));
  for(const doc of merged(first.lists)) {
    if(++scanned>100_000){refine=true;break;}
    if(range&&(doc<range[0]||doc>=range[1]))continue;
    if(!rest.every(g=>g.lists.some(list=>contains(list,doc))))continue;
    if(matched++<skip)continue;
    ids.push(doc);
    if(ids.length>pageSize)break;
  }
  const hasMore=ids.length>pageSize;ids.length=Math.min(ids.length,pageSize);
  const blockIds=[...new Set(ids.map(id=>Math.floor(id/manifest.blockSize)))];
  const blocks=await Promise.all(blockIds.map(id=>readAsset(assets,'docs/'+id,origin)));
  const phrase=normalize(query),rank=f=>{const name=normalize(f.name);return (name===phrase?100:name.startsWith(phrase+' ')?40:name.includes(phrase)?20:0)+(f.complete?5:0)+(f.year||0)/10000;};
  const foods=ids.map(id=>blocks[blockIds.indexOf(Math.floor(id/manifest.blockSize))][id%manifest.blockSize]).filter(f=>!chain||f.chain===chain).map(decorateFood).sort((a,b)=>rank(b)-rank(a));
  return {foods,source:'catalog',version:manifest.version,nextOffset:hasMore?skip+pageSize:null,refine,
    ...(refine?{hint:'Narrow the search to see more matches.'}:{})};
}
