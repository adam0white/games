import { floorPlan, hitBox, actionRow } from './auditorium.js';

// Only this module positions the host, so the 2D scene, WebGL scene,
// modal sheet and the Node bounds check all use the same rectangles.
export function arrangeFloor(get,open,era) {
  const root=get('theatre');
  const stage=get('stage');
  const css=globalThis.getComputedStyle?.(root);
  const w=css?root.clientWidth:stage.clientWidth;
  const h=css?root.clientHeight:stage.clientHeight;
  const inset=(name,min)=>Math.max(min,parseFloat(css?.getPropertyValue('padding-'+name))||0);
  const top=inset('top',8), bottom=inset('bottom',8), side=Math.max(inset('left',6),inset('right',6));
  const plan=floorPlan(w,h,open,top,bottom,side,era,get('marks').children.length||2);
  get('marks').style.setProperty('--cols',plan.cols);
  function place(id,box) {
    const {x,y,w,h}=box;
    const el=get(id);
    for(const [key,n] of Object.entries({x,y,w,h})) el.style.setProperty('--floor-'+key,n+'px');
  }
  for(const id of ['travel','ledger','climb','stage','settings','saved','playNext','landmark','places','leftWing','rightWing']) place(id,plan[id]);
  place('neighbour',plan.stage);
  get('house').style.setProperty('--rooms-top',plan.travel.y+plan.travel.h+3+'px');
  const primary=plan.playNext;
  Object.assign(plan,actionRow(plan,!get('moonTale').hidden,!get('tryPart').hidden));
  if(get('playNext').hidden)plan.tryPart=plan.playNext=primary;
  for(const id of ['moonTale','tryPart','playNext'])place(id,plan[id]);
  for(const id of ['wicks','cloth','seats']) {
    place(id,hitBox(plan,id));
  }
  place('rooms',plan.room);
  for(const id of ['sale','banner','flourish','bravo','alert','discovery','earlyReturn']) place(id,plan.notice);
  return plan;
}
export function anchorShop(get,plan,item) {
  const width=plan.room.w, x=plan[item].x+plan[item].w/2;
  const left=Math.max(plan.room.x,Math.min(x-width/2,plan.room.x+plan.room.w-width));
  for(const [key,n] of Object.entries({...plan.room,x:left,w:width,anchor:x-left}))
    get('pocket').style.setProperty('--floor-'+key,n+'px');
}
