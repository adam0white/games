// Zoom scales the camera's distance. Portrait needs a wider range to
// include the same stretch of road in its narrower horizontal aperture.
export function limitZoom(value,portrait,mode){
  // Leave enough height to clear the canopy and keep the rider visible.
  if(mode==='high')return Math.min(portrait?2:1.8,Math.max(.86,value));
  return Math.min(portrait?2.6:1.95,Math.max(.57,value));
}

// Distance, rather than pixels per metre, keeps wheel, pinch and preset
// changes on the same curve. Reduced motion goes straight to the chosen view.
export function mapDistance(previous,{mode,zoom=1,dt,reduced,intro}){
  const next=zoom/(mode==='high'?.53:mode==='eyes'?1.4:1);
  return !previous||!dt||reduced||intro?next:cameraDistance(previous,next,dt);
}

// Bound the rate of change of apparent size, independent of distance.
// Move at a constant log speed for a large change, then ease into the
// final framing. Integrate both parts across a frame, up to a 50 ms stall.
export function cameraDistance(current,target,dt){
  if(current===target||dt<=0)return current;
  const gap=Math.log(target/current),size=Math.abs(gap);
  const speed=2.4,rate=12;
  const travel=Math.max(0,size-speed/rate);
  const time=Math.min(.05,dt)-travel/speed;
  const left=time<0?size-speed*Math.min(.05,dt):(size-travel)*Math.exp(-rate*time);
  return left<.0001?target:target*Math.exp(-Math.sign(gap)*left);
}
