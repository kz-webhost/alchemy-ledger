import assert from 'node:assert/strict';
import { professionLabel, materialProfessions, matchesProfession } from './professions.mjs';
import { matchesRecipeFilters, normalizePreferences, defaultFilters } from './recipe-filters.mjs';
import { learningRequirements, craftingToolsNote } from './learning.mjs';
import { buildProductUses } from './recipe-links.mjs';

const recipe = (prof, parts, requirements = {}) => ({ prof, outQty: 1, parts, requirements });
const herb = { id: 1, name: '약초' };
const bar = { id: 2, name: '금괴', recipe: recipe('alchemy', [{ id: 1, qty: 1 }], { skill: 225 }) };
const powder = { id: 3, name: '화약', recipe: recipe('engineering', [{ id: 5, qty: 1 }]) };
const bomb = { id: 4, name: '폭탄', recipe: recipe('engineering', [{ id: 2, qty: 1 }, { id: 3, qty: 2 }]) };
const stone = { id: 5, name: '암석' };
const items = [herb, bar, powder, bomb, stone, { id: 6, name: '무관' }];
const used = materialProfessions(items);
const shown = (prof, only) => items.filter(i => matchesProfession(i, prof, used, only)).map(i => i.id).join();
const A = 'alchemy', E = 'engineering';
assert.equal(shown([], false), '1,2,3,4,5,6');
assert.equal(shown([E], true), '2');
assert.equal(shown([A], true), '3,4');
assert.equal(shown([E], false), '1,2');
assert.equal(shown([A], false), '2,3,4,5');
assert.equal(shown([A, E], false), '');
assert.equal(shown([A, E], true), '');

// Alchemy skill must neither hide nor judge engineering recipes.
const low = { ...defaultFilters(), skill: 100, includeUnknown: false };
assert.equal(matchesRecipeFilters(bar, low, {}), false);
assert.equal(matchesRecipeFilters(bomb, low, {}), true);
assert.equal(matchesRecipeFilters(bomb, { ...low, level: 10 }, {}), false);

// Filters saved before this option existed keep working; bad values fall back to all.
const hidden = filters => normalizePreferences({ filters }).filters.hiddenProfessions.join();
assert.equal(hidden({ skill: 150 }), '');
assert.equal(normalizePreferences({ filters: { skill: 150 } }).filters.skill, 150);
assert.equal(hidden({ hiddenProfessions: [E, 'toString', null] }), E);
assert.equal(hidden({ hiddenProfessions: [A, E] }), 'alchemy,engineering');
assert.equal(hidden({ hiddenProfessions: 'engineering' }), '');
// The earlier dropdown saved the one profession to show.
assert.equal(hidden({ profession: E }), A);
assert.equal(hidden({ profession: 'all' }), '');
assert.equal(hidden({ profession: 'toString' }), '');
assert.notEqual(defaultFilters().hiddenProfessions, defaultFilters().hiddenProfessions);

assert.equal(learningRequirements(bar.recipe).skill, '연금술 숙련 225');
assert.equal(learningRequirements(bomb.recipe).skill, '기계공학 숙련 미확인');
assert.equal(professionLabel({ prof: 'toString' }), '전문기술');
assert.equal(professionLabel(undefined), '전문기술');
assert.equal(craftingToolsNote(bar.recipe), '');
assert.ok(craftingToolsNote(bomb.recipe));

// The catalog and the recipe describe the same use; list it once, as engineering.
const uses = buildProductUses(items, { items: { 2: { crafts: [
  { recipeID: 9, name: '폭탄', prof: '기계공학', out: 4, qty: 1, role: 'material' }] } } });
assert.equal(uses.get(2).length, 1);
assert.equal(uses.get(2)[0].prof, '기계공학');
assert.equal(uses.get(3)[0].prof, '기계공학');
