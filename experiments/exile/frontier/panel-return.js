// Reading history belongs to this open menu. Keep the source selection
// and its scroll position. Always rebuild costs and actions from live state.
const views={
  pause:[], journal:['detail'], outlook:[], history:['resident','person'],
  family:['resident','person'], pack:['category','item'], gear:['category','item','listTop'],
  craft:['category','item','listTop'], skills:['detail'], tech:['detail'], workshops:['trade'], mill:['gate'],
  market:['category','good'], prices:['good'], map:['layer','good','metric','selected'],
  camp:['detail'],trials:['detail'],options:['optionGroup'],help:[],party:[],
};

export function trail(panel,destination,host,link,reading){
  const section=link?.dataset.do==='readSection';
  if(!panel||(!section&&panel.page===destination)||!Object.hasOwn(views,panel.page)||
    !Object.hasOwn(views,destination)||!link?.closest('#panel .scroll,#panel #survivalWarning'))return;
  const page=panel.page,fields={};
  if(panel.section)fields.section=panel.section;
  for(const key of views[page]){
    const v=panel[key];
    if(typeof v==='string'||Number.isFinite(v))fields[key]=v;
  }
  if(page==='pack'){
    fields.item=host.querySelector('.supplies [data-do=item][aria-pressed=true]')?.dataset.value||fields.item;
    if(panel.serving?.key===fields.item&&Number.isSafeInteger(panel.serving?.amount))
      fields.serving={key:fields.item,amount:panel.serving.amount};
  }
  // Hold no DOM nodes, input values or callback into the old world.
  const {do:id,value}=link.dataset;
  const entry={page,fields,place:reading(host),id,value};
  const previous=panel.previous||[],old=section?-1:previous.findIndex(q=>q.page===destination);
  return old<0?[...previous.slice(-3),entry]:previous.slice(0,old);
}

export function returnTo(panel,host){
  const entries=panel?.previous,last=entries?.at(-1);
  if(!last)return;
  const {page,fields,place,id,value}=last;
  const focus=()=>{
    const match=[...host.querySelectorAll('.scroll button[data-do]:enabled')].filter(b=>
      b.dataset.do===id&&b.dataset.value===value&&b.getClientRects().length);
    return match.length===1?match[0]:null;
  };
  return {page,options:{...fields,returnPlace:{...place,focus},previous:entries.slice(0,-1)}};
}
