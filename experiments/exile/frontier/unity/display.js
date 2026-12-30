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

// The title normally paints at 24 Hz (1.25 Hz with reduced motion).
// Allow the valley and shaders to settle, then briefly draw every refresh.
// The visible renderer owns the sample. Never combine two renderers, count
// a Unity submission, or wait on a download before admitting a player.
export function titleProbe(tryHigh=false){
  let source,start,ready,last,frame,burst=false;
  let trial=0,considered=false,slow=0,previous,coldDeadline;
  const gaps=[];
  function reset(){
    trial=0;considered=false;start=source=last=coldDeadline=null;burst=false;gaps.length=0;
  }
  reset();
  return {reset,get high(){return trial>0;},get burst(){return burst;},sample(view,now,drawn=view.renderer?.info.render.frame){
    start??=now;
    const unity=view.engine==='unity'?view.unity:null;
    if(source!==(unity||view)){
      trial=0;source=unity||view;last=null;burst=false;gaps.length=0;
      previous=now;slow=0;
      ready=Math.max(start+1800,now+800);
    }
    const mark=unity?unity.presented:drawn;
    // A cold first draw can consume the entire warm-up and measurement.
    // Allow one sample of the frames after that draw. The Start button's
    // separate deadline never moves. A stalled counter cannot extend either.
    if(!burst&&!coldDeadline&&now>=ready&&now-previous>750&&mark!=null&&mark!==frame){
      coldDeadline=now+3200;
      considered=true;
    }
    if(now>=(coldDeadline??start+4000))return 'keep';
    if(!burst){
      // A slow display may have only three more refreshes before Start.
      // In that case keep the presentation at the warm-up boundary as the
      // baseline. Ignore the title cap, a single long compile or a stale frame.
      const gap=now-previous;
      slow=gap>110&&gap<=500&&mark!=null&&mark!==frame?slow+1:0;
      frame=mark;previous=now;
      if(now<ready)return;
      burst=true;ready=now;
      if(slow>=3||coldDeadline)last=unity?mark:now;
      return;
    }
    if(now<ready)return;
    // In Three the next animation callback witnesses the previous draw.
    // Multipass rendering can advance the frame counter more than once.
    const stamp=unity?unity.presented:drawn!=null&&frame===drawn?0:now;
    frame=drawn;
    if(stamp>ready&&stamp!==last){
      if(last!==null){
        if(stamp<last||stamp-last>750){
          gaps.length=0;
          if(coldDeadline)ready=stamp;
        }else gaps.push(stamp-last);
      }
      last=stamp;
    }
    // A fast Standard scene only earns a trial. Check the actual High
    // frame, including its shader pass. Discard the first presentations
    // while the new materials settle. Never promote across a renderer change.
    if(trial){
      if(now-trial>=850)return 'keep';
      if(now-trial<740)return;
      if(!last||now-last>60||last-ready<530||gaps.length<25)return 'keep';
      return gaps.every(ms=>ms<=50)&&gaps.filter(ms=>ms>25).length<=gaps.length*.1?'high':'keep';
    }
    if(tryHigh&&!considered&&now-ready>=510){
      considered=true;
      if(now-start<2900&&gaps.length>=23&&now-last<=48&&last-ready>=475&&
        gaps.every(ms=>ms<=39)&&gaps.filter(ms=>ms>22).length<=gaps.length*.1){
        trial=now;ready=now+140;last=null;gaps.length=0;
        return;
      }
    }
    // A renderer at four frames per second may never produce the six
    // frames of a normal sample before Start. Require three consecutive
    // long intervals and a live presentation span, never a stale loader.
    if(gaps.length>=3&&last-ready>=900&&now-last<=350&&gaps.every(ms=>ms>110))return 0;
    if(now-ready<1150)return;
    if(gaps.length<5||now-last>350||last-ready<900){
      if(now-ready<1750)return;
      return 'keep';
    }
    gaps.sort((a,b)=>a-b);
    const median=gaps[Math.floor(gaps.length/2)];
    if(median>105)return 0;
    if(median>74)return 1;
    if(median>58)return 3;
    if(median>46)return 4;
    if(median>39)return 5;
    return gaps.filter(ms=>ms>58).length>=Math.max(3,gaps.length*.12)?6:'keep';
  }};
}

export const resolutions=[65,70,75,80,85,90,95,100];
export function autoDetail(base){
  const top=resolutions.length-1;
  let level=top,retry=0,raised=-Infinity,high=false;
  return {
    get picture(){
      const light=base==='light'||level<=2;
      return {quality:light?'light':high?'high':'full',scale:resolutions[level]/100,
        distant:!light&&level>=5,dynamic:!light&&level>=6};
    },
    // A failed attempt to restore detail needs a longer run at the
    // sustainable setting before another attempt.
    change(step,now){
      if(step==='high'){
        if(base==='light'||high||level!==top)return false;
        high=true;
      }else if(step==='standard'){
        if(!high)return false;
        high=false;
      }else if(step==='recover'){
        if(level===top||now<retry)return false;
        level++;raised=now;
      }else{
        const next=step==='reduce'?level-1:step==='slow'?Math.max(0,level-3):step;
        if(!Number.isInteger(next)||next<0||next>=level)return false;
        if(step==='reduce'&&high){high=false;return true;}
        high=false;level=next;
        retry=Math.max(retry,now+(now-raised<9000?30000:8000));
      }
      return true;
    }
  };
}

