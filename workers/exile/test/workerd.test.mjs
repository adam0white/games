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
test('SQLite retains both sides of the trade through an unclean room restart',{timeout:175000},async t=>{
  const port=await unusedPort(),origin='http://127.0.0.1:'+port;
  const store=await mkdtemp(join(tmpdir(),'exile-workerd-'));
  let child;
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
  async function start(){
    child=spawn('pnpm',['exec','wrangler','dev','--local','--config','workers/exile/wrangler.jsonc',
      '--port',String(port),'--ip','127.0.0.1','--persist-to',store],{
      cwd:new URL('../../../',import.meta.url),detached:true,stdio:['ignore','pipe','pipe'],
      env:{...process.env,WRANGLER_SEND_METRICS:'false'},
    });
    let log='';
    for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{log=(log+b).slice(-2000);});
    await once(child,'spawn');
    for(let n=0;n<195&&child.exitCode===null&&child.signalCode===null;n++){
      let res;
      try{res=await fetch(origin+'/exile-api/status',{signal:AbortSignal.timeout(1300)});}catch{}
      if(res?.ok){
        const status=await res.json();
        assert.equal(status.game,'exile');assert.equal(status.revision,wireVersion);
        return;
      }
      await delay(200);
    }
    throw Error('The disposable local Exile Worker did not start. '+log);
  }
  await start();
  const sail=process.env.EXILE_SAIL==='1';
  await checkRooms(origin,{sail,party:!sail,restart:async()=>{await stop();await start();}});
});
