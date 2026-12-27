// Metres in the bridge's own frame. The pier spacing changes as part of
// the repair. Both the carpentry and the downstream wakes use these rows.
export function pierRows(length,broken){
  const half=length*.5,gap=broken?half*.39:0,span=half-gap;
  const count=Math.max(1,Math.round(span/2.795));
  return {half,gap,span,count,spacing:span/count,rail:1.49};
}
