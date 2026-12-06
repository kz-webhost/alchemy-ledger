import assert from 'node:assert/strict';
import { outlierCap } from './chart-scale.mjs';

assert.equal(outlierCap([[10, 11, 10, 12, 10, 200]]), 12);
assert.equal(outlierCap([[10, 11, 12, 13, 14]]), null); // 고르게 오르면 자르지 않음
assert.equal(outlierCap([[100, 100, 100, 100, 170]]), null); // 일정한 값의 1.75배 이하는 그대로
assert.equal(outlierCap([[100, 100, 100, 100, 400]]), 100);
assert.equal(outlierCap([[10, 500]]), null); // 값이 너무 적은 선은 자르지 않음
const cheap = Array(200).fill(1);
assert.equal(outlierCap([[50, 52, 55, 51], cheap, cheap]), null); // 값싼 재료 선이 많아도 결과물은 그대로
assert.equal(outlierCap([[1, 1.1, 1, 1.2, 1, 30], [50, 52, 55, 51]]), null); // 다른 선보다 낮은 튐은 그대로
assert.equal(outlierCap([[], []]), null);
assert.equal(outlierCap([[10, 11, 10, 12, 10, 200, NaN]]), 12);
