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
  const n=p.nutriments||{},values=[n['energy-kcal_100g']??(Number(n.energy_100g)/4.184),n.proteins_100g,n.carbohydrates_100g,n.fat_100g].map(Number);
  if(!p.product_name||!values.every(Number.isFinite)||values.some(x=>x<0)||values[0]>1200||values.slice(1).some(x=>x>100))return null;
  return {id:'off:'+p.code,name:p.product_name,brand:p.brands||'',calories:values[0],protein:values[1],carbs:values[2],fat:values[3],source:'Open Food Facts · per 100 g/ml',unit:'g/ml',per:100,url:'https://world.openfoodfacts.org/product/'+encodeURIComponent(p.code)};
}
