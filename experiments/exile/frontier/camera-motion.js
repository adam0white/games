// Zoom scales the camera's distance. Portrait needs a wider range to
// include the same stretch of road in its narrower horizontal aperture.
export const limitZoom=(value,portrait)=>Math.min(portrait?2.6:1.95,Math.max(.57,value));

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
