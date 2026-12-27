// The new households reserve a building-sized clearing before a vote.
// Only the outcome's structures become solid. The launch faces the local
// bank. The caller supplies its easting at ARK_Z to avoid a valley import.
import { sizes } from './art/sizes.js';

export const ARK_Z=127.75;
const point=(x,z)=>Object.freeze({x,z});
const speakers={
  hill:{dena:point(-101.33,55.01),lev:point(-98.074,53.78)},
  harbour:{dena:point(16.6,136.93),lev:point(18.87,140.31)},
  mill:{lev:point(49.49,-28.19)},
  camp:{dena:point(-36.44,15.74),lev:point(-34.1,16.34)}
};
export function keySpot(site,id){
  return speakers[site]?.[id]??null;
}

function plot(kind,site,x,z,angle,families,split=false){
  const [width,depth,height]=sizes[kind];
  return Object.freeze({
    id:'keys-'+kind,site,kind,x,z,angle,width,depth,height,families,split,passable:false
  });
}

export function keyPlots(eastBank){
  const hill=plot('farmstead','hill',-89.4,60,-2.02,13);
  const quay=plot('ark','harbour',eastBank-4.31,ARK_Z,1.11,13);
  const rail=plot('hitch','hill',-105,54.85,.071,0);
  return {
    all:[hill,quay,rail],farm:[hill],quay:[quay],road:[rail],
    both:[Object.freeze({...hill,families:7,split:true}),Object.freeze({...quay,families:6,split:true})]
  };
}
