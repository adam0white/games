import { itemIcon } from './goods-art.js';
import { esc } from './icons.js';
import { marketName } from './price-book.js';

// Compare the next unit with the same household average shown in the pack.
// Round first so a quote equal to the displayed average never gets a cue.
const price=new Intl.NumberFormat('en',{maximumFractionDigits:2});
const each=({crowns,units})=>price.format(crowns/units);

export function averagePaid(record){
  const n=each(record);
  return n+(n==='1'?' crown':' crowns')+' each';
}

export function paidLine(record,gap){
  if(gap?.source){
    const {source,side}=gap,n=source[side];
    const amount='<span role="img" aria-label="'+n+(n===1?' crown':' crowns')+'">'+itemIcon('coin')+n+'</span>';
    const label=side==='buy'?'Buy price':'Sell price';
    return '<span class="paidAverage seenAt"><span>'+label+' · Seen '+amount+' at '+esc(marketName(source.site))+'</span> · Day '+source.day+'</span>';
  }
  const amount=record?'<span role="img" aria-label="'+averagePaid(record)+'">'+itemIcon('coin')+each(record)+' each</span>':'No record yet';
  return '<span class="paidAverage">Your average paid · '+amount+'</span>';
}

export function seenComparison(history,key,site,q,bag){
  const seen=history?.get(key);
  if(!seen)return null;
  let ask,bid;
  for(const old of seen.values()){
    if(old.site===site)continue;
    if(old.buy&&(!ask||old.buy<ask.buy))ask=old;
    if(old.sell&&(!bid||old.sell>bid.sell))bid=old;
  }
  const less=ask&&q.stock>0&&(!bag||bag.coin>=q.buy)?ask.buy-q.buy:0;
  const more=bid&&(q.bidding??q.coin>=q.sell)&&(!bag||bag[key]>0)?q.sell-bid.sell:0;
  if(less>0&&less>=more)return {side:'buy',difference:less,direction:'below',source:ask};
  if(more>0)return {side:'sell',difference:more,direction:'above',source:bid};
  return null;
}

export function paidComparison(record,{buy,sell,stock,coin,bidding=coin>=sell}){
  if(!record)return null;
  const average=Number(each(record));
  if(stock>0&&buy<average)return {side:'buy',difference:price.format(average-buy),direction:'below'};
  if(bidding&&sell>average)return {side:'sell',difference:price.format(sell-average),direction:'above'};
  return null;
}
