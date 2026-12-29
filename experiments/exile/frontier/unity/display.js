import {createBridge} from './bridge.js';
import {files} from './assets.js';

// A choice of renderer never changes the host, seat or save. The small
// renderer shows the first frame and remains usable throughout a download.
export function preferUnity({choice,quality,wasm,cpus,memory,connection,portal}){
  if(choice==='three'||!wasm||portal)return false;
  if(choice==='unity')return true;
  if(quality==='light'||cpus&&cpus<6||memory&&memory<6)return false;
  return !connection?.saveData&&!/^(slow-2g|2g|3g)$/.test(connection?.effectiveType);
}

// An unknown mobile memory budget starts light. Standard and High are
// still available from Options on browsers that hide these estimates.
export function autoQuality(touch,cpus,memory){
  if(cpus&&cpus<5||memory&&memory<4)return 'light';
  if(touch&&!(cpus>=6&&memory>=6))return 'light';
  return 'full';
}

// Keep the deadline on its own clock. Adding 33⅓ms to a rounded rAF
// timestamp can skip the next eligible refresh at 60 Hz. Animate by the
// actual gap between drawings, and discard missed frames after a stall.
export function frameTimer(){
  let last=null,due=0,period=0;
  return {
    reset(){last=null;},
    next(now,dt,interval){
      const steady=interval>0&&last!==null&&period===interval;
      if(steady&&now+.5<due)return null;
      const elapsed=steady?(now-last)*.001:dt;
      due=(steady&&now-due<interval/2?due:now)+interval;
      last=now;period=interval;
      return Math.min(.105,elapsed);
    }
  };
}

// Use visible animation frames, independent of the menu paint rate.
// A single shader compilation or a tab returning from sleep is inconclusive.
export function displayPace(){
  let quick=0,slow=0;
  return seconds=>{
    if(!seconds){quick=slow=0;return;}
    quick=seconds<.085?quick+1:0;
    slow=seconds>.11?slow+1:Math.max(0,slow-2);
    if(quick===4)return 'ready';
    if(slow>=8){slow=0;return 'slow';}
  };
}

let runtime=null,failed=false;
// A title-screen failure still applies after the household changes scene.
// Keep only the fact of failure, never an exception or a device attribute.
export const unityFailed=()=>failed;
export function stopUnity(){runtime?.stop();}
function allowed(quality,choice){
  return preferUnity({choice,quality,wasm:typeof WebAssembly==='object',cpus:navigator.hardwareConcurrency,
    memory:navigator.deviceMemory,connection:navigator.connection,portal:window.PORTAL});
}
export function unityView(surface,T,quality,choice){
  if(!allowed(quality,choice))return null;
  runtime??=launch(surface);
  return runtime.connect(T,choice==='unity');
}

function startLoader(){
  const base=new URL('./Alder/',document.baseURI);
  const path=file=>new URL('Alder.'+file,base).href;
  const script=document.createElement('script');
  return new Promise((resolve,reject)=>{
    script.onload=()=>resolve(path);
    script.onerror=()=>reject(Error('The Unity player could not download.'));
    script.integrity=files['loader.js'];
    script.src=path('loader.js');script.async=true;
    document.head.append(script);
  });
}

