// Reference portions for offline logging. Always prefer the package's own label.
export const catalog = [
 ['oats','Rolled oats',389,16.9,66.3,6.9],['rice','Cooked white rice',130,2.7,28.2,.3],
 ['chicken','Cooked chicken breast',165,31,0,3.6],['egg','Whole egg',143,12.6,.7,9.5],
 ['yogurt','Plain nonfat Greek yogurt',59,10.3,3.6,.4],['banana','Banana',89,1.1,22.8,.3],
 ['apple','Apple with skin',52,.3,13.8,.2],['salmon','Cooked Atlantic salmon',206,22.1,0,12.4],
 ['tofu','Firm tofu',144,17.3,2.8,8.7],['lentils','Cooked lentils',116,9,20.1,.4],
 ['potato','Baked potato',93,2.5,21.2,.1],['broccoli','Cooked broccoli',35,2.4,7.2,.4],
 ['avocado','Avocado',160,2,8.5,14.7],['milk','2% milk',50,3.3,4.8,2],
 ['almonds','Almonds',579,21.2,21.6,49.9],['olive-oil','Olive oil',884,0,0,100],
].map(([id,name,calories,protein,carbs,fat])=>({id:'starter:'+id,name,calories,protein,carbs,fat,source:'Starter reference · per 100 g',unit:'g',per:100}));
export function normalizeProduct(p) {
  const n=p.nutriments||{},valid=v=>v!==null&&v!==undefined&&v!==''&&typeof v!=='boolean'?Number(v):NaN,kcal=valid(n['energy-kcal_100g']),values=[Number.isFinite(kcal)?kcal:valid(n['energy-kj_100g']??n.energy_100g)/4.184,valid(n.proteins_100g),valid(n.carbohydrates_100g),valid(n.fat_100g)];
  if(!p.product_name||!values.every(Number.isFinite)||values.some(x=>x<0)||values[0]>1200||values.slice(1).some(x=>x>100))return null;
  const measure=String(p.serving_quantity_unit||p.quantity||'').toLowerCase(),unit=/(?:^|\d|\s)(?:ml|l)\b/.test(measure)?'ml':/(?:^|\d|\s)(?:g|kg)\b/.test(measure)?'g':'label unit';
  return {id:'off:'+p.code,name:p.product_name,brand:p.brands||'',calories:values[0],protein:values[1],carbs:values[2],fat:values[3],source:'Open Food Facts',sourceKey:'off',license:'ODbL',unit,per:100,complete:unit!=='label unit',servings:[],note:'Community product label data. Confirm the package and mass/volume unit.',url:'https://world.openfoodfacts.org/product/'+encodeURIComponent(p.code)};
}

const nutrient = value => value!==null&&value!==undefined&&value!==''&&typeof value!=='boolean'&&Number.isFinite(Number(value))&&Number(value)>=0 ? Number(value) : null;
const https = value => {try{const url=new URL(value);return url.protocol==='https:'?url.href:undefined;}catch{return undefined;}};
export function normalizeRestaurant(item) {
  if(!item?.id||!item.name||item.market&&item.market!=='US')return null;
  const values=Object.fromEntries(['calories','protein','carbs','fat'].map(k=>[k,nutrient(item[k])]));
  if(Object.values(values).every(v=>v===null)||(values.calories||0)>20000||['protein','carbs','fat'].some(k=>(values[k]||0)>2000))return null;
  return {id:'hff:'+item.id,name:item.name,brand:item.restaurant_name||'',chain:item.restaurant_name||'',...values,
    source:'HealthyFastFood · live U.S. menus',sourceKey:'healthyfastfood',collection:'restaurant',country:'US',
    unit:'serving',per:1,servingLabel:'1 listed menu item (check size in name)',servings:[{label:'1 listed menu item',amount:1}],
    complete:Object.values(values).every(v=>v!==null),license:'HealthyFastFood Free Data License',
    sourceUrl:'https://healthyfastfood.org',url:https(item.url)||'https://healthyfastfood.org',
    officialUrl:https(item.verification?.source_url),updated:item.verification?.last_verified_at||null,
    note:(item.status&&item.status!=='active'?'Provider status: '+item.status+'. ':'')+'Confirm the size and location. '+(item.verification?.verified?'Provider reports verification against a restaurant source.':'Provider has not reported verification for this item.')};
}
