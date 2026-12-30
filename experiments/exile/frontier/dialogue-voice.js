// A different speaker, wording or outcome uses silent articulation.
// No save, offer or timer depends on audio. Only fetch the current line.
import { lines } from './voices/lines.js';

export const recordedLine=(person,text)=>text&&lines.find(q=>q.person===person&&q.text===text);
const wait=1500;

export function dialogueVoice({context,enabled,request=fetch,now=()=>performance.now()}){
  const clips=new Map();
  let active=null,quiet=null;
  function stop(){
    const was=active;
    active=quiet=null;
    was?.request?.abort();
    if(was?.source){
      was.source.onended=null;
      try{was.source.stop();}catch{}
      was.source.disconnect();was.gain.disconnect();
    }
  }
  // Leave the previous line at rest when the tab or the book reopens.
  // Explicit replay clears this marker. It never advances the dialogue.
  function hold(track=active?.track||quiet?.track){
    if(!track||quiet?.track===track)return;
    stop();
    quiet={track,time:track.duration+2};
  }
  async function start(take){
    const {ctx,track}=take;
    const current=()=>active===take&&enabled()&&context()===ctx;
    try{
      let buffer=clips.get(track);
      if(!buffer){
        const file='./voices/'+track.id+'.mp3';
        take.request=new AbortController();
        const response=await request(new URL(file,import.meta.url),{signal:take.request.signal});
        if(!current())return;
        if(!response.ok)throw Error('voice unavailable');
        const data=await response.arrayBuffer();
        if(!current())return;
        take.request=null;
        buffer=await ctx.decodeAudioData(data);
        if(!current())return;
        if(!(Math.abs(buffer.duration-track.duration)<.19))throw Error('unexpected voice duration');
        if(clips.size>=4)clips.delete(clips.keys().next().value);
        clips.set(track,buffer);
      }
      if(!current()||take.missed||now()>take.deadline||ctx.state!=='running'){
        take.missed=true;return;
      }
      const gain=take.gain=ctx.createGain();
      gain.gain.value=track.gain;
      const source=take.source=ctx.createBufferSource();
      source.buffer=buffer;
      source.connect(gain);gain.connect(ctx.destination);
      source.onended=()=>{
        source.disconnect();gain.disconnect();
        take.source=null;
      };
      take.at=ctx.currentTime+.045;
      source.start(take.at);
    }catch{
      take.source?.disconnect();take.gain?.disconnect();
      take.source=null;take.missed=true;
    }
  }

  function read(person,text,covered=false){
    const track=recordedLine(person,text);
    if(!track){if(active||quiet)stop();return;}
    if(covered||!enabled()&&active)hold(track);
    if(quiet?.track===track)return quiet;
    const ctx=enabled()?context():null;
    if(!ctx){stop();return;}
    if(track!==active?.track||ctx!==active.ctx){
      stop();
      active={ctx,track,time:0,deadline:now()+wait};
    }
    const take=active;
    if(take.at==null){
      if(!take.missed&&now()>take.deadline){
        take.missed=true;
        take.request?.abort();
      }
      if(!take.requested&&!take.missed&&ctx.state==='running'){
        take.requested=true;
        void start(take);
      }
      if(take.missed)return;
    }
    if(take.at!=null){
      // Use the audio clock. A skipped browser frame must not move a
      // consonant. Output timestamps can lag or be zero just after resume.
      const stamp=ctx.getOutputTimestamp?.()?.contextTime;
      const heard=stamp>0?Math.min(ctx.currentTime,Math.max(ctx.currentTime-.12,stamp)):ctx.currentTime;
      take.time=Math.max(take.time,Math.min(track.duration+2,heard-take.at));
    }
    return take;
  }
  return {read,stop,hold};
}
