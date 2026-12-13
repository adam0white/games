import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { words as W, glossary } from './text.js';
import { keys, coinImage, coinFor, pageIcons, markCoin } from './icons.js';
import { prize } from './balances.js';
import { Element } from './harness.mjs';
import { receipt } from './receipt.js';
import { create, telling, gradeSteps } from './sim.js';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const canonical={echoes:'Echoes',applause:'Applause',stars:'Stars',bookings:'Bookings',
  helpers:'Helpers',records:'Records',listeners:'Listeners',props:'Props',wicks:'Light',
  cloth:'Screen',seats:'Seats',tellings:'Tellings',watchman:'Watchman',grade:'Grade'};
assert.deepEqual(glossary,canonical);
assert.match(read('style.css'),/#paper #prize\[data-coin\]::before/);
assert.deepEqual(keys,Object.keys(canonical));
const retired=/\b(?:takes?|hands|pupils?|apprentices?|wicks?|cloth|reels?|encores?|players?|audience|coins?|brass stars?|buy lights|hand hired|trace hands|same as now|per (?:minute|second)|a minute)\b|\/(?:min|s)\b|<1|¼ bow|★/i;
let count=0;
function plain(s) {
  count++;
  const nouns=s.replace(/\btake (?:a bow|your time|my lamp|the show)\b/gi,'');
  assert.doesNotMatch(nouns,retired,s);
}
function strings(value) {
  if(typeof value==='string')plain(value);
  else if(value && typeof value==='object')Object.values(value).forEach(strings);
}
strings(W);
strings(JSON.parse(read('labels.json')));
// Include fragments in functions and in every job, even when a route never
// appears in the first-run audit. Only literals, never save keys in expressions.
for(const [,s] of read('text.js').matchAll(/'((?:[^'\\\n]|\\.)*)'/g))plain(s);
for(const [,s] of read('text.js').matchAll(/"((?:[^"\\\n]|\\.)*)"/g))plain(s);
for(const s of ['2 takes','Your pupils','6 hands','Wicks','Cloth','1 per second','<1'])assert.throws(()=>plain(s));
assert.ok(count>1000);
const distinct=art=>assert.equal(new Set(art.map(s=>decodeURIComponent(s).match(/ d="([^"]+)"/)[1])).size,keys.length);
const art=keys.map(coinImage);
distinct(art);
assert.throws(()=>distinct(art.with(0,art[8])));
for(const [i,key] of keys.entries()){
  const el=new Element();
  markCoin(el,key);
  assert.deepEqual(coinFor(canonical[key]),[i],key);
  assert.equal(el.style['--coin'],art[i]);
  assert.ok(read('NOTES.md').includes('| '+canonical[key]+' |'));
}
assert.deepEqual(Object.values(prize).map(i=>keys[i]),['applause','bookings','helpers','records']);
const pages={echoes:'counter flow',wicks:'wick auto',cloth:'cloth',seats:'seats',helpers:'copy class school pupils',
  stars:'buyer stars trick',bookings:'tour tourChoice',applause:'forecast encore',
  tellings:'reels retake compare',records:'open opening'};
for(const [key,ids] of Object.entries(pages))for(const id of ids.split(' '))assert.equal(pageIcons[id],key,id);
assert.deepEqual(Object.keys(pageIcons).sort(),Object.values(pages).join(' ').split(' ').sort());
// Check every binding, including dynamic ones. A valid symbol can still
// represent the wrong thing (for example a candle in the rate readout).
const page="pageIcons[id]??(/^face/.test(id)?'listeners':null)";
const uses={
  'receipt.js':["markCoin(row,null)","markCoin(amount,id)"],
  'auditorium.js':["symbol(c,id)","symbol(c,'tellings')"],
  'balances.js':["markCoin(b,i)","paintSign(art,'open')","symbol(c,key)"],
  'paper.js':['markCoin(title,'+page+')',"markCoin(get('prize'),"+page+')'],
  'main.js':[
    "markCoin($(id),coin)","paintSign(key,'watchman')","markCoin(title,prize[q.target])",
    "markCoin($('discovery'),i)","markCoin($('flowRate'),0)","markCoin($('quote'),null)",
    "markCoin($(headline),q?prize[selected]:f.ready&&selected!=='open'?0:null)",
    "paintSign(art,id)","markCoin(pay,0)","markCoin(value,coinFor(state.text))",
    "paintSign(button.children[0],id)","paintSign(icon,target==='pupils'?'school':target)",
    "paintSign($('strand'),'parts')","paintSign(canvas,icon)",
    "markCoin($(['wickPrice','clothPrice','seatPrice'][i]),0)","paintSign(icon,key)",
    "paintSign($('rollArt'),'tellings')","paintSign($('propArt'),tray)",
    "markCoin($(id),card&&!shopping?item:0)","markCoin($(id),0)"
  ]
};
function bindings(file,code){
  const actual=[];
  for(const m of code.matchAll(/(?<!function )\b(markCoin|symbol|paintSign)\s*\(/g)){
    let depth=0,commas=0,i=m.index+m[0].length;
    for(;i<code.length;i++){
      const ch=code[i];
      if(ch==='('||ch==='[')depth++;
      if(ch===')'||ch===']')depth--;
      if(depth<0 || (!depth && ch===',' && ++commas===2))break;
    }
    actual.push(code.slice(m.index,i).replace(/\s/g,'')+')');
  }
  assert.deepEqual(actual.sort(),[...(uses[file]??[])].sort(),file+' icon bindings');
}
assert.throws(()=>bindings('main.js',read('main.js').replace("markCoin($('flowRate'),0)","markCoin($('flowRate'),'wicks')")),/icon bindings/);
// No second icon registry, direct data-coin writers or out-of-range slots.
// Dynamic keys are also validated in the two renderer functions themselves.
for(const file of readdirSync(new URL('.',import.meta.url),{recursive:true}).filter(f=>f.endsWith('.js') && f!=='icons.js')){
  const code=read(file);
  bindings(file,code);
  assert.doesNotMatch(code,/dataset\.coin\s*=(?!=)|setProperty\(['"]--coin['"]|data:image\/svg\+xml/,file);
  for(const [,method,id] of code.matchAll(/\b(markCoin|symbol|paintSign)\((?:\$\(\[.*?\]\[i\]\)|[^,\n\[]+),\s*'([^']+)'/g)){
    assert.ok(keys.includes(id)||method==='paintSign' && ['parts','open','school'].includes(id),file+' '+id);
  }
}
assert.throws(()=>markCoin(new Element(),'pupils'));
assert.throws(()=>markCoin(new Element(),[1,999]));
assert.deepEqual(W.coins,keys.slice(0,6).map(k=>canonical[k]));
assert.deepEqual(W.shortCoins,W.coins);
for(const key of keys)if(W.tradeKeys[key])assert.equal(W.tradeKeys[key],canonical[key]);
assert.deepEqual(coinFor('Light · 5 echoes · next telling pays +50%'),[0,8,11]);
assert.deepEqual([.2,.5,1,12.3,1943,52000,1420000].map(W.rateLabel),
  ['1 every 5 s','1 every 2 s','1 a second','12.3 a second','1,943 a second','52K a second','1.4M a second']);
assert.deepEqual(gradeSteps,[1,12,40,65,80]);
const base={...create(12),kitchen:true};
const pay=[6,12,40,44,78,97].map((score,i)=>{
  const s=structuredClone(base), row=new Element(), before=s.echoes;
  const quote=telling(s,score/100);
  receipt(row,quote,!i,()=>new Element());
  const cols=row.children.filter(c=>c.dataset.factor);
  let product=1;
  for(const col of cols){
    const [amount,label]=col.children, key=col.dataset.factor;
    assert.equal(label.textContent,canonical[key]);
    const n=key==='grade'?amount.textContent.split('▰').length-1:Number(amount.textContent);
    if(key!=='grade')assert.equal(amount.style['--coin'],coinImage(key));
    else assert.match(amount.textContent,/^[▰▱]{5}$/);
    if(key==='echoes')assert.equal(n,product);
    else {assert.ok(n>1);product*=n;}
  }
  assert.equal(row.children.some(el=>el.textContent.includes('1 · 12 · 40 · 65 · 80')),!i);
  assert.equal(s.echoes-before,product);
  return product;
});
assert.deepEqual(pay,[4,8,12,12,16,20]);
assert.ok(new Set(pay).size>=4 && pay.every((v,i)=>!i||v>=pay[i-1]));
console.log('PASS',count,'English labels and fragments, distinct icons, rate units and visible receipts',pay);
