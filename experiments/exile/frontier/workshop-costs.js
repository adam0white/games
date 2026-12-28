// Personal supplies are bought at a real stop, after the sale. A workshop
// uses one item immediately. Each craft has its own order of preference.
import { quote } from './economy.js';
import { GOODS } from './progress.js';
import { noteMarket } from './story/inquest.js';

const jobs={
  joiner:{wood:'replace a saw handle',iron:'set a new hinge pin',rope:'bind my frame'},
  tailor:{wool:'patch my coat',herb:'dye a lining',iron:'replace a needle'},
  smith:{coal:'heat my forge',iron:'mend my tongs',stone:'dress the grindstone'},
  sailor:{rope:'splice a line',wool:'patch a sail',coal:'heat the pitch'},
  cobbler:{wool:'line my boots',wood:'carve a new last',salve:'soften the leather'},
  bowyer:{wood:'cut a bow stave',rope:'twist a string',iron:'replace a drawknife blade'}
};
const interval=3;
export const repairWork=(trade,key)=>jobs[trade][key];

export function repairWorkshop(w,c,reserve){
  const r=c.receipt;
  if(!r.units||c.trips%interval||c.coin<=reserve)return;
  const stall=w.market[c.site];
  for(const key of Object.keys(jobs[c.trade])){
    // Leave four full loads for other buyers. Never buy right back out
    // of the very lot just sold, even at a different price.
    if(key===r.key||stall[key]<=12)continue;
    const price=quote(w,null,c.site,key).buy;
    if(c.coin-price<reserve||!Number.isSafeInteger(stall.coin+price))continue;
    c.coin-=price;stall.coin+=price;stall[key]--;
    r.repair={key,price};
    noteMarket(w,c.site,key,-1,'trade');
    break;
  }
}

export function validRepair(w,c,reserve){
  const r=c.receipt,bill=r?.repair;
  if(bill===undefined)return true;
  return !!bill&&r.units>0&&!!r.lodging&&c.trips%interval===0&&
    typeof bill.key==='string'&&Object.hasOwn(jobs[c.trade],bill.key)&&r.key!==bill.key&&
    Number.isSafeInteger(bill.price)&&bill.price>=2&&bill.price<=3*GOODS[bill.key].price&&
    (r.day!==w.day||c.coin>=reserve);
}
