import { professionLabel, materialProfessions, matchesProfession } from './professions.mjs?v=professions-2';
import { marketStagnation, MARKET_WARNING_LABEL } from './market-activity.mjs?v=market-warning-1';
import { money, signedMoney, percent, profitFor, recipeCosts, evaluateLatest, primaryPurchase, compareItems, vendorSellPrice, vendorSellText } from './economics.mjs?v=vendor-sell-1';
import { selectTrades, chartPeriod, tradeLabel, statusLabel } from './trades.mjs';
import { buildProductUses, questUsesFor, usageQuantity } from './recipe-links.mjs?v=professions-2';
import { craftingCooldown } from './cooldowns.mjs?v=cooldowns-1';
import { matchesRecipeFilters, recipeStatus, normalizePreferences, defaultFilters, STORAGE_KEY } from './recipe-filters.mjs?v=professions-2';
import { loadGameKnowledge } from './game-knowledge.mjs?v=game-knowledge-1';
import { learningRequirements, craftingRequirements, craftingToolsNote, recipeVendors } from './learning.mjs?v=vendors-1';
import { outlierCap } from './chart-scale.mjs?v=outlier-1';
'use strict';
const $ = id => document.getElementById(id);
const professionBoxes = [...document.querySelectorAll('[data-profession]')];
let preferences = normalizePreferences(null);
try { preferences = normalizePreferences(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch {}
let { filters } = preferences;
let knowledge = {};
const statusLabels = { learned: '습득', unlearned: '미습득', unknown: '습득 미확인' };
function savePreferences() {
 try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ filters })); }
 catch { $('storage-note').textContent='브라우저 저장이 차단되어 새로고침하면 필터가 초기화돼요.'; $('storage-note').hidden=false; }
}
function syncFilters() {
 for(const box of professionBoxes)box.checked=!filters.hiddenProfessions.includes(box.dataset.profession);
 $('learned-filter').value=filters.status;
 $('character-level').value=filters.level??'';
 $('alchemy-skill').value=filters.skill??'';
 $('include-unknown').checked=filters.includeUnknown;
}
syncFilters();
const BUY_COLOR='#6bd6ff', SALE_COLOR='#f6cf68';
const NS = 'http://www.w3.org/2000/svg';
const colors = ['#e4bf75','#85baff','#d9a0e8','#a9a1ff','#67cbd0','#f2a56f'];
const dt = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const axisDate = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'});
const axisTime = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
let data, byId, evaluations, productUses, selected, usageData={items:{}}, marketWarnings=new Map(), materialUse=new Map(), hours=0, hidden=new Set(), hoverPoints=[], plot, fullRange=false;
const date = t => dt.format(new Date(t*1000));
function node(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e;}
function latest(item){return item.history.at(-1);}
function priceAt(id,t){const h=byId.get(id)?.history||[];let lo=0,hi=h.length-1,idx=-1;while(lo<=hi){const m=(lo+hi)>>1;if(h[m].t<=t){idx=m;lo=m+1;}else hi=m-1;}for(let i=idx;i>=0;i--)if(h[i].min!=null)return h[i].min;return null;}
function costAt(item,t,vendor=false){const costs=recipeCosts(item,byId,id=>priceAt(id,t));return vendor?costs.vendorCost:costs.cost;}
let priceZoom=1;
function resetChartSeries(item){
 priceZoom=1;
 hidden=new Set(['auction-cost']);
 for(const part of item?.recipe?.parts||[]){const price=byId.get(part.id)?.vendorPrice;if(Number.isFinite(price)&&price>0)hidden.add(part.id);}
}
function list(preserveSelection=false){
 const query=$('search').value.trim().toLocaleLowerCase('ko');
 const items=data.items.filter(i=>matchesProfession(i,filters.hiddenProfessions,materialUse,$('craft-only').checked)&&matchesRecipeFilters(i,filters,knowledge)&&(!$('craft-only').checked||i.recipe)&&(!$('trade-only').checked||data.trades.some(t=>t.id===i.id))&&(i.name.toLocaleLowerCase('ko').includes(query)||String(i.id).includes(query)));
 items.sort((a,b)=>compareItems(a,b,$('sort').value,evaluations));
 if(!preserveSelection && items.length && !items.some(i=>i.id===selected?.id)){selected=items[0];resetChartSeries(selected);}
 $('detail').hidden=!items.length;$('filter-empty').hidden=items.length>0;
 $('vendor-sell-sort').setAttribute('aria-pressed',$('sort').value==='vendor-sell');
 $('count').textContent=`${items.length}개 품목`;
 $('items').replaceChildren();
 for(const item of items){
  const ev=evaluations.get(item.id), primary=primaryPurchase(ev), b=document.createElement('button');
  b.className='item';b.type='button';b.setAttribute('aria-pressed',item.id===selected.id);
  const main=document.createElement('span');main.className='item-main';
  const n=document.createElement('span');n.className='item-name';n.textContent=item.name;
  if(item.recipe){const badge=document.createElement('span');badge.className='knowledge-badge '+recipeStatus(item,knowledge);badge.textContent=statusLabels[recipeStatus(item,knowledge)];n.append(badge);}
  const quote=document.createElement('span');quote.className='item-quote';quote.textContent=`판매 ${money(ev.sale)}${item.recipe?' / '+(ev.hasVendor?'상점 재료 ':'재료 ')+money(primary.cost):''}`;
  main.append(n,quote);
  const warning=marketWarnings.get(item.id);
  if(warning){const label=document.createElement('span');label.className='market-warning';label.textContent=MARKET_WARNING_LABEL;label.title=marketWarningTitle(warning);main.append(label);}
  // 이미 습득한 제조법은 학습 조건(숙련·레벨·평판)이 필요 없으니 목록에서 뺀다.
  const learned=item.recipe&&recipeStatus(item,knowledge)==='learned';
  if(item.recipe&&!learned){const req=learningRequirements(item.recipe),label=document.createElement('span');label.className='item-learning';label.textContent=`학습: ${[req.skill,req.level].filter(Boolean).join(' · ')}`;main.append(label);}
  if(item.recipe&&!learned){const req=learningRequirements(item.recipe);if(req.reputation){const label=document.createElement('span');label.className='item-learning';label.textContent=req.reputation;main.append(label);}}
  // 미습득·미확인 제조법은 누구에게서 무엇으로 살 수 있는지 함께 보여 준다.
  if(item.recipe&&!learned){const vendors=recipeVendors(item.recipe,money);if(vendors.length){const label=document.createElement('span');label.className='item-learning item-vendor';label.textContent=`구입: ${vendors[0]}${vendors.length>1?` 외 ${vendors.length-1}곳`:''}`;main.append(label);}}
  const tools=craftingRequirements(item.recipe);
  if(item.recipe){const cd=craftingCooldown(item.recipe);if(cd.active){const label=document.createElement('span');label.className='item-cooldown';label.textContent=cd.label;main.append(label);}}
  if(tools){const label=document.createElement('span');label.className='item-tools';label.textContent=tools;main.append(label);}
  const uses=productUses.get(item.id)||[];
  if(uses.length){const label=document.createElement('span');label.className='item-uses';label.textContent=`제작 재료·도구 · ${uses.length}종`;main.append(label);}
  const quests=questUsesFor(item.id,usageData);
  if(quests.length){const label=document.createElement('span');label.className='item-quests';label.textContent=`퀘스트 필요 · ${quests.length}개 퀘스트`;main.append(label);}
  const own=data.trades.filter(t=>t.id===item.id);if(own.length){const label=document.createElement('span');label.className='item-trades';label.textContent=`내 구매 ${own.filter(t=>t.kind==='buy').length}건 / 판매 ${own.filter(t=>t.kind==='sale').length}건`;main.append(label);}
  const performance=document.createElement('span');performance.className='item-performance';
  const profit=document.createElement('span');profit.className=outcome(primary.profit);profit.textContent=item.recipe?(ev.hasVendor?'상점 ':'')+signedMoney(primary.profit):'—';
  const margin=document.createElement('span');margin.className='item-margin';margin.textContent=item.recipe?(primary.profit==null?'시세 부족':percent(primary.margin)):'재료';
  performance.append(profit,margin);
  if(ev.hasVendor){const secondary=document.createElement('span');secondary.className='item-secondary';secondary.textContent='경매 '+signedMoney(ev.profit)+' / '+percent(ev.margin);secondary.title='경매장 구매 기준 · 재료비 '+money(ev.cost);performance.append(secondary);}
  const vendor=document.createElement('span');vendor.className='item-vendor-sell';vendor.textContent=vendorSellText(item);vendor.title=vendorSellPrice(item)==null?'상점 판매가 미확인':`상인에게 팔 때 받는 개당 가격 · ${vendorSellPrice(item).toLocaleString('ko-KR')}동`;
  b.append(main,vendor,performance);b.onclick=()=>{selected=item;resetChartSeries(selected);list();render();};$('items').append(b);
 }
 if(!items.length){const p=document.createElement('p');p.className='muted';p.style.padding='16px';p.textContent='일치하는 품목이 없어요.';$('items').append(p);}
}
function marketWarningTitle(warning){return `${date(warning.from)} ~ ${date(warning.to)} (한국) 수집 기록 기준 판매 부진 추정입니다. 판매와 신규 등록이 동시에 일어날 수 있어 실제 판매 0건을 뜻하지 않습니다.`;}
function outcome(value){return value==null?'neutral':value>0?'gain':value<0?'loss':'neutral';}
function render(){
 const item=selected;
 const allTrades=selectTrades(data.trades,item,$('reagent-trades').checked);
 const {from,to}=chartPeriod(item,allTrades,Math.max(data.updated,item.history.at(-1)?.t||0),hours);
 const trades=allTrades.filter(t=>t.t>=from&&t.t<=to);
 const marks=trades.filter(t=>t.price!=null&&!hidden.has(t.kind));
 $('reagent-trades-label').hidden=!item.recipe;
 const points=item.history.filter(p=>p.t>=from&&p.t<=to);
 const priced=points.filter(p=>p.min!=null), last=latest(item);
 $('item-title').textContent=item.name;
 const warning=marketWarnings.get(item.id);
 $('market-warning').hidden=!warning;$('market-warning').textContent=warning?MARKET_WARNING_LABEL:'';
 $('market-warning').title=warning?marketWarningTitle(warning):'';
 $('category').textContent=`${item.recipe?professionLabel(item.recipe)+' 제작품':'재료 / 경매 품목'} · ${typeof item.id==='number'?'아이템 '+item.id:'거래 기록 품목'}`;
 $('learning').hidden=!item.recipe;
 if(item.recipe){
  const req=learningRequirements(item.recipe);
  $('learning-skill').textContent=req.skill;
  $('learning-level').hidden=!req.level;$('learning-level').textContent=req.level;
  $('learning-reputation').hidden=!req.reputation;$('learning-reputation').textContent=req.reputation;
  $('item-use-level').hidden=!req.use;$('item-use-level').textContent=req.use;
  $('learning-note').hidden=!req.note;$('learning-note').textContent=req.note;
  $('learning-acquisition').hidden=!req.acquisition;$('learning-acquisition').textContent=req.acquisition;
  $('learning-quest').hidden=!req.quest;$('learning-quest').textContent=req.quest;
  const vendors=recipeStatus(item,knowledge)==='learned'?[]:recipeVendors(item.recipe,money);
  $('learning-vendors').hidden=!vendors.length;$('learning-vendors').textContent=vendors.length?'제조법 구입처: '+vendors.join(' / '):'';
 }
 const tools=craftingRequirements(item.recipe);
 $('crafting-cooldown').hidden=!item.recipe||item.recipe.cooldown?.seconds===0;
 if(item.recipe){const cd=craftingCooldown(item.recipe);$('cooldown-value').textContent=cd.label;$('cooldown-note').textContent=cd.note;}
 const toolsNote=craftingToolsNote(item.recipe);
 $('crafting-requirements').hidden=!tools&&!toolsNote;
 $('crafting-tools').textContent=tools;$('crafting-tools').hidden=!tools;
 $('crafting-tools-note').textContent=toolsNote;$('crafting-tools-note').hidden=!toolsNote;
 const uses=productUses.get(item.id)||[];
 $('product-uses').hidden=!uses.length;
 $('product-use-list').replaceChildren();
 const professions=new Map();
 for(const use of uses){if(!professions.has(use.prof))professions.set(use.prof,[]);professions.get(use.prof).push(use);}
 for(const [profession,entries] of professions){
  const group=document.createElement('li'),details=document.createElement('details'),summary=document.createElement('summary'),ul=document.createElement('ul');
  details.open=entries.length<=6;summary.textContent=`${profession} · ${entries.length}종`;
  for(const use of entries){
   const li=document.createElement('li'),canOpen=Boolean(use.item?.recipe),row=document.createElement(canOpen?'button':'div'),name=document.createElement('span'),qty=document.createElement('span');
   row.className='usage-row';name.textContent=use.name;qty.textContent=usageQuantity(use);row.append(name,qty);
   if(canOpen){row.type='button';row.onclick=()=>{selected=use.item;resetChartSeries(selected);list(true);render();$('item-title').focus({preventScroll:true});$('item-title').scrollIntoView({block:'start'});};}
   li.append(row);ul.append(li);
  }
  details.append(summary,ul);group.append(details);$('product-use-list').append(group);
 }
 const quests=questUsesFor(item.id,usageData);
 $('quest-uses').hidden=!quests.length;
 $('quest-use-list').replaceChildren();
 for(const quest of quests){
  const li=document.createElement('li'),name=document.createElement('strong'),qty=document.createElement('span'),meta=document.createElement('small');
  name.textContent=quest.name;qty.textContent=`${quest.qty}개 필요`;
  const faction=quest.faction==='Horde'?'호드':quest.faction==='Alliance'?'얼라이언스':'';
  meta.textContent=[`퀘스트 ${quest.id}`,quest.minLevel?`${quest.minLevel}레벨 이상`:'',faction].filter(Boolean).join(' · ');
  li.append(name,qty,meta);$('quest-use-list').append(li);
 }
 $('vendor-sell').textContent=vendorSellText(item);
 $('vendor-sell').title=vendorSellPrice(item)==null?'게임에서 확인되지 않은 가격입니다.':`개당 ${vendorSellPrice(item).toLocaleString('ko-KR')}동`;
 $('latest').textContent=money(last?.min);$('average').textContent=money(priced.length?priced.reduce((s,p)=>s+p.min,0)/priced.length:null);
 const ev=evaluations.get(item.id),primary=primaryPurchase(ev);
 $('quantity').textContent=last?.qty!=null?`${last.qty.toLocaleString('ko-KR')}개`:'—';
 $('cost').textContent=(ev.hasVendor?'상점 ':'')+money(primary.cost);
 $('auction-cost').hidden=!ev.hasVendor;$('auction-cost').textContent='경매 '+money(ev.cost);
 $('profit-stats').hidden=!item.recipe;
 $('profit').textContent=signedMoney(primary.profit);$('profit').className=outcome(primary.profit);
 $('margin').textContent=percent(primary.margin);$('margin').className=outcome(primary.margin);
 $('profit-basis').textContent=ev.hasVendor?'상점 구매 · ':'';$('margin-basis').textContent=ev.hasVendor?'상점 구매 · ':'';
 $('auction-profit-stat').hidden=!ev.hasVendor;$('auction-margin-stat').hidden=!ev.hasVendor;
 $('auction-profit').textContent=signedMoney(ev.profit);
 $('auction-margin').textContent=percent(ev.margin);
 $('chart-period').textContent=`${date(from)} ~ ${date(to)} (한국)`;
 document.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.hours)===hours));
 const series=[{key:'min',label:'경매 최저가',color:'#73d6ac',value:t=>priceAt(item.id,t),points:points.map(p=>({t:p.t,v:p.min}))}];
 if(item.recipe){series.push({key:'cost',label:ev.hasVendor?'재료비 · 상점 구매':'재료비 합계',color:'#ff9e93',value:t=>costAt(item,t,ev.hasVendor),points:points.map(p=>({t:p.t,v:costAt(item,p.t,ev.hasVendor)}))});item.recipe.parts.forEach((p,i)=>series.push({key:p.id,label:byId.get(p.id).name,color:colors[i%colors.length],value:t=>priceAt(p.id,t),points:points.map(r=>({t:r.t,v:priceAt(p.id,r.t)}))}));}
 if(ev.hasVendor)series.splice(2,0,{key:'auction-cost',label:'재료비 · 경매장 구매 (보조)',color:'#8cc5ff',value:t=>costAt(item,t),points:points.map(p=>({t:p.t,v:costAt(item,p.t)}))});
 $('legend').replaceChildren();
 for(const s of series){const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed',!hidden.has(s.key));const sw=document.createElement('span');sw.className='swatch';sw.style.setProperty('--series-color',s.color);b.append(sw,document.createTextNode(s.label));b.onclick=()=>{hidden.has(s.key)?hidden.delete(s.key):hidden.add(s.key);render();};$('legend').append(b);}
 for(const [key,label,color] of [['buy','■ 내 구매',BUY_COLOR],['sale','◆ 내 판매 / ◇ 추정',SALE_COLOR]]){const b=document.createElement('button');b.type='button';b.style.color=color;b.setAttribute('aria-pressed',!hidden.has(key));b.textContent=label;b.onclick=()=>{hidden.has(key)?hidden.delete(key):hidden.add(key);render();};$('legend').append(b);}
 const svg=$('chart');svg.replaceChildren(node('title',{id:'chart-title'},`${item.name} 시세 그래프`),node('desc',{id:'chart-description'},'가로축은 한국 기준 날짜·요일·시각, 세로축은 개당 가격입니다. 상세 값은 시세 기록 표에 있습니다.'));
 const width=Math.max(280,svg.getBoundingClientRect().width),height=width<500?300:410;
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
 const x0=64,x1=width-12,y0=18,y1=height-60;
 // 튀는 값: 세로축은 대부분의 값에 맞추고, 넘치는 값은 위쪽 끝에 ▲와 실제 가격으로 표시
 const visible=series.filter(s=>!hidden.has(s.key));
 const groups=visible.map(s=>s.points.map(p=>p.v).filter(v=>v!=null));
 // 거래 표시는 같은 품목의 선과 한 묶음으로 본다 (재료 거래를 결과물 가격과 섞지 않음)
 const groupOf=new Map(visible.map((s,i)=>[s.key==='min'?item.id:s.key,i]));
 for(const t of marks){if(!groupOf.has(t.id)){groupOf.set(t.id,groups.length);groups.push([]);}groups[groupOf.get(t.id)].push(t.price);}
 const cap=outlierCap(groups),clip=cap!=null&&!fullRange;
 const autoMax=Math.max(1,clip?cap:Math.max(0,...groups.flat()))*1.15;
 const qtyMax=Math.max(1,...points.map(p=>p.qty||0));
 let limit=1;
 while(limit<16 && autoMax/limit>=8)limit*=2;
 priceZoom=Math.min(priceZoom,limit);
 $('zoom-in').disabled=priceZoom>=limit;
 $('zoom-out').disabled=priceZoom<=0.5 || !groups.some(group=>group.length);
 $('zoom-reset').disabled=priceZoom===1;
 $('zoom-reset').textContent=priceZoom===1?'자동':priceZoom+'배 · 자동';
 const span=autoMax/priceZoom;
 const focusSeries=visible.find(s=>s.key==='min') || visible[0];
 const recent=focusSeries?.points.findLast(p=>p.v!=null && p.v<=autoMax);
 const center=recent?.v ?? marks.findLast(t=>t.price<=autoMax)?.price ?? autoMax/2;
 const min=Math.max(0,Math.min(autoMax-span,center-span/2));
 const max=min+span;
 const over=v=>v>max || v<min;
 const x=t=>x0+(t-from)/Math.max(1,to-from)*(x1-x0);
 const y=v=>y1-(Math.max(min,Math.min(v,max))-min)/span*(y1-y0);
 const clipped=[];
 if(cap!=null){
  const b=document.createElement('button');b.type='button';b.className='clip-toggle';b.setAttribute('aria-pressed',fullRange);
  b.textContent='전체 범위';b.title=fullRange?'누르면 크게 튄 값을 빼고 대부분의 값에 맞춰 세로축을 다시 잡아요.':'크게 튄 값이 위쪽 끝(▲)에 잘려 있어요. 누르면 모든 값이 들어오게 세로축을 넓혀요.';
  b.onclick=()=>{fullRange=!fullRange;priceZoom=1;render();};$('legend').append(b);
 }
 for(let i=0;i<=4;i++){const yy=y1-(y1-y0)*i/4;svg.append(node('line',{x1:x0,x2:x1,y1:yy,y2:yy,class:'grid'}),node('text',{x:x0-12,y:yy+5,'text-anchor':'end'},money(min+span*i/4)));}
 const ticks=width<500?2:4;
 for(let i=0;i<=ticks;i++){
  const t=from+(to-from)*i/ticks, stamp=new Date(t*1000), xx=x(t);
  const label=node('text',{x:xx,y:y1+22,'text-anchor':i===0?'start':i===ticks?'end':'middle'});
  label.append(node('tspan',{x:xx},axisDate.format(stamp)),node('tspan',{x:xx,dy:18},axisTime.format(stamp)));
  svg.append(label);
 }
 const barWidth=Math.min(22,Math.max(2,(x1-x0)/Math.max(1,points.length)*.55));
 for(const p of points){const h=(p.qty||0)/qtyMax*(y1-y0)*.2;svg.append(node('rect',{x:Math.max(x0,x(p.t)-barWidth/2),y:y1-h,width:Math.min(barWidth,x1-Math.max(x0,x(p.t)-barWidth/2)),height:h,fill:'#98a6ba','fill-opacity':'.22'}));}
 const triangle=(cx,cy)=>`M${cx},${cy-6}L${cx+6},${cy+4}L${cx-6},${cy+4}Z`;
 for(const s of visible){
  let path='',active=false,run=null;
  for(const p of s.points){
   if(p.v==null){active=false;run=null;continue;}
   path+=`${active?'L':'M'}${x(p.t)},${y(p.v)} `;active=true;
   if(over(p.v)){if(!run || (run.v<min)!==(p.v<min)){run={x:x(p.t),v:p.v,color:s.color};clipped.push(run);}else if(p.v<min?p.v<run.v:p.v>run.v){run.x=x(p.t);run.v=p.v;}}else run=null;
  }
  svg.append(node('path',{d:path,class:'plot-line',stroke:s.color}));
  for(const p of s.points)if(p.v!=null)svg.append(over(p.v)?node('path',{d:triangle(x(p.t),y(p.v)),transform:p.v<min?'rotate(180 '+x(p.t)+' '+y1+')':'',fill:s.color,class:'dot'}):node('circle',{cx:x(p.t),cy:y(p.v),r:3.5,fill:s.color,class:'dot'}));
 }
 for(const [index,t] of marks.entries()){
  const cx=x(t.t),cy=y(t.price),color=t.kind==='buy'?BUY_COLOR:SALE_COLOR;
  if(over(t.price))clipped.push({x:cx,v:t.price,color});
  const g=node('g',{'data-trade-index':index,tabindex:0,role:'img','aria-label':`${byId.get(t.id).name} ${date(t.t)} ${tradeLabel(t)} ${money(t.price)} ${statusLabel(t)}`,class:'trade-marker'});
  g.append(node('circle',{cx,cy,r:12,fill:'transparent'}));
  g.append(t.kind==='buy'?node('rect',{x:cx-5,y:cy-5,width:10,height:10,fill:color,stroke:'#102031','stroke-width':1.5}):node('path',{d:`M${cx},${cy-7}L${cx+7},${cy}L${cx},${cy+7}L${cx-7},${cy}Z`,fill:t.status==='estimated'?'#1b2839':color,stroke:color,'stroke-width':2}));
  g.addEventListener('focus',()=>showTrade(t,cx/width*svg.getBoundingClientRect().width));g.addEventListener('click',()=>showTrade(t,cx/width*svg.getBoundingClientRect().width));svg.append(g);
 }
 // 잘린 값: 큰 것부터, 서로 겹치지 않게 최대 6개까지 실제 가격 표시
 const placed=[];
 for(const c of clipped.sort((a,b)=>b.v-a.v)){
  if(placed.length>=6)break;
  if(placed.some(px=>Math.abs(px-c.x)<84))continue;
  placed.push(c.x);
  const label=node('text',{x:Math.max(x0+42,Math.min(x1-42,c.x)),y:c.v<min?y1-9:y0-6,'text-anchor':'middle',class:'clip-label'},(c.v<min?'▼ ':'▲ ')+money(c.v));label.style.fill=c.color;svg.append(label);
 }
 if(clipped.length)svg.querySelector('desc').textContent+=` 범위를 벗어난 구간은 ▲ 또는 ▼로 표시했습니다.`;
 svg.append(node('line',{id:'crosshair',x1:x0,x2:x0,y1:y0,y2:y1,stroke:'#c7d2e2','stroke-dasharray':'4 4',visibility:'hidden'}));
 $('empty').hidden=points.length>0||marks.length>0;
 $('tooltip').hidden=true;
 hoverPoints=points;plot={x,y,x0,x1,y0,y1,series,width,height,marks};
 $('recipe').hidden=!item.recipe;
 if(item.recipe){$('recipe').replaceChildren();const strong=document.createElement('strong');strong.textContent=`${item.name} ${item.recipe.outQty}개 제작`;const p=document.createElement('p');p.textContent=item.recipe.parts.map(r=>`${byId.get(r.id).name} × ${r.qty}${byId.get(r.id).vendorPrice?' (상점 개당 '+money(byId.get(r.id).vendorPrice)+')':''}`).join(' + ');$('recipe').append(strong,p);}
 $('rows').replaceChildren();
 for(const p of [...points].reverse()){
  const tr=document.createElement('tr'),cost=costAt(item,p.t),vendorCost=costAt(item,p.t,true),ah=profitFor(p.min,cost),vendor=profitFor(p.min,vendorCost);
  const cells=[[date(p.t)],[p.min==null?'매물 없음':money(p.min)],[(p.qty??0).toLocaleString('ko-KR')+'개'],[money(cost),money(vendorCost)],[signedMoney(ah.profit),signedMoney(vendor.profit)],[percent(ah.margin),percent(vendor.margin)]];
  cells.forEach((values,i)=>{const td=document.createElement('td');if(ev.hasVendor&&i>=3){[...values].reverse().forEach((value,j)=>{const line=document.createElement('div');line.textContent=(j?'경매 ':'상점 ')+value;if(j)line.className='auction-comparison';td.append(line);});}else td.textContent=values[0];tr.append(td);});$('rows').append(tr);
 }
 $('trade-rows').replaceChildren();
 for(const t of [...trades].reverse()){const row=document.createElement('tr');for(const value of [date(t.t),byId.get(t.id).name,tradeLabel(t),t.qty==null?'—':t.qty.toLocaleString('ko-KR')+'개',money(t.price),statusLabel(t)]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}$('trade-rows').append(row);}
 if(!trades.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=6;cell.textContent='이 기간에 저장된 거래 기록이 없어요.';row.append(cell);$('trade-rows').append(row);}
 $('trade-count').textContent=`${trades.length}건${trades.some(t=>t.price==null)?' (가격 미기록 '+trades.filter(t=>t.price==null).length+'건)':''}`;
 $('record-count').textContent=`${points.length}건`;
}
$('chart').addEventListener('pointermove',e=>{
 if(!plot)return;
 const rect=$('chart').getBoundingClientRect(),px=(e.clientX-rect.left)/rect.width*plot.width;
 if(px<plot.x0||px>plot.x1){hideTooltip();return;}
 const py=(e.clientY-rect.top)/rect.height*plot.height;
 const close=plot.marks.map(t=>({t,d:Math.hypot(plot.x(t.t)-px,plot.y(t.price)-py)})).filter(m=>m.d<16).sort((a,b)=>a.d-b.d)[0];
 if(close){showTrade(close.t,e.clientX-rect.left);return;}
 if(!hoverPoints.length){hideTooltip();return;}
 const p=hoverPoints.reduce((a,b)=>Math.abs(plot.x(b.t)-px)<Math.abs(plot.x(a.t)-px)?b:a);
 const tip=$('tooltip');tip.replaceChildren();const title=document.createElement('strong');title.textContent=date(p.t)+' (한국)';tip.append(title);
 for(const s of plot.series){if(hidden.has(s.key))continue;const line=document.createElement('div'),label=document.createElement('span'),v=document.createElement('span');label.textContent=s.label;label.style.color=s.color;v.textContent=money(s.key==='min'?p.min:s.value(p.t));line.append(label,v);tip.append(line);}
 const q=document.createElement('div');q.textContent=`매물 수량 ${(p.qty||0).toLocaleString('ko-KR')}개`;tip.append(q);tip.hidden=false;
 tip.style.left=Math.max(0,Math.min(e.clientX-rect.left+16,rect.width-tip.offsetWidth))+'px';tip.style.top='20px';
 const cross=$('crosshair');cross.setAttribute('x1',plot.x(p.t));cross.setAttribute('x2',plot.x(p.t));cross.setAttribute('visibility','visible');
});
function showTrade(t,left){
 const tip=$('tooltip');tip.replaceChildren();const title=document.createElement('strong');title.textContent=`${tradeLabel(t)} · ${byId.get(t.id).name}`;tip.append(title);
 for(const text of [date(t.t)+' (한국)',`개당 ${money(t.price)}${t.qty==null?'':' × '+t.qty+'개'}`,statusLabel(t),...(t.kind==='buy'?['가격 안내 누락 시 당시 시세로 저장됐을 수 있음']:[])]){const line=document.createElement('p');line.textContent=text;tip.append(line);}
 tip.hidden=false;tip.style.left=Math.max(0,Math.min(left+12,$('chart').getBoundingClientRect().width-tip.offsetWidth))+'px';tip.style.top='20px';
 const cross=$('crosshair');cross?.setAttribute('x1',plot.x(t.t));cross?.setAttribute('x2',plot.x(t.t));cross?.setAttribute('visibility','visible');
}
function hideTooltip(){$('tooltip').hidden=true;$('crosshair')?.setAttribute('visibility','hidden');}
$('chart').addEventListener('pointerleave',hideTooltip);
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>data&&render(),120);});
$('reagent-trades').addEventListener('change',()=>data&&render());
function refreshFilters(){if(data){list();render();}}
for(const control of [...professionBoxes,...['learned-filter','character-level','alchemy-skill','include-unknown'].map($)]) {
 const id=control.id;
 control.addEventListener(id==='character-level'||id==='alchemy-skill'?'input':'change',()=>{
  if(!$('character-level').validity.valid||!$('alchemy-skill').validity.valid)return;
  filters={hiddenProfessions:professionBoxes.filter(b=>!b.checked).map(b=>b.dataset.profession),status:$('learned-filter').value,level:$('character-level').value===''?null:Number($('character-level').value),skill:$('alchemy-skill').value===''?null:Number($('alchemy-skill').value),includeUnknown:$('include-unknown').checked};
  savePreferences();refreshFilters();
 });
}
$('reset-recipe-filters').addEventListener('click',()=>{filters=defaultFilters();syncFilters();savePreferences();refreshFilters();});
$('trade-only').addEventListener('change',()=>{if($('trade-only').checked)$('craft-only').checked=false;refreshFilters();});
$('sort').addEventListener('change',refreshFilters);
$('search').addEventListener('input',refreshFilters);$('craft-only').addEventListener('change',refreshFilters);
function setPriceZoom(level){
 if(!selected)return;
 priceZoom=level;
 render();
}
$('zoom-in').onclick=()=>setPriceZoom(priceZoom*2);
$('zoom-out').onclick=()=>setPriceZoom(priceZoom/2);
$('zoom-reset').onclick=()=>setPriceZoom(1);
$('ranges').addEventListener('click',e=>{const b=e.target.closest('[data-hours]');if(b&&data){hours=Number(b.dataset.hours);render();}});
function applyGameKnowledge(result) {
 knowledge=result.snapshot?.items||{};
}

