// Surveyed clearings north of the old road. A low ring of stone protects
// each planting spot from the outset. No new wall appears when a tree grows.
function grove(id,name,x,z){
  // Keep the middle bed in sight past the watcher's right shoulder on
  // the road. The outer two sit farther back to let the bird cross.
  const plots=[[-5.61,3.81],[1.36,6.34],[5.25,3.41]].map(([u,v],k)=>
    Object.freeze({id:id+k,x:x+u,z:z+v}));
  return Object.freeze({id,name,x,z,plots:Object.freeze(plots),watch:Object.freeze({x:x+1.54,z:z+10.91})});
}
const sites=Object.freeze([
  grove('grey','Greywood oak',-66,31.5),
  grove('dark','Darkwood oak',-115,105.4)
]);
export const jaySites=()=>sites;

export function jayReserved(x,z){
  if(x> -57||x< -124)return false;
  for(const site of sites){
    const dx=x-site.x,dz=z-site.z-2.41;
    if(dx*dx+1.42*dz*dz<8.81**2)return true;
  }
  return false;
}
export function jayBlocked(x,z,r=.35){
  if(x> -59+r||x< -122-r)return false;
  for(const site of sites){
    if(Math.abs(x-site.x)>r+6.28||Math.abs(z-site.z)>r+7.04)continue;
    if((x-site.x)**2+(z-site.z)**2<(r+.482)**2)return true;
    for(const q of site.plots)if((x-q.x)**2+(z-q.z)**2<(r+.336)**2)return true;
  }
  return false;
}
