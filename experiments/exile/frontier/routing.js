// The server already has the HttpOnly tickets. This only selects which of
// those rooms to connect. Give each upgrade a fresh label so request headers
// carry neither a stable room reference nor the invitation or seat.
import { wireVersion } from './protocol.js';
const revision='v'+wireVersion+'-';
export const currentLabel=header=>header.startsWith(revision);
const encode=value=>Array.from(value,b=>b.toString(16).padStart(2,'0')).join('');
async function digest(text){
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
}
const label=async(selector,nonce)=>'valley-'+nonce+'-'+await digest('exile/label/'+nonce+'/'+selector);
export const newLabel=async selector=>revision+await label(selector,encode(crypto.getRandomValues(new Uint8Array(16))));
export const valleyName=code=>digest('exile/map/'+code);
export async function chooseSeat(header,seats){
  // Check ownership even for an older page. Its label has no revision.
  if(typeof header==='string')header=header.replace(/^v[0-9]{1,6}-/,'');
  const parts=typeof header==='string'&&/^valley-([0-9a-f]{32})-[0-9a-f]{64}$/.exec(header);
  if(!parts)return null;
  const names=await Promise.all(seats.map(s=>label(s.selector,parts[1])));
  return seats[names.indexOf(header)]||null;
}
