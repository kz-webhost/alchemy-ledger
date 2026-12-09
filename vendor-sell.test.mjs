import assert from 'node:assert/strict';
import { vendorSellPrice, vendorSellText, compareItems } from './economics.mjs';
const items = [
 {id:1,name:'A',vendorSellPrice:0},
 {id:2,name:'B',vendorPrice:999999},
 {id:3,name:'C',vendorSellPrice:123456},
 {id:4,name:'D',vendorSellPrice:1000},
];
assert.equal(vendorSellText(items[0]),'판매 불가');
assert.equal(vendorSellText(items[1]),'미확인');
assert.equal(vendorSellText(items[2]),'12.35금');
for(const invalid of [-1,NaN,Infinity,true,'100',null,1.5]) {
 assert.equal(vendorSellPrice({vendorSellPrice:invalid}),null);
}
assert.deepEqual([...items].sort((a,b)=>compareItems(a,b,'vendor-sell',new Map())).map(i=>i.id),[3,4,1,2]);
assert.ok(compareItems(items[0],{...items[0],name:'Z'},'vendor-sell',new Map())<0);