// Keep the deadline on its own clock. Adding 33⅓ms to a rounded rAF
// timestamp can skip the next eligible refresh at 60 Hz. Animate by the
// actual gap between drawings, and discard missed frames after a stall.
export function frameTimer(){
  let last=null,due=0,period=0,extra=0;
  return {
    reset(){last=null;extra=0;},
    next(now,dt,interval){
      const steady=interval>0&&last!==null&&period===interval;
      if(steady&&now+.5<due)return null;
      const elapsed=steady?(now-last)*.001:dt;
      due=(steady&&now-due<interval/2?due:now)+interval;
      // A pair of 170 and 30 ms draws can still cover the 200 ms of
      // travel. Keep at most one frame to spend on the next short draw.
      // Drop it on pause, menus, long stalls and a change of pace.
      const live=!interval&&!period&&elapsed>0&&elapsed<.25;
      const span=elapsed+(live?extra:0);
      extra=live?Math.min(.105,Math.max(0,span-.105)):0;
      last=now;period=interval;
      return Math.min(.105,span);
    }
  };
}

// Alternating long and short frames can miss every consecutive-frame
// test. Six slow pairs in a row separate this from one late presentation.
function slowPairs(){
  let first=0,count=0;
  return ms=>{
    if(!ms){first=count=0;return false;}
    if(!first){first=ms;return false;}
    count=first+ms>225?count+1:0;
    first=0;
    return count>=6;
  };
}

// Use visible animation frames, independent of the menu paint rate.
// A single shader compilation or a tab returning from sleep is inconclusive.
export function displayPace(){
  const pairs=slowPairs();
  let quick=0,slow=0;
  return seconds=>{
    if(!seconds){quick=slow=0;pairs(0);return;}
    quick=seconds<.085?quick+1:0;
    slow=seconds>.11?slow+1:Math.max(0,slow-2);
    if(slow>=8||pairs(seconds*1000)){slow=0;pairs(0);return 'slow';}
    if(quick===4)return 'ready';
  };
}

// Use the clock of the renderer the player sees. On a fast display
// several browser callbacks can pass between two Unity presentations.
// Ignore isolated stalls and require two good windows before adding pixels.
export function frameBudget(){
  const pairs=slowPairs();
  let source,last,start,count,slow,jumps,fast,good,severe;
  function clear(at){
    start=at;count=slow=jumps=fast=severe=0;pairs(0);
  }
  function reset(){
    source=last=null;good=0;clear(0);
  }
  reset();
  return {reset,sample(view,now){
    const unity=view.engine==='unity'?view.unity:null;
    const stamp=unity?unity.presented:now;
    if(!stamp)return;
    if(source!==(unity||view)||stamp<last||stamp-last>1000){
      source=unity||view;good=0;last=stamp;
      clear(stamp+700);
      return;
    }
    if(last===stamp)return;
    const ms=stamp-last;
    last=stamp;
    if(stamp<start)return;
    // Eight consecutive long presentations leave time to lower the
    // drawing cost before Unity's 24-frame fallback, even on a fast panel.
    severe=ms>70?severe+1:0;
    if(severe>=8||pairs(ms)){good=0;clear(stamp+650);return 'slow';}
    count++;
    if(ms>42)slow++;
    if(ms>58)jumps++;
    if(ms<21)fast++;
    if(count<32||stamp-start<1650)return;
    const reduce=slow*2>=count||jumps*10>=count;
    good=!reduce&&fast>=count*.86&&jumps*32<count?good+1:0;
    const change=reduce?'reduce':good>=2?'recover':null;
    if(change)good=0;
    clear(stamp+(change?650:0));
    return change;
  }};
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
      if(stopped||!s||s.deferred)return;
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
      fallback(){if(current===s&&!s.explicit)fail('Slow rendering.');},
      get active(){return s.active;},
      get frames(){return s.frames;},
      get presented(){return s.shown;},
      get reason(){return s.reason;},
      resize(width,height){
        if(stopped)return;
        if(canvas.width!==width||canvas.height!==height)s.slow=0;
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
      },
      submit(scene,camera,quality,shadows,live,allowStart=true){
        if(s!==current||stopped)return false;
        // Light can replace Standard while the player files are in flight.
        // Keep Three until the next eligible tier, even after startup finishes.
        s.deferred=!s.active&&!s.explicit&&(!allowStart||quality==='light');
        if(s.deferred){
          // A submission can still be in flight when the title closes.
          // Neither its acknowledgement nor time in the field counts.
          s.dirty=false;s.waitSince=null;
          return false;
        }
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
