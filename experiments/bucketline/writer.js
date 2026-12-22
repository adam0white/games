const name='bucketline:writer';

// The request lasts for the whole visit. Startup waits only for the grant
// decision. A late release from an earlier grant cannot revoke a new one.
// `alone` is for the scripted run: it never saves, so it never takes play from a person's tab.
export function writer(changed,host=window,alone=false) {
  const locks=host.navigator?.locks;
  let cancel, active=false;
  function claim(steal=false) {
    cancel?.(); // an earlier grant still waiting must let go first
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
      // Without Web Locks there is no atomic grant: play as before, one tab trusted.
      if (alone || !locks?.request) return grant();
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
  return {claim,exclusive:!alone && !!locks?.request,get active(){ return active; }};
}
