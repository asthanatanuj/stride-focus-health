import {basisLabel,defaultPortion} from '/food-portions.mjs';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:1});
const href=value=>{try{const u=new URL(value);return u.protocol==='https:'?esc(u.href):'#';}catch{return '#';}};
const link=(url,label)=>`<a href="${href(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;

export function catalogIntro(info) {
  return info ? `<strong>${fmt(info.total)} foods, including Indian dishes and U.S. menus.</strong>` : '<strong>Loading the food catalog…</strong>';
}
export function catalogCredits(info) {
  if(!info)return '';
  return `<details class="catalog-credits"><summary>Coverage, sources & credits</summary><p>Snapshot ${esc(info.version)}. A broad catalog, with gaps. The menu archive covers 2008–2018; it does not confirm an item is still sold. Indian recipes and household measures are estimates.</p>${Object.values(info.sources).map(s=>`<div>${link(s.url,s.name)}<span>${fmt(s.count)} entries · ${esc(s.release)} · ${esc(s.license)}</span>${s.attribution?`<small>${esc(s.attribution)}</small>`:''}</div>`).join('')}<p>Stride normalized units, removed duplicates and excluded implausible values. Missing nutrients stay unknown. Live providers are searched separately.</p><p>${link('https://healthyfastfood.org','Nutrition data: HealthyFastFood')} · Live display for personal / noncommercial / eligible beta use. ${link('https://healthyfastfood.org/data-license','Data license')}</p><p>${link('https://world.openfoodfacts.org','Open Food Facts contributors')} · ODbL · Live product search.</p></details>`;
}
export function foodSearchView(info) {
  return `<div class="catalog-intro" id="catalog-intro">${catalogIntro(info)}</div>
    <form id="food-search-form"><label><span class="sr-only">Food, brand, chain or barcode</span><div class="food-search-row"><input name="query" aria-label="Search foods" placeholder="Food, brand or barcode" required minlength="2" maxlength="100" autocomplete="off"><button class="button primary" type="submit">Search</button></div></label>
    <div class="catalog-filter-row"><label id="food-collection-wrap"><span class="sr-only">Collection</span><select name="collection" id="food-collection" aria-label="Food collection"><option value="all">All foods</option><option value="indian">Indian dishes & staples</option><option value="restaurant">U.S. restaurant archive</option><option value="general">USDA everyday foods</option><option value="grocery">Packaged groceries</option></select></label><details class="food-source-options"><summary>Sources</summary><div><label>Search source<select name="provider" id="food-provider"><option value="catalog">Stride catalog</option><option value="restaurant-live">Live U.S. restaurant menus</option><option value="off">Open Food Facts (live)</option></select></label><p class="form-help" id="food-provider-help">Everyday foods and labels. Restaurant records show their archive year.</p></div></details></div>
    <label id="food-chain-wrap" hidden>Restaurant chain<select name="chain" id="food-chain"><option value="">All chains</option>${chainOptions(info)}</select></label>
    </form>
    <div class="food-suggestions">${['Paneer','Biryani','Oats'].map(q=>`<button type="button" data-food-query="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div id="food-results" aria-live="polite"></div><div id="catalog-credits">${catalogCredits(info)}</div>`;
}
export function chainOptions(info) {
  return info?Object.entries(info.chains).map(([name,count])=>`<option value="${esc(name)}">${esc(name)} (${fmt(count)})</option>`).join(''):'';
}
export function foodResultView(foods,result) {
  return `${result.warning?`<div class="notice">${esc(result.warning)}</div>`:''}${result.hint?`<p class="form-help">${esc(result.hint)}</p>`:''}
    <div class="food-results catalog-results">${foods.length?foods.map((food,i)=>`<button type="button" data-food="${i}"><div><strong>${esc(food.name)}</strong><span>${food.brand?esc(food.brand)+' · ':''}${food.calories===null?'Calories unknown':fmt(food.calories)+' kcal'} / ${esc(basisLabel(food))}</span><small>${esc(food.source)}${food.year?' · '+food.year+' archive':''}${food.country?' · '+esc(food.country):''}</small>${food.complete===false?'<em>Confirm missing values</em>':''}</div><span class="food-result-arrow" aria-hidden="true">+</span></button>`).join(''):'<div class="food-empty"><strong>No matching foods yet.</strong><span>Try a shorter name, another collection or live menus. You can also enter the label manually.</span></div>'}</div>
    ${result.nextOffset!==null&&result.nextOffset!==undefined?'<button type="button" class="button secondary food-more" data-food-more>Show more matches</button>':''}
    ${result.attribution?`<p class="form-help">${link(result.attributionUrl,result.attribution)}</p>`:''}`;
}
export function foodSourceView(food) {
  return `<div class="food-source-tags"><span>${esc(food.source)}</span>${food.year?`<span>${food.year} archive</span>`:''}${food.country?`<span>${esc(food.country)}</span>`:''}</div>${food.brand?`<p class="food-brand">${esc(food.brand)}</p>`:''}
    ${food.note?`<p class="form-help food-source-note">${esc(food.note)}</p>`:''}
    <details class="food-source-details"><summary>Source details</summary>${food.description?`<p class="food-description">${esc(food.description.slice(0,650))}${food.description.length>650?'…':''}</p>`:''}<div class="food-source-links">${food.url?link(food.url,'Source record'):''}${food.officialUrl?link(food.officialUrl,'Restaurant nutrition'):''}${food.license?`<span>${esc(food.license)}</span>`:''}</div></details>
    ${food.sourceKey==='healthyfastfood'?`<p class="form-help">${link('https://healthyfastfood.org','Nutrition data: HealthyFastFood')}${food.updated?' · Provider checked '+esc(food.updated.slice(0,10)):''}</p>`:''}`;
}
export function portionFields(food,index) {
  const amount=defaultPortion(food),serving=food.unit==='serving';
  const presets=[...(food.servings||[]),{label:serving?'Half a listed serving':`${food.per} ${food.unit} (nutrition basis)`,amount:serving?.5:food.per},...(serving?[{label:'2 listed servings',amount:2}]:[])];
  return `<form id="portion-form" data-food="${index}">${presets.length?`<label>Portion preset<select id="food-serving">${presets.map(s=>`<option value="${s.amount}" ${s.amount===amount?'selected':''}>${esc(s.label)}</option>`).join('')}<option value="custom">Custom amount</option></select></label>`:''}
    <label>${serving?'Number of listed servings':`Amount (${esc(food.unit)})`}<input type="number" name="amount" value="${amount}" min="0.01" max="${serving?100:10000}" step="0.01" required></label>
    <div class="portion-nutrients" id="portion-nutrients" aria-live="polite"></div>
    <p class="form-help">Nutrition is based on ${esc(basisLabel(food))}. ${serving?'A listed menu serving can be a full meal, drink or add-on. Check the item description and size.':'Household measures are approximate. Weigh the food for a closer estimate.'}</p>
    <label class="check-label"><input type="checkbox" name="favorite"> Save this portion as a meal</label>
    <div class="modal-actions"><button type="button" class="button secondary" data-action="food">Back to search</button><button type="submit" class="button primary">Log portion</button></div></form>`;
}
