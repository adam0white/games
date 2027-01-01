// Use only a disposable local SQLite store. The restart deliberately interrupts
// an active room, so teardown owns the launcher and all its children.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { wireVersion } from '../../../experiments/exile/frontier/protocol.js';
import { checkRooms } from '../check-room.mjs';

async function unusedPort(){
  const listener=createServer();
  listener.listen(0,'127.0.0.1');
  await once(listener,'listening');
  const {port}=listener.address();
  await new Promise(resolve=>listener.close(resolve));
  return port;
}
const roadNights=Number(process.env.EXILE_ROAD_NIGHTS??(process.env.EXILE_ROAD==='1'?3:0));
assert(Number.isSafeInteger(roadNights)&&roadNights>=0&&roadNights<=1600,'Set zero to 100 game years of nights.');
// Each extra night still has its own acknowledgement deadline in checkRooms.
const timeout=175000+Math.max(0,roadNights-3)*40000;
async function localRoom(t){
  const port=await unusedPort(),origin='http://127.0.0.1:'+port;
  const store=await mkdtemp(join(tmpdir(),'exile-workerd-'));
  let child,reloads=0;
  const events=[];
  let starts=0;
  async function stop(){
    if(!child||child.exitCode!==null||child.signalCode!==null)return;
    const ended=once(child,'exit');
    try{process.kill(-child.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')throw e;}
    await ended;
    await delay(350);
  }
  t.after(async()=>{
    await stop();
    await rm(store,{recursive:true,force:true,maxRetries:3});
  });
  async function start({cwd=new URL('../../../',import.meta.url),revision=wireVersion,assets=false,fallback}={}){
    child=spawn('pnpm',['exec','wrangler','dev','--local','--config','workers/exile/wrangler.jsonc',
      '--port',String(port),'--ip','127.0.0.1','--persist-to',store,...(assets?['--assets','experiments']:[]),
      ...(fallback?['--var','EXILE_NEW_ROOMS:'+fallback]:[])],{
      cwd,detached:true,stdio:['ignore','pipe','pipe'],
      env:{...process.env,WRANGLER_SEND_METRICS:'false'},
    });
    let log='';
    events.push('start '+(++starts));
    for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{
      log=(log+b).slice(-2000);
      if(b.includes('Reloading local server'))reloads++;
      // Preserve only the local method, endpoint and result. Never include
      // a party code, request headers or a body in a test diagnostic.
      for(const [entry] of b.toString().matchAll(/(?:GET|POST) \/exile-api\/[a-z]+ \d{3}/g)){
        events.push(entry);
        if(events.length>24)events.shift();
      }
    });
    await once(child,'spawn');
    for(let n=0;n<195&&child.exitCode===null&&child.signalCode===null;n++){
      let res;
      try{res=await fetch(origin+'/exile-api/status',{signal:AbortSignal.timeout(1300)});}catch{}
      if(res?.ok){
        const status=await res.json();
        assert.equal(status.game,'exile');
        if(revision!==null)assert.equal(status.revision,revision);
        if(revision===wireVersion){
          assert.equal(status.newRoomHF,fallback==='2.2'?'5.1.3':fallback==='2.3'?'5.2.0':'5.3.1');
          assert.equal(status.newRoomRules,fallback?null:24);
          assert.equal(status.newRoomDayLength,fallback==='2.2'?6000:12000);
        }
        return status;
      }
      await delay(200);
    }
    throw Error('The disposable local Exile Worker did not start. '+log);
  }
  return {origin,start,stop,trace:()=>t.diagnostic('Wrangler starts '+starts+', reloads '+reloads+'. '+events.join(', '))};
}
test('SQLite retains both sides of the trade through an unclean room restart',{timeout},async t=>{
  const {origin,start,stop,trace}=await localRoom(t);
  await start();
  const sail=process.env.EXILE_SAIL==='1';
  const restart=async()=>{await stop();await start();};
  try{
    // The combined trip continues with the buyer and seller who woke up.
    // Repeating the opening used 31 join operations in one minute.
    await checkRooms(origin,{sail,roadNights,party:!sail||roadNights>0,restart});
  }catch(error){
    trace();
    throw error;
  }
});

// Optional rehearsal with an actual previous checkout. Use only this
// launcher's fresh local SQLite store and a disposable browser profile.
const prior=process.env.EXILE_UPGRADE_FROM;
test('A saved room crosses an upgrade without changing its household rules',{
  timeout,skip:prior===undefined&&'Set EXILE_UPGRADE_FROM to exercise an older checkout.'
},async t=>{
  assert(prior.trim(),'Set EXILE_UPGRADE_FROM to a previous Games checkout.');
  const {origin,start,stop,trace}=await localRoom(t);
  const {upgrade}=await import('../check-upgrade.mjs');
  try{
    const {revision}=await start({cwd:prior,revision:null,assets:true});
    assert([10,11,12].includes(revision),'Use a 2.1, 2.2 or 2.3 checkout.');
    const fallback=revision===12?'2.3':'2.2';
    await upgrade(origin,async(current=true)=>{
      await stop();
      await start(current?{assets:true,fallback:current==='fallback'?fallback:undefined}:{cwd:prior,revision,assets:true});
    },revision);
  }catch(error){trace();throw error;}
});
