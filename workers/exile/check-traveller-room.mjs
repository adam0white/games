// Six synthetic admissions to one disposable local room. Inspect the real
// projected state after a reconnect. Never print a request or credential.
import assert from 'node:assert/strict';
import { newLabel } from '../../experiments/exile/frontier/routing.js';
import { wireVersion } from '../../experiments/exile/frontier/protocol.js';
import { randomTraveller } from '../../experiments/exile/frontier/traveller.js';

const {origin,hostname}=new URL(process.argv[2]||'http://127.0.0.1:4564');
assert(['127.0.0.1','localhost'].includes(hostname));
const api=origin+'/exile-api/';
async function admit(op,body,status,cookie){
  const response=await fetch(api+op,{method:'POST',body:JSON.stringify({revision:wireVersion,...body}),
    headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}});
  assert.equal(response.status,status);
  const data=await response.json();
  if(status>=400){
    assert.equal(response.headers.has('Set-Cookie'),false);
    if(status===400)assert.equal(data.error,'Choose a different traveller name.');
    return;
  }
  return {...data,cookie:response.headers.get('Set-Cookie').split(';')[0]};
}
const world=async seat=>{
  const socket=new WebSocket(api.replace(/^http/,'ws')+'play',{
    protocols:[await newLabel(seat.selector)],headers:{Origin:origin,Cookie:seat.cookie}});
  try{
    return await new Promise((resolve,reject)=>{
      AbortSignal.timeout(10000).onabort=()=>reject(Error('Timed out waiting for a fresh world.'));
      socket.onerror=()=>reject(Error('Failed to connect to the room.'));
      socket.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.type==='world')resolve(msg.world);};
    });
  }finally{socket.close();}
};
const fields={seed:4501,difficulty:'hearth'};
await admit('new',{...fields,look:{alias:'N.a.z.i'}},400);
const look=i=>({...randomTraveller(i),alias:i%2?'Alba':'alba'});
const first=await admit('new',{...fields,look:look(1)},201);
const {code}=first;
for(const alias of ['<i>name</i>','Alba 2','\u202ename','Ｈｉｔｌｅｒ',true])
  await admit('enter',{code,look:{alias}},400);
for(let i=2;i<=6;i++)assert.equal((await admit('enter',{code,look:look(i)},200)).id,'p'+i);
await admit('enter',{code,look:look(7)},409);
const back=await admit('enter',{code,look:{alias:'Someone Else'}},200,first.cookie);
assert.equal(back.id,first.id);
const w=await world(back);
for(let i=1;i<=6;i++){
  const p=w.players['p'+i];
  assert.equal(p.title,look(i).alias+(i===1?'':' '+i));
  assert.deepEqual(p.look,look(i));
  if(i>1)assert.equal(p.story.name,undefined);
}
console.log('PASS rejected names consumed no seats, six distinct travellers, collision suffixes and returning seat on wire',wireVersion);
