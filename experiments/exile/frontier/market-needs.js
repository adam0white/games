// Consumption is separate from sales. A winter fire, a departing boat and
// the watch's practice all remove goods, including on days nobody trades.
const uses={
  camp:['wood','cookfires',2],crossing:['fish','drying racks',2],
  mill:['grain','bread ovens',1],mine:['iron','pit props and chains',2],
  fort:['arrow','watch practice',2],keep:['glass','outgoing cargo',2],
  hill:['wool','weavers',2],marsh:['herb','clinic',2],harbour:['wood','shipwrights',2]
};
export function householdDemand(w,site,supply){
  const stock=w.market[site];
  const [key,purpose,base]=uses[site];
  // Local hands harvest even on a day the named worker is collecting
  // supplies. The craftsman's own output is accounted for in planWork.
  const winter=w.season==='winter';
  for(const product of supply){
    if(product==='coin'||stock[product]>=48)continue;
    const gathered=product===key?Number(!winter||stock[product]<5):winter?1:3;
    stock[product]=Math.min(48,stock[product]+gathered);
  }
  const food=['grain','bread','fish','meal'].find(k=>stock[k]>0);
  if(food)stock[food]--;
  const heat=winter&&['wood','wool','grain'].includes(key)?1:0;
  const upkeep=Number(w.built.bridge>0&&site!=='harbour'&&(w.day%2===0||w.built.house>0));
  const wanted=base+heat+upkeep;
  const used=Math.min(wanted,stock[key]);
  stock[key]-=used;
  w.consumption[site]={key,purpose,wanted,used,food:food??null};
}
export function validConsumption(w,sites){
  const rows=w.consumption;
  if(!rows||typeof rows!=='object'||Array.isArray(rows))return false;
  const keys=Object.keys(rows);
  return (w.day===1&&!keys.length||keys.length===sites.length)&&keys.every(site=>{
    if(!sites.includes(site))return false;
    const q=rows[site],[key,purpose]=uses[site];
    return q?.key===key&&q.purpose===purpose&&Number.isSafeInteger(q.used)&&q.used>=0&&
      Number.isSafeInteger(q.wanted)&&q.wanted>=q.used&&q.wanted>0&&q.wanted<=4&&
      [null,'grain','bread','fish','meal'].includes(q.food);
  });
}
