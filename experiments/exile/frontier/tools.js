// The authority and the field prompt read the same equipped, unbroken tool.
// A recipe link can open Craft but can never spend supplies.
import { learningRules } from './rules.js';
import { equipped, itemSpec, skill } from './progress.js';
import { benefits } from './story/index.js';
import { depth } from './valley.js';

export const afloat=(w,p)=>p.swimming||depth(w,p.x,p.z)>.84;
const toolKind=key=>key==='wood'?'axe':key==='stone'||key==='iron'?'pick':null;
export function fieldWork(w,p,key){
  const kind=toolKind(key);
  if(!kind||!learningRules(w))return null;
  const item=equipped(p,'hand'),fast=!!item&&itemSpec(item).kind===kind;
  if(key==='iron'&&!fast)return {blocked:true};
  const rough=fast&&itemSpec(item).rough;
  const iron=key==='iron',wood=key==='wood';
  const base=!fast?1:rough?(iron?2:4):iron?4:5;
  const amount=base+Number(!wood&&skill(p,'mason'))+benefits(p.story).harvest;
  const seconds=!fast?1.25:rough?(iron?1.25:.95):.54;
  const verb=!fast?'Collect':wood?'Cut':iron?'Mine':'Quarry';
  const label=verb+' '+amount+' '+(wood?'timber':key);
  return {fast,seconds,amount,label};
}

export function toolPrompt(w,p,key){
  const kind=toolKind(key);
  if(!kind||!learningRules(w))return null;
  const inHand=equipped(p,'hand');
  if(inHand&&itemSpec(inHand).kind===kind)return null;
  let tool;
  for(const item of p.gear){
    if(!item.wear||itemSpec(item).kind!==kind)continue;
    tool=item;
    if(!itemSpec(item).rough)break;
  }
  if(tool)return {kind:'equip',id:tool.id,method:'ready',label:'Equip '+itemSpec(tool).name.toLowerCase()};
  return kind==='axe'?{kind:'page',page:'craft',id:'axe',label:'Hewing axe recipe'}:
    {kind:'page',page:'craft',id:'stonePick',label:'Stone pick recipe'};
}