function launch(surface){
  const canvas=document.createElement('canvas');
  canvas.id='alderCanvas';
  canvas.tabIndex=-1;
  canvas.setAttribute('aria-hidden','true');
  canvas.width=canvas.height=2;
  surface.after(canvas);
  let current,instance,pending,stopped=false,ready=false,timeout;
  // Unity's generated loader can keep booting after a missing data file or
  // wasm download. Check the complete set first, then give it local URLs.
  const loading=new AbortController(),urls=new Set();
  const retire=()=>{
    loading.abort();
    for(const url of urls)URL.revokeObjectURL(url);
    urls.clear();
  };
  async function part(path,name){
    const {signal}=loading;
    // WebKit reports a failed fetch-integrity check as a page error even
    // when the fetch rejection is caught. In secure contexts check the
    // response bytes here so a stale player stays a recoverable failure.
    const verify=globalThis.crypto?.subtle;
    const response=await fetch(path(name),{signal,integrity:verify?'':files[name],mode:'same-origin'});
    if(!response.ok)throw Error('Missing player file: '+name);
    const bytes=await response.arrayBuffer();
    if(verify){
      const hash=new Uint8Array(await verify.digest('SHA-256',bytes));
      if(!files[name].split(' ').includes('sha256-'+btoa(String.fromCharCode(...hash))))
        throw Error('Unexpected player file: '+name);
    }
    let data=new Blob([bytes]);
    const head=new Uint8Array(bytes,0,2);
    // Use native decompression when present. The loader can still unpack
    // the original gzip stream on a browser without DecompressionStream.
    if(head[0]===31&&head[1]===139&&typeof DecompressionStream!=='undefined')
      data=await new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    signal.throwIfAborted();
    const url=URL.createObjectURL(data);
    urls.add(url);
    return url;
  }
  // No Unity frame is due while a page is hidden. Forget the time of a
  // queued draw so returning to it cannot trigger the GPU watchdog.
  const visibility=()=>{
    if(current){
      current.dirty=false;current.waitSince=null;current.shown=0;current.slow=0;
    }
  };
  document.addEventListener('visibilitychange',visibility);
  const quit=player=>{try{player?.Quit?.()?.catch(()=>{});}catch{}};
  // The view retains its diagnostic handle when falling back. Drop the
  // bridge's caches and any outstanding photo with the failed player.
  const release=s=>{
    s.active=s.dirty=false;
    s.bridge=s.scene=s.camera=s.capture=null;
  };
  const fail=why=>{
    if(stopped)return;
    stopped=true;failed=!!why;
    retire();
    clearTimeout(timeout);
    document.removeEventListener('visibilitychange',visibility);
    if(current){release(current);current.reason=String(why).slice(0,180);}
    canvas.style.visibility='hidden';
    canvas.alder=null;current=null;
    if(why)console.warn('Exile is using Three.js.',why);
    // Let the current frame leave the Unity call stack before quitting.
    setTimeout(()=>{
      canvas.remove();
      quit(instance);instance=null;
    },0);
  };
  const expired=()=>fail('The player took too long to start.');
  const deadline=performance.now()+60000;
  timeout=setTimeout(expired,60000);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('Graphics context lost.');});
  canvas.alder={
    take(){
      if(stopped||!current?.dirty||document.hidden)return null;
      const s=current;
      s.dirty=false;
      s.sent=performance.now();
      return s.bridge.frame(s.scene,s.camera,s.display,s.quality);
    },
    displayed(sequence){
      const s=current;
      if(stopped||!s)return;
      s.waitSince=null;
      s.frames=sequence;
      const now=performance.now();
      // GPU work can finish after Unity submits the frame. Count the
      // displayed interval as well as CPU cost, only during live motion.
      const ms=Math.max(now-s.sent,s.live&&s.shown?now-s.shown:0);
      if(document.hidden||!s.live)s.slow=0;
      else if(s.frames>12&&ms>70)s.slow++;
      else if(ms<=44)s.slow=Math.max(0,s.slow-1);
      if(!s.explicit&&s.slow>=24){fail('Slow rendering.');return;}
      s.shown=now;
      if(!s.active){
        s.active=true;
        canvas.style.visibility='visible';
      }
      if(s.capture){
        const shot=s.capture;s.capture=null;
        // URP invokes the camera callback before it submits the final
        // command buffer. Copy the canvas after Unity returns to JS and
        // before the browser discards its WebGL back buffer.
        queueMicrotask(()=>{if(current===s&&!stopped)shot(canvas);});
      }
    },
    error:fail
  };
  // Keep the remaining startup budget while waiting for a visible frame.
  // A connection or quality change can overtake the small loader.
  startLoader().then(path=>{
    if(stopped)return;
    clearTimeout(timeout);
    pending={path,ms:Math.max(0,deadline-performance.now())};
  }).catch(fail);
  async function startPlayer(path){
    const [dataUrl,frameworkUrl,codeUrl]=await Promise.all([
      part(path,'data.unityweb'),part(path,'framework.js.unityweb'),part(path,'wasm.unityweb')
    ]);
    if(stopped)return;
    return window.createUnityInstance(canvas,{
      dataUrl,frameworkUrl,codeUrl,
      streamingAssetsUrl:'./Alder/StreamingAssets',companyName:'Pocket Picnic',productName:'Exile',productVersion:'2.0.0',
      matchWebGLToCanvasSize:false,autoSyncPersistentDataPath:false,
      showBanner:(message,type)=>{if(type==='error')fail(message);},
    }).then(player=>{
      clearTimeout(timeout);
      if(stopped){quit(player);return;}
      instance=player;ready=true;
    });
  }
  return {stop:()=>fail(),connect(T,explicit){
    if(stopped)return null;
    const display={domElement:canvas,shadowMap:{enabled:true},
      getDrawingBufferSize:target=>target.set(canvas.width,canvas.height)};
    const s=current={bridge:createBridge(T),display,active:false,dirty:false,explicit,shown:0,sent:0,frames:0,slow:0};
    canvas.style.visibility='hidden';
    return {
      reconsider(){s.held=false;},
      get active(){return s.active;},
      get frames(){return s.frames;},
      get reason(){return s.reason;},
      resize(width,height){
        if(stopped)return;
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
      },
      submit(scene,camera,quality,shadows,live){
        if(s!==current||stopped)return false;
        if(!ready){
          if(pending&&!s.held&&!document.hidden){
            s.held=!allowed(quality,explicit?'unity':'auto');
            if(!s.held){
              timeout=setTimeout(expired,pending.ms);
              startPlayer(pending.path).catch(fail).finally(retire);
              pending=null;
            }
          }
          return false;
        }
        if(live!==s.live){s.shown=0;s.live=live;}
        // Taking another packet is not proof of a rendered frame.
        if(s.waitSince==null)s.waitSince=performance.now();
        else if(performance.now()-s.waitSince>4500){fail('No render update.');return false;}
        display.shadowMap.enabled=shadows;
        s.scene=scene;s.camera=camera;s.quality=quality;s.dirty=true;
        return s.active;
      },
      capture(callback){if(s===current)s.capture=callback;},
      dispose(){
        if(current!==s)return;
        release(s);current=null;
        canvas.style.visibility='hidden';
      }
    };
  }};
}
