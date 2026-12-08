// Shared by the browser and tests. Every food carries its own nutrient basis.
export const nutrientKeys = ['calories', 'protein', 'carbs', 'fat'];
export function scaleFood(food, amount) {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(food.per) || food.per <= 0 || !['g','ml','serving'].includes(food.unit)) {
    throw new Error('Choose a positive portion with a confirmed unit.');
  }
  if (!nutrientKeys.every(key => typeof food[key] === 'number' && Number.isFinite(food[key]) && food[key] >= 0)) {
    throw new Error('Confirm all four nutrients before logging this food.');
  }
  const result = Object.fromEntries(nutrientKeys.map(key => [key, Math.round(food[key] * amount / food.per * 10) / 10]));
  if (result.calories > 20000 || nutrientKeys.slice(1).some(key => result[key] > 2000)) throw new Error('That portion is too large.');
  return result;
}
export const basisLabel = food => food.unit === 'serving' ? 'listed serving' : `${food.per} ${food.unit}`;
export const defaultPortion = food => food.servings?.find(s => Number.isFinite(s.amount) && s.amount > 0)?.amount || food.per;
export function nutritionReference(food, amount) {
  return {foodId: food.id, provider: food.sourceKey || food.source, unit: food.unit, amount, basis: food.per,
    ...(food.year ? {year: food.year} : {}), ...(food.url ? {url: food.url} : {})};
}
