import { button, esc, icon, key } from './icons.js';
import { itemIcon } from './goods-art.js';
import { clockAt } from './mechanics.js';

// This lesson always runs the same return route on the worker. Check the
// preview against the actual handoff for all three purchases in exile-errand.
export const errandArrival='10:45';

export const chapters=['Meet Mara','Ride to Lambing Hill','Buy barley'];
const symbols=['fire','horse','grain'];
const option=(value,copy,css='',glyph)=>button('ride',copy,{value,css,icon:glyph,size:19});
const good=(k,n,name)=>'<span class="errandGood">'+itemIcon(k)+'<span>'+n+' '+name+'</span></span>';
const barley=n=>good('grain',n,'barley');
const crowns=n=>good('coin',n,'<span class="coinUnit">'+(n===1?'crown':'crowns')+'</span>');
const number=(touch,n)=>touch?'':key(n);

export function rideLink(){
  return option('start','<span>Tutorial<small>Mara’s errand · Separate valley</small></span>'+icon('next',15),'heroBtn rideLink','horse');
}

export function rideMenu({chapter,inGame,fromGuide}){
  return '<div class="errandMenu"><h2 id="rideHeading">Mara’s errand</h2>'+
    '<p class="small">Replay a chapter. Your save stays separate.</p>'+
    chapters.map((label,i)=>option('chapter'+i,'<span>'+label+'</span>'+icon('next',15),
      'heroBtn'+(i===chapter?' currentLesson':''),symbols[i])).join('')+
    '<div class="errandFooter">'+option('exit',inGame||fromGuide?'Back to guide':'Back to title','faint')+
    option('resume','Resume','mainBtn','go')+'</div></div>';
}

export function fieldCue(stage,{touch,following,stuck,offCourse}){
  const move=touch?'Push stick up':'Hold '+key('W');
  switch(stage){
    case 'walk':return (stuck||offCourse)&&!following?
      {name:'Mara',action:'orient',label:'Face Mara',key:'R',icon:'compass'}:
      {name:'Mara',hint:move};
    case 'talk':return {name:'Mara',action:'talk',label:'Talk to Mara',key:'E',icon:'talk'};
    case 'call':return {name:'Your horse',action:'whistle',label:'Call horse',key:'H',icon:'horse'};
    case 'coming':return {name:'Your horse',hint:'Horse called'};
    case 'mount':return {name:'Your horse',action:'mount',label:'Mount',key:'G',icon:'horse'};
    case 'face':case 'ride':return following?{name:'Lambing Hill',hint:move}:
      {name:'Lambing Hill',action:'orient',label:'Face road',key:'R',icon:'compass'};
    case 'market':return {name:'Oda',action:'arrive',label:'Talk to Oda',key:'E',icon:'talk'};
    case 'homeward':return following?{name:'Greywood',hint:move}:
      {name:'Greywood',action:'orient',label:'Face camp',key:'R',icon:'compass'};
    case 'handoff':return {name:'Mara',action:'deliver',label:'Give '+barley(4),key:'E',icon:'talk'};
  }
}

export function fieldBar(cue,touch){
  const action=cue.action?option(cue.action,(touch?'':key(cue.key))+'<span>'+cue.label+'</span>','errandAct mainBtn',touch?cue.icon:null):'';
  return '<div class="errandPrompt"><span class="srShelf">'+esc(cue.name)+'</span>'+(cue.hint?'<strong>'+cue.hint+'</strong>':'')+action+'</div>';
}
const pocket=m=>option('pack','<b>Pack</b>'+barley(m.carried)+crowns(m.coins)+icon('next',15),'errandPocket','pack');

function shelf(m){
  const cells=(n,k,missing=0)=>'<div class="stockGroup">'+
    '<div class="stockRow">'+Array.from({length:n},(_,i)=>'<i'+(i>=n-missing?' class="short"':'')+'></i>').join('')+
    '</div><span>'+k+' · '+n+'</span></div>';
  return '<div class="errandShelf"><div>'+barley(m.stock)+' left · <b>'+(m.short?'1 short':'Just enough')+'</b></div>'+
    '<div class="stockStrip" aria-hidden="true">'+cells(6,'Kitchen')+cells(2,'Lev')+cells(2,'Dena',m.short)+'</div>'+
    '<span class="srShelf">Six for the kitchen. Lev and Dena need two each.</span></div>';
}

function outcome(m,previous){
  const line=(name,k,n,label)=>'<span><b>'+name+'</b>'+good(k,n,label)+'</span>';
  const was=(item,n,label)=>'<span class="errandGood">'+itemIcon(item)+n+'<span class="srShelf"> '+label+'</span></span>';
  const changed=previous&&(previous.coins!==m.coins||previous.rope!==m.rope||previous.carried!==m.carried);
  const compared=changed?'<p class="otherRun">Last try '+was('grain',previous.carried,'barley')+
    was('coin',previous.coins,previous.coins===1?'crown':'crowns')+was('rope',previous.rope,'rope')+'</p>':'';
  const report='<span class="errandOutput">'+line('Lev','bread',m.bread,'flatbread')+
    line('Dena','rope',m.rope,'rope')+'</span>';
  return option('outlook','<span class="srShelf">Journal · Shift news</span>'+report+icon('next',15),'errandReport')+
    pocket(m)+compared;
}

