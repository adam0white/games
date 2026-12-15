// Read the actual page controls (including dynamic children) and drawing commands.
// The harness deliberately has no layout engine. Resolve static ancestry from the HTML.
import {words as W} from './text.js';
import {readFileSync} from 'node:fs';
const html = readFileSync(new URL('index.html',import.meta.url),'utf8');
const nodes = [], stack = [];
for (const [tag,end,name,attrs] of html.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
  if (end) { stack.pop(); continue; }
  const id = attrs.match(/ id="(\w+)"/)?.[1];
  if (id) nodes.push({id,name,parents:stack.filter(Boolean)});
  if (!tag.endsWith('/>') && !['meta','link','br'].includes(name)) stack.push(id);
}
const words = text => String(text).match(/[\p{Letter}\d]+(?:[,.’']\w+)*/gu)?.length ?? 0;
export function readPage(get,labels,visitor) {
  const parts=[], spoken=[], buttons=[];
  const extras={frame:0,teaching:0,trade:0,reason:0,receipt:0,beat:0,navigation:0,graph:0,goal:0,join:0,formula:0,story:0,lesson:0};
  let trade=0;
  function read(el,tag,id,formula=false) {
    if (el.hidden) return;
    const text=el.textContent || '';
    visitor?.(el,tag,id);
    if (el.title) spoken.push(el.title);
    if (el.attributes?.['aria-label']) spoken.push(el.attributes['aria-label']);
    if (id==='caption') { spoken.push(text); return; }
    if (id==='finger') parts.push('');
    if (tag==='button') buttons.push(id);
    if (text || tag==='button') {
      const label=text || el.dataset.caption || '';
      parts.push(label);
      if(el.getAttribute?.('role')==='meter')extras.graph+=words(label);
      if(id==='verdict' && label.includes(' of 100')) extras.reason+=2;
      if(id==='advice' && label.includes('/60'))extras.reason+=2;
      if(['retry','go'].includes(id) && W.acts.slice(0,2).includes(label))extras.graph+=2;
      // Count the one-time definition against the teaching-caption limit.
      // The amount, score and praise remain ordinary result copy.
      if(id==='echoLesson'){
        if(label!==W.echoesExplained || words(label)>6)throw Error('Unexpected echo lesson');
        extras.teaching+=words(label);
      }else if(['toolsTitle','moveCue','practiceLine','showLine'].includes(id)) extras.teaching+=words(label);
      else if(id==='helperPay')extras.receipt+=words(label);
      else if(formula)extras.formula+=words(label);
      else if(id==='advice' && label===W.rhythmTip)extras.lesson+=words(label);
      else if(['curtain','stars','library'].includes(id)||get('marks').children.includes(el))extras.frame+=words(label);
      // Count the result decision in core copy, whether it is on go or homeNow.
      else if(['pauseTake','homeNow','settingsWord'].includes(id) && ![W.frame.backStage,W.frame.backParts].includes(label)) extras.navigation+=words(label);
      else if(id==='loopTitle'||id==='practise') extras.graph+=words(label);
      else if(id==='verse')extras.story+=words(label);
      else if(id==='lessonNews')extras.lesson+=words(label);
      else if(get('wallet').children.some(b=>b===el||b.children.includes(el))) {extras.trade+=words(label);trade++;}
      else if(['threadButton','saved','counter','meter','nextProp','echo','starterProp','lightWick','hangCloth','addSeats','maxLight','maxScreen','maxSeats','sale'].includes(id)) {
        extras.trade+=words(label); trade++;
      } else if(id==='resultGoal')extras.goal+=words(label);
      else if(id==='joined')extras.join+=words(label);
      else if(id==='showSplit' || id==='catchLine' || id==='payout' && label.includes(' × '))extras.formula+=words(label);
      else if(id==='kind'||id==='showStar'||id==='change'||id==='slower'||id==='factor'||id==='bankGuide') extras.reason+=words(label);
      else if(id==='receipt' && label.includes('Already counted')) extras.teaching+=words(label);
      else if(id==='receipt' || id==='payout' && label.startsWith('◎')) extras.receipt+=words(label);
      // The ungraded card explains the guided lesson. Paid receipts and
      // all performance feedback still use the smaller reason budget.
      else if(id==='payout' && label===W.guided)extras.teaching+=words(label);
      else if(id==='nextAction'||id==='payout')extras.reason+=words(label);
    }
    for(const child of el.children) read(child,child.tag,child.id,formula || id==='payout' && el.dataset.equation==='yes');
  }
  for(const {id,name,parents} of nodes) {
    if(!get('coach').hidden && (id==='cues'||parents.includes('cues')))continue;
    if(parents.includes('tools') && !get('tools').open && id!=='toolsTitle')continue;
    if(get('scene').open && id!=='scene' && !parents.includes('scene'))continue;
    if ((id==='returnChart'||parents.includes('returnChart'))&&!get('returnChart').open) continue;
    if((id==='drawer'||parents.includes('drawer'))!==!!get('drawer').open)continue;
    if ((id==='sheet'||parents.includes('sheet'))&&!get('sheet').open) continue;
    if (!parents.some(p=>get(p).hidden)) read(get(id),name,id);
  }
  const stage=get('stage').dataset;
  if (stage.marks!==undefined) for(let i=0;i<+stage.marks;i++) parts.push('');
  else if (stage.job==='moon' && ['ready','hold'].includes(stage.hold)) {
    // 0.6: chalk, air stream, outlined grip, gust flags and knock row
    parts.push('','','');
  }
  // A single three-place count. Count all numerals in the word
  // budget and check the three physical positions in polish-check.
  const row=labels.findIndex((l,i)=>l==='1' && labels[i+1]==='2' && labels[i+2]==='3');
  if(row<0)parts.push(...labels);
  else parts.push(...labels.slice(0,row),'1 2 3',...labels.slice(row+3));
  extras.graph+=labels.filter(l=>[W.ringTrace,W.handTrace].includes(l)||W.axes.includes(l)||W.graphKeys.includes(l)||l===W.knockLabel||/^\d+ listeners?$/.test(l)).reduce((n,l)=>n+words(l),0);
  extras.beat=labels.filter(l=>/^[123]$/.test(l)).length;
  const total=parts.reduce((sum,x)=>sum+words(x),0);
  return {n:parts.length,words:total,parts,buttons,spoken,extras,
    core:total-Object.values(extras).reduce((a,b)=>a+b,0),items:parts.length-trade};
}
export function observeLoad() {
  const maxima=[];
  let t=0;
  function measure(get,labels) {
    const m=Math.floor(t++/3600);
    const page=readPage(get,labels);
    const row=maxima[m]??={elements:0,words:0};
    row.elements=Math.max(row.elements,page.n);
    row.words=Math.max(row.words,page.words);
    return page;
  }
  return {maxima,measure};
}