// Avoid accessing localStorage outside a guarded call (some browsers block it).
const knowledgeStorage={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)};
const fetchKnowledge=()=>loadGameKnowledge(fetch,knowledgeStorage);
Promise.all([
 fetch('data.json?v='+document.querySelector('meta[name="data-version"]').content,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('data');return r.json();}),
 fetchKnowledge(),
 fetch('uses.json?v=uses-1',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('uses');return r.json();}).catch(()=>({items:{}}))
]).then(([d,k,u])=>{data=d;usageData=u;applyGameKnowledge(k);data.trades??=[];$('trade-overview').textContent=`저장된 내 구매 ${data.trades.filter(t=>t.kind==='buy').length}건 / 판매 ${data.trades.filter(t=>t.kind==='sale').length}건`;byId=new Map(d.items.map(i=>[i.id,i]));marketWarnings=new Map(d.items.map(i=>[i.id,marketStagnation(i.history,Math.max(d.updated,i.history.at(-1)?.t||0))]));materialUse=materialProfessions(d.items);productUses=buildProductUses(d.items,usageData);evaluations=new Map(d.items.map(i=>[i.id,evaluateLatest(i,byId)]));selected=[...d.items].filter(i=>i.recipe).sort((a,b)=>compareItems(a,b,'profit',evaluations))[0]||d.items[0];resetChartSeries(selected);$('updated').textContent=`전체 ${date(d.updated)}${d.flaskUpdated ? ` · 영약·재료 ${date(d.flaskUpdated)}` : ""} (한국)`;list();render();}).catch(()=>{$('item-title').textContent='시세를 불러오지 못했어요';$('updated').textContent='시세 파일을 확인할 수 없습니다';$('error').hidden=false;$('error').textContent='페이지를 새로고침해 주세요. 계속 실패하면 시세 파일을 확인해 주세요.';});
setInterval(async()=>{if(data&&!document.hidden){applyGameKnowledge(await fetchKnowledge());refreshFilters();}},60000);

$('vendor-sell-sort').onclick=()=>{$('sort').value='vendor-sell';list(true);render();};
