const name='bucketline:writer';

// The request lasts for the whole visit. Startup waits only for the grant
// decision. A late release from an earlier grant cannot revoke a new one.
export function writer(changed,host=window) {
  const locks=host.navigator?.locks;
  let cancel, active=false;
  function claim(steal=false) {
    return new Promise(resolve=>{
      function grant() {
        if (cancel!==lose) return;
        active=true;
        changed(true);
        resolve(true);
      }
      function lose() {
        if (cancel!==lose) return;
        active=false;
        cancel=null;
        release?.();
        changed(false);
        resolve(false);
      }
      cancel=lose;
      let release;
      if (!locks?.request) {
        if (!host.BroadcastChannel) return grant();
        release=broadcast(new host.BroadcastChannel(name),steal,grant,lose);
        return;
      }
      const options=steal ? {steal:true} : {steal:false,ifAvailable:true};
      locks.request(name,{mode:'exclusive',...options},lock=>{
        if (!lock || cancel!==lose) return lose();
        const held=new Promise(done=>{ release=done; });
        lock.released?.then?.(lose,lose);
        // A steal can be granted before the old request rejects. Never steal
        // the save lock. Its owner disables writes before releasing it.
        return locks.request('bucketline:save',{mode:'exclusive'},()=>{
          grant();
          return held;
        });
      }).then(lose,lose);
    });
  }
  host.addEventListener?.('pagehide',()=>cancel?.());
  host.addEventListener?.('pageshow',event=>{ if (event.persisted) claim(); });
  return {claim,exclusive:!!(locks?.request || host.BroadcastChannel),get active(){ return active; }};
}

// BroadcastChannel has no atomic grant. Allow a round trip for an existing
// writer to object. Concurrent candidates rank takeover first, then random id.
function broadcast(channel,steal,grant,lose) {
  const id=Math.random()+Number(steal);
  let active=false;
  const send=type=>channel.postMessage({type,id});
  const timer=setTimeout(()=>{
    active=true;
    send('held');
    grant();
  },100);
  channel.onmessage=({data:other})=>{
    if (other.type==='held') {
      if (!active && !steal || other.id>id) lose();
      else if (active) send('held');
    } else if (active) {
      if (other.type==='take') lose();
      else send('held');
    } else if (other.id>id) lose();
    else send(steal?'take':'probe');
  };
  send(steal?'take':'probe');
  return ()=>{ clearTimeout(timer); channel.close(); };
}
