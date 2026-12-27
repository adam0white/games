// The server already has the HttpOnly tickets. This only selects which of
// those rooms to connect. Give each upgrade a fresh label so request headers
// carry neither a stable room reference nor the invitation or seat.
const encode=value=>Array.from(value,b=>b.toString(16).padStart(2,'0')).join('');
async function digest(text){
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
}
const label=async(selector,nonce)=>'valley-'+nonce+'-'+await digest('exile/label/'+nonce+'/'+selector);
export const newLabel=selector=>label(selector,encode(crypto.getRandomValues(new Uint8Array(16))));
export const valleyName=code=>digest('exile/map/'+code);
export async function chooseSeat(header,seats){
  const parts=typeof header==='string'&&/^valley-([0-9a-f]{32})-[0-9a-f]{64}$/.exec(header);
  if(!parts)return null;
  const names=await Promise.all(seats.map(s=>label(s.selector,parts[1])));
  return seats[names.indexOf(header)]||null;
}
