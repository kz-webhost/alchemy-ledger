import { professionLabel } from './professions.mjs?v=professions-2';
// Learning requirements belong to the recipe, separate from potion use levels.
export function learningRequirements(recipe) {
  const req = recipe?.requirements || {};
  const prof = professionLabel(recipe);
  const skill = req.skill ? `${prof} 숙련 ${req.skill}` : `${prof} 숙련 미확인`;
  const level = req.characterLevel > 0 && req.levelBasis !== 'profession-rank' ? `${req.levelBasis === 'quest' ? '학습 퀘스트' : '제조법 학습'}: 캐릭터 ${req.characterLevel}레벨 이상`
    : req.recipeLevel > 0 ? `제조법 아이템: 캐릭터 ${req.recipeLevel}레벨 이상` : '';
  const note = req.sourceType === 'unconfirmed' ? '포에버 학습 조건을 확인하지 못했습니다. 숙련 색상 변화 수치로 요구 숙련도를 추정하지 않았어요.'
    : '';
  const quest = req.questLevel && req.levelBasis !== 'quest'
    ? `퀘스트로 직접 획득 시: 캐릭터 ${req.questLevel}레벨 이상 · 선행 조건 별도${req.binding === 'tradable' ? '. 거래 가능한 제조법은 경매장 등에서도 구할 수 있어요.' : ''}` : '';
  const reputation = req.reputation ? `학습 평판: ${req.reputation}` : '';
  const use = recipe?.useLevel ? `완성품 사용: 캐릭터 ${recipe.useLevel}레벨 이상` : '';
  const routes = {'recipe-item':'제조법 아이템',trainer:'교관',profession:`${prof} 습득`,quest:'퀘스트','special-trainer':'특수 교관',unconfirmed:'미확인'};
  const route = req.sourceType ? `학습 경로: ${routes[req.sourceType] || '미확인'}` : '';
  const binding = req.binding ? (req.binding === 'pickup' ? '제조법 획득 시 귀속' : '제조법 거래 가능') : '';
  const acquisition = [route,req.acquisition,binding].filter(Boolean).join(' · ');
  return { skill, level, note, quest, reputation, use, acquisition };
}

// Who sells the recipe item: exported only for the auction house's faction (both-faction vendors included).
export function recipeVendors(recipe, money) {
  const req = recipe?.requirements || {};
  const lines = (req.vendors || []).map(v => {
    const where = [v.zone || '위치 미확인', v.coords].filter(Boolean).join(' ');
    const cost = v.favor ? `상인의 호의 ${v.favor}개` : v.price != null ? money(v.price) : v.cost || '가격 미확인';
    return `${v.name} (${[where, v.place, cost, v.stock ? `한정 ${v.stock}개` : ''].filter(Boolean).join(' · ')})`;
  });
  if (!lines.length && req.vendorsOtherFaction) lines.push('상대 진영 상인만 판매');
  return lines;
}

// The engineering source lists stations only, so no listed tool does not mean none is needed.
export function craftingToolsNote(recipe) {
  return recipe?.prof === 'engineering' ? '작업대 외에 필요한 도구는 확인되지 않았습니다.' : '';
}

export function craftingRequirements(recipe) {
  return (recipe?.craftingRequirements || []).map(req => {
    const label = req.kind === 'tool' ? '필요 도구' : req.kind === 'area' ? '필요 장소' : '필요 시설';
    return `${label}: ${req.name}`;
  }).join(' · ');
}
