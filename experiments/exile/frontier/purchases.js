// Player offers set the widest bounds, from 20 goods for one crown to
// one good for 100 crowns. A weighted average stays inside those bounds.
export function validPurchase({units,crowns}){
  return Number.isSafeInteger(units)&&units>0&&Number.isSafeInteger(crowns)&&crowns>0&&
    units<=20*crowns&&crowns<=100*units;
}

// One private total per good, across days and generations. Older households
// start recording at their next purchase. Never infer a price from stock.
export function recordPurchase(p,key,units,crowns){
  const previous=p.purchases?.[key];
  const total={units:units+(previous?.units??0),crowns:crowns+(previous?.crowns??0)};
  if(!validPurchase(total))return false;
  (p.purchases??={})[key]=total;
  return true;
}
