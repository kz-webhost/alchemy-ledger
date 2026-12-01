// Keys come from data.json; a missing or unknown key is never assumed to be alchemy.
export const PROFESSIONS = { alchemy: '연금술', engineering: '기계공학' };

export function professionLabel(recipe) {
  return Object.hasOwn(PROFESSIONS, recipe?.prof ?? '') ? PROFESSIONS[recipe.prof] : '전문기술';
}

// Which professions' public recipes use each item as a material.
export function materialProfessions(items) {
  const used = new Map();
  for (const { recipe } of items) {
    for (const part of recipe?.parts || []) {
      if (!used.has(part.id)) used.set(part.id, new Set());
      used.get(part.id).add(recipe.prof);
    }
  }
  return used;
}

// "Products only" keeps that profession's products. Otherwise its materials match too,
// including a product of another profession (a gold bar is an engineering material).
export function matchesProfession(item, profession, materials, productsOnly) {
  if (profession === 'all' || item.recipe?.prof === profession) return true;
  return !productsOnly && Boolean(materials.get(item.id)?.has(profession));
}