function answer(touch,id,label,n,primary=false){
  return option(id,number(touch,n)+'<span>'+label+'</span>',primary?'mainBtn':'');
}
export function stallChoices(stage,m,touch){
  if(stage==='offer'){
    const buy=(id,n,price,i)=>answer(touch,id,'Buy '+barley(n)+' · '+crowns(price),i);
    return buy('four',4,m.price4,1)+buy('five',5,m.price5,2);
  }
  if(stage==='choice')return answer(touch,'sell','Sell 1 back · +'+crowns(m.sellPrice),1)+
    answer(touch,'keep','Keep all five',2);
  return '';
}

// Dialogue is written for the people in this practice. Receipts, quantities,
// shortages and what the two workers actually made come from their own shift.
export function ridePanel({stage,m,touch,previous,inGame,hasSave,chapter}){
  let eyebrow='Mara',line='',body='',buttons='';
  const replay=option('chapter2','Replay market','','grain');
  if(stage==='mara'){
    line='Easy, girl… There. Will you fetch me four sacks of barley from Oda? Keep the change.';
    body='<div class="errandGift">'+crowns(m.coins)+'</div>';
    buttons=answer(touch,'accept','I’ll ride to Lambing Hill',1,true);
  }else if(stage==='lost'&&m?.stage==='result'){
    eyebrow='Greywood · Arrive '+errandArrival;
    line='You still have the barley.';
    buttons=option('return','Retry the ride','mainBtn','horse')+option('direct','Skip ride');
  }else if(stage==='lost'||stage==='blocked'||stage==='error'){
    eyebrow='Practice';
    line=stage==='error'?'The practice valley couldn’t open.':stage==='blocked'?'Your horse can’t reach you.':'You’ve left the practice route.';
    buttons=option('chapter'+chapter,'Retry','mainBtn')+option('exit','Leave');
  }else if(stage==='home'){
    eyebrow='Tutorial complete';
    line=m.fed?'And now he’s looking for a sixth.':m.missed?'Your horse stayed by the fire. You kept the barley.':
      m.carried?'Your horse can smell that fifth sack.':
      m.sold?'You saved Dena’s shift too, did you?':'My mare heard you before I did.';
    body='<div class="errandGift delivery"><span>Gave Mara '+barley(m.delivered)+'</span>'+
      (m.fed?'<span>Horse '+barley(m.fed)+'</span>':'')+'<span>'+crowns(m.coins)+' left</span></div>';
    const horse=m.carried&&!m.missed?option('pack','Feed horse','errandFeed','pack'):'';
    const back=inGame?'Return to game':hasSave?'Back to title':'Begin your exile';
    buttons=option('finish',back,'mainBtn','go')+horse+replay;
  }else{
    eyebrow='Oda · Lambing Hill';
    if(stage==='offer'){
      line='Four for Mara. Want a fifth for your horse? That comes out of your change. Lev needs grain for bread, Dena needs straw for rope, and the kitchen needs barley too.';
      body='<div class="errandOffer">'+crowns(m.coins)+'<span>·</span>'+barley(m.stock)+' at the stall</div>';
      buttons=stallChoices(stage,m,touch);
    }else if(stage==='choice'){
      eyebrow='Oda · Breakfast';
      line='I took a sack for porridge. Six are for the kitchen. Lev needs grain from two sacks for bread. Dena needs straw from two for rope. If you keep the fifth, Dena will be short. Will you sell one back?';
      body=shelf(m);
      buttons=stallChoices(stage,m,touch);
    }else if(stage==='result'){
      eyebrow='Back to Mara';
      line=!m.rope?'One sack short. Dena ran out of straw.':
        m.sold?'Dena made rope with straw from the sack you sold back.':
          'Oda took one for breakfast. Dena still had straw for rope.';
      body=outcome(m,previous);
      buttons=option('direct','Skip ride','mainBtn','go')+option('return','Ride to Mara','','horse')+replay;
    }
  }
  if(m?.scene&&['mara','offer','choice','result','home'].includes(stage)){
    eyebrow+=' · '+clockAt(m.scene,m.scene.tick);
    if(stage==='result')eyebrow+=' → '+errandArrival;
  }
  const spoken=['mara','offer','choice'].includes(stage)||stage==='home'&&!m.missed;
  return {line:spoken?line:'',html:'<article class="errandCard"><h2 class="kicker" id="rideHeading">'+eyebrow+'</h2>'+
    '<p class="'+(spoken?'speech':'rideNarrative')+'">'+esc(line)+'</p>'+body+'<div class="errandAnswers">'+buttons+'</div></article>'};
}
