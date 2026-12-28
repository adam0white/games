import { emptyPantry } from '../frontier/road-kitchens.js';

// Only the private host sees a person's stores. HF starts losing health
// below .1 satiety or hydration. A person can become downed below .3
// health. Leave time for a shift or a supply run before intervening.
export function need(body){
  if(!body.alive)return 0;
  if(body.downed||body.health<.42&&(body.satiety<.21||body.hydration<.18))return 2;
  return body.satiety<.1&&body.health<.78?1:0;
}

// Called on a draft at an observed actor boundary. Its owner queues the
// receipt in the very same HF step. Neither copy survives a failed step.
export function relief(w,id,site,body){
  if(need(body)!==2||body.trapped||site==='road')return;
  const food=body.satiety<(body.downed?.34:.21);
  const water=body.hydration<(body.downed?.36:.18);
  if(food){
    const pot=w.kitchens??=emptyPantry();
    if(pot.stock>0){
      pot.stock--;pot.served++;pot.last={id,site,day:w.day};
      return {food:.76,...water?{water:.6}:{}};
    }
    pot.short=w.day;
  }
  if(water)return {water:.6};
}
