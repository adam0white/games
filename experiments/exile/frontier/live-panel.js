// Movement packets mutate the current view. Save the small set of values behind
// open controls instead of comparing two references to the same world. A moving
// ship refreshes its controls when it enters or leaves a pier, not every frame.
import { joinable, withinLine, dockAt } from './navigation.js';
import { distance, siteAt } from './valley.js';
import { restStatus, sheltered } from './simulation.js';
import { atSea } from './tidewater.js';

export function panelStateKey(w,p,page){
  const seats=()=>Object.values(w.players).map(q=>[q.id,q.title,q.online,q.health>0,q.aboard,
    q.duel,q.ready?.until>w.tick?q.ready.id:null,q.invite?.until>w.tick?q.invite.to:null]);
  const posts=()=>w.offers.map(q=>q.id);
  const rest=()=>[restStatus(w,p),sheltered(w,p),p.mounted,p.ready?.until>w.tick];
  let key;
  switch(page){
    case 'crew':case 'quay':
      key=[seats(),w.ships[p.aboard]?.offer,withinLine(p)?.id,dockAt(p)?.id,
        joinable(w,p).map(b=>b.id),page==='quay'?[w.ports[dockAt(p)?.id],p.bag]:null];break;
    case 'party':
      key=[seats(),rest(),Object.values(w.players).map(q=>[siteAt(q),distance(q,p)>6])];break;
    case 'journal':case 'talk':
      key=[p.bag,page==='talk'&&atSea(p.x)?rest():null,w.treaty,w.built,w.tech,w.trial?.id,w.inquest?.serial,w.market[siteAt(p)],w.marks,w.bellAt,
        Object.values(w.players).map(q=>[q.id,q.title,q.story.generation])];break;
    case 'trials':
      key=[seats(),p.sleepUntil>w.tick,w.trial?.id,w.trial?.saved,w.trial?.wave,w.trial?.step,w.trial?.integrity];break;
    case 'camp':case 'craft':case 'tech':
      key=[p.bag,page==='camp'?rest():null,w.tech,w.built,w.crop,w.stores,w.trial?.id];break;
    case 'mill':
      key=[w.race.revision,w.built.levee,w.market.mill.grain,w.market.mill.bread,w.market.mill.wood];break;
    case 'prices':key=w.market;break;
    case 'market':key=[p.bag,w.market[siteAt(p)],posts()];break;
    case 'offers':case 'pack':key=[p.bag,posts()];break;
    default:return '';
  }
  return JSON.stringify([w.day,key]);
}
