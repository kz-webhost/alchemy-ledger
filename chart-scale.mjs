// 튀는 값 자르기 (애드온 Graph.lua 의 G.OutlierCap 과 같은 규칙)
// 선(묶음)마다 사분위 범위로 '대부분의 값'의 상한을 구해 그 아래 값 중 가장 큰 값을 남기고,
// 모든 선 중 가장 큰 남은 값을 세로축 위쪽 끝으로 쓴다. 선마다 따로 보므로 값싼 재료 선이 많아도
// 비싼 결과물 선 전체를 튀는 값으로 보지 않는다.
const OUTLIER_IQR = 3;           // Q3 + 3×(Q3−Q1) 을 넘으면 튀는 값
const OUTLIER_MIN_SPREAD = 0.25; // 가격이 거의 일정해도 Q3의 25%만큼은 퍼짐으로 봄 (Q3의 1.75배 이하는 안 자름)
const OUTLIER_MIN_N = 4;         // 값이 이보다 적은 선은 자르지 않음

function quantile(sorted, q) {
 const pos = (sorted.length - 1) * q, i = Math.floor(pos);
 const a = sorted[i], b = sorted[Math.min(sorted.length - 1, i + 1)];
 return a + (b - a) * (pos - i);
}

// groups: [[값, ...], ...] → 세로축 위쪽 끝으로 쓸 값 (잘라야 할 값이 없으면 null)
export function outlierCap(groups) {
 let top = 0, max = 0;
 for (const vals of groups) {
  const s = vals.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) continue;
  let keep = s.at(-1);
  if (s.length >= OUTLIER_MIN_N) {
   const q1 = quantile(s, .25), q3 = quantile(s, .75);
   const cap = q3 + OUTLIER_IQR * Math.max(q3 - q1, q3 * OUTLIER_MIN_SPREAD);
   keep = s.filter(v => v <= cap).at(-1);
  }
  top = Math.max(top, keep);
  max = Math.max(max, s.at(-1));
 }
 return top > 0 && max > top ? top : null;
}
