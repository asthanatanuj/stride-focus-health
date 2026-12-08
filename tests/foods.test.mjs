import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {manifest,searchCatalog,normalizeFoodQuery} from '../core/catalog.mjs';
import {scaleFood,defaultPortion} from '../core/food-portions.mjs';
import {normalizeProduct,normalizeRestaurant} from '../core/foods.mjs';

function fixture(){let requests=0;return {get requests(){return requests;},async fetch(request){requests++;const path=new URL(request.url).pathname;assert.match(path,/^\/food-catalog\/\d{4}-\d{2}-\d{2}\/(docs|index)\/[a-z\d]+\.json$/);try{return new Response(await readFile(new URL('../public'+path,import.meta.url)));}catch(e){if(e.code==='ENOENT')return new Response('',{status:404});throw e;}}};}

test('downloaded catalog has substantial U.S., Indian and chain coverage with source licenses',()=>{
 assert.ok(manifest.total>500000);assert.equal(Object.values(manifest.collections).reduce((a,b)=>a+b,0),manifest.total);
 assert.ok(manifest.collections.indian>=1500);assert.ok(manifest.collections.restaurant>=60000);assert.ok(Object.keys(manifest.chains).length>=90);
 assert.ok(manifest.complete<manifest.total);assert.ok(manifest.sources.indian.license==='CC BY 4.0');assert.equal(manifest.sources.menustat.license,'CC0 1.0');
 for(const name of ["McDonald's",'Chipotle',"Wendy's",'Starbucks','Subway','Taco Bell','Burger King','Panera Bread'])assert.ok(manifest.chains[name]>0,name);
 assert.ok(!manifest.sources.healthyfastfood);assert.ok(!manifest.sources.off);
});

test('real restaurant search finds Big Mac with historical year and per-serving values',async()=>{
 const assets=fixture();const r=await searchCatalog('Big Mac',{assets,collection:'restaurant',chain:"McDonald's"});
 assert.ok(r.foods.length);const food=r.foods.find(f=>/big mac/i.test(f.name));assert.ok(food);assert.equal(food.country,'US');assert.equal(food.unit,'serving');assert.equal(food.per,1);assert.ok(food.year<=2018);assert.match(food.note,/Historical/);
 assert.equal(r.foods[0].name,'Big Mac');
 assert.ok(assets.requests<=35);assert.equal(scaleFood(food,.5).calories,Math.round(food.calories*5)/10);
});

test('real Indian foods support multiple words, aliases, presets and recipe provenance',async()=>{
 const assets=fixture();for(const q of ['chicken biryani','masala dosa','rajma','paneer','idli']){
  const r=await searchCatalog(q,{assets,collection:'indian'});assert.ok(r.foods.length,q);assert.ok(r.foods.every(f=>f.country==='IN'&&f.collection==='indian'));assert.match(r.foods[0].license,/CC BY/);assert.ok(r.foods[0].servings.length);
 }
 const r=await searchCatalog('roti',{assets,collection:'indian'});assert.ok(r.foods.some(f=>/roti|chapati/i.test(f.name)));
 assert.equal(normalizeFoodQuery('McDonald’s Café'),'mcdonalds cafe');
});

test('indexed pagination is stable and reads a small part of the catalog',async()=>{
 const assets=fixture();const a=await searchCatalog('chicken',{assets,collection:'grocery',limit:7});
 assert.equal(a.foods.length,7);assert.equal(a.nextOffset,7);assert.ok(assets.requests<=10);
 const b=await searchCatalog('chicken',{assets,collection:'grocery',limit:7,offset:a.nextOffset});
 assert.equal(b.foods.length,7);assert.equal(new Set([...a.foods,...b.foods].map(f=>f.id)).size,14);
 const f=a.foods.find(f=>f.barcode);assert.ok(f);
 const barcode=await searchCatalog(f.barcode,{assets,collection:'grocery'});assert.ok(barcode.foods.some(x=>x.id===f.id));
 const missing=await searchCatalog('absolutelynonexistentfood8675309',{assets});assert.equal(missing.foods.length,0);
});

test('mass, volume, label and restaurant portions cannot silently share a 100g basis',()=>{
 const food={calories:130,protein:2.7,carbs:28.2,fat:.3,unit:'g',per:100};assert.deepEqual(scaleFood(food,200),{calories:260,protein:5.4,carbs:56.4,fat:.6});
 assert.equal(scaleFood({...food,unit:'serving',per:1},.5).calories,65);
 assert.equal(scaleFood({...food,unit:'ml',per:150},300).calories,260);
 assert.throws(()=>scaleFood({...food,protein:null},100),/four nutrients/);
 assert.throws(()=>scaleFood({...food,unit:'label unit'},100),/confirmed unit/);
 assert.throws(()=>scaleFood(food,0));assert.throws(()=>scaleFood(food,Infinity));
 assert.equal(defaultPortion({...food,servings:[{amount:150}]}),150);
});

test('live-provider missing nutrients stay unknown and unsafe URLs never become links',()=>{
 const f=normalizeRestaurant({id:'one',name:'Food',calories:100,protein:null,carbs:10,fat:0,market:'US',url:'javascript:alert(1)'});
 assert.equal(f.protein,null);assert.equal(f.complete,false);assert.equal(f.unit,'serving');assert.match(f.url,/^https:/);assert.throws(()=>scaleFood(f,1));
 assert.equal(normalizeRestaurant({id:'two',name:'Food',calories:100,market:'GB'}),null);
 assert.equal(normalizeProduct({product_name:'Incomplete',nutriments:{'energy-kcal_100g':100,proteins_100g:null,carbohydrates_100g:10,fat_100g:0}}),null);
 const zero=normalizeProduct({code:'zero',product_name:'Water',quantity:'500 ml',nutriments:{'energy-kcal_100g':0,proteins_100g:0,carbohydrates_100g:0,fat_100g:0}});assert.equal(zero.calories,0);assert.equal(zero.unit,'ml');
});
