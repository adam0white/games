// The fire screen's picture: the people at their doors, the heat on their
// roofs, the line to the well. It only shows. The buttons over it, the rules
// and the spoken text stay in main.js.
import { sites, burning, capacity, downwind, hasSpare, play, LIMIT, RUIN, SPREAD } from './sim.js';
import { colors } from './village.js';
import { shown as names } from './words.js';
import { face } from './faces.js';

const make=(tag,name='',...kids)=>{
  const el=document.createElement(tag);
  if (name) el.className=name;
  el.append(...kids);
  return el;
};
const put=(el,x,y)=>{ el.style.setProperty('--x',x.toFixed(1)+'px'); el.style.setProperty('--y',y.toFixed(1)+'px'); };
const svg=(box,body,name)=>{
  const el=make('i',name);
  el.innerHTML='<svg viewBox="'+box+'" aria-hidden="true" focusable="false">'+body+'</svg>';
  return el;
};
const ink='#262039';
const bucket=(x,y,extra='')=>`<g transform="translate(${x} ${y})" ${extra}><path d="M-8 -8Q0 -20 8 -8" fill="none" stroke="${ink}" stroke-width="2"/><path d="M-9 -8H9L6.5 8H-6.5Z" fill="#c98a4b" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/><ellipse cy="-8" rx="9" ry="3.4" fill="#6fe9ff" stroke="${ink}" stroke-width="2"/></g>`;
const body=c=>`<g stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="36" cy="93" rx="22" ry="5" fill="#0b2028" opacity=".35" stroke="none"/>
  <path class="leg" d="M29 78V90M43 78V90" stroke-width="7"/>
  <path d="M20 84Q19 54 36 54Q53 54 52 84Q36 90 20 84Z" fill="${c}"/>
  <g class="up"><path d="M22 64L12 52M50 64L62 48" stroke-width="9"/><path d="M22 64L12 52M50 64L62 48" stroke="${c}" stroke-width="4.5"/></g>
  <g class="shut"><path d="M22 65L36 73L50 65" fill="none" stroke-width="9"/><path d="M22 65L36 73L50 65" fill="none" stroke="${c}" stroke-width="4.5"/></g>
  <g class="down"><path d="M22 64L18 76M50 64L54 76" stroke-width="9"/><path d="M22 64L18 76M50 64L54 76" stroke="${c}" stroke-width="4.5"/></g>
 </g>${bucket(63,40,'class="pail"')}${bucket(12,86,'class="spare"')}`;
const hand='<path d="M20 4q5 0 5 5v14l3-1q4-1 6 2l1 1q4-1 6 3v11q0 11-11 11h-6q-6 0-9-5L5 32q-2-5 3-6 3 0 5 3l2 3V9q0-5 5-5Z" fill="#fff5db" stroke="#262039" stroke-width="3" stroke-linejoin="round"/>';
const flag='<path d="M7 38V4" stroke="#fff5db" stroke-width="3" stroke-linecap="round"/><path d="M8 5Q18 0 26 6T44 7V20Q35 24 26 19T8 19Z" fill="#ff9b74" stroke="#262039" stroke-width="2"/>';
const spark='<path d="M4 4L26 20L20 26Z" fill="#ff8a3d" opacity=".55"/><path d="M10 3L29 22L23 27Z" fill="#ffc044" opacity=".7"/><circle cx="26" cy="24" r="7" fill="#ffe78a" stroke="#e2461b" stroke-width="3"/>';
// At the end of every bar: the house it brings down.
const wreck='<path d="M2 17L5 9L9 12L12 4L16 9L19 7L22 17Z" fill="#6b4a52" stroke="#2b1620" stroke-width="2.4" stroke-linejoin="round"/>';
const turnOf={1:0,3:90,'-1':180,'-3':270};

export function picture(host,{t}) {
  const lines=make('i','lines'), roofs=make('div','marks'), folk=make('div','folk'), pails=make('div','pails'), ghosts=make('div','ghosts');
  const pointer=svg('0 0 46 52',hand,'hand');
  host.replaceChildren(lines,ghosts,pails,roofs,folk,pointer);
  const homes=sites.map(()=>{
    const now=make('b','now'), fill=make('i','fill'), after=make('i','after'), next=make('b','then');
    const bar=make('div','heat',now,make('div','track',fill,after,make('i','notch')),svg('0 0 24 20',wreck,'wreck'),next);
    const sparks=make('div','sparks'), tag=make('div','tag');
    const el=make('div','roof',bar,sparks,tag);
    roofs.append(el);
    return {el,bar,now,fill,after,next,sparks,tag};
  });
  const dolls=sites.map(i=>{
    const art=svg('0 0 76 98',body(colors[i]),'body'), head=make('i','head');
    const say=make('span','say'), name=make('span','plate');
    const el=make('div','doll',make('div','figure',art,head),say,name);
    folk.append(el);
    return {el,head,say,name};
  });

  // How a refusal sounds from across the square. Three words at most.
  function why(s,i,r) {
    if (r.action==='rescue' || r.reason==='norm:goat') return t('whyGoat');
    if (r.action==='watchRoof') return t(s.gap===i?'whyHome':'whyEmbers');
    // Whatever the engine's reason, a burning home is what they turn to.
    if (r.action==='home' && r.reason!=='norm:spent') return t('whyRoof');
    return t({'norm:home':'whyRoof','norm:risk':'whyHot','norm:spent':'whyTired','norm:property':'whyShed','norm:guard':'whyEmbers'}[r.reason]
      ?? (r.action==='pump'?'whyPump':'whyOther'));
  }
  const does=r=>({home:'doesHome',pump:'doesPump',screen:'doesScreen',rescue:'doesRescue'})[r.action];

  function draw(L,v) {
    const {s,post,open,pair,replies,plan,preview,job,shows,film,point,busy,call,done}=v;
    const n=job==='river'?3:2, wind=s.wind[s.turn];
    host.style.setProperty('--person',L.person+'px');
    host.dataset.open=String(open);
    // On a short screen heads reach the bars, so marks keep right of them.
    const short=L.person<70;
    host.dataset.short=String(short);
    const rest=film?s:play(s,[]);
    const both=s.level>=4 && s.turn%2===1;
    const path=[];
    for (const i of sites) {
      const h=s.heat[i], m=homes[i], end=preview?.heat[i];
      const [x,y]=L.at(L.house(i),1.02);
      put(m.el,x,y);
      const lit=burning(h) || preview && end!==h && end>0;
      m.bar.hidden=h===RUIN || !lit;
      m.el.dataset.lit=String(!m.bar.hidden);
      m.el.dataset.kind=h>=SPREAD?'hard':h?'low':'cold';
      m.el.dataset.falls=String(!preview && h!==RUIN && rest.heat[i]===RUIN);
      m.el.dataset.chosen=String(open && i===post);
      m.now.textContent=h;
      m.fill.style.setProperty('--h',Math.min(1,(preview?Math.min(h,end):h)/RUIN));
      // The part of the bar this order takes away or lets grow.
      m.after.style.setProperty('--a',preview?Math.min(h,end)/RUIN:0);
      m.after.style.setProperty('--b',preview?Math.abs(h-end)/RUIN:0);
      m.after.dataset.way=preview && end<h?'less':'more';
      m.next.hidden=!preview || end===h;
      m.next.dataset.way=end<h?'less':'more';
      m.next.textContent=end===RUIN?'✕':String(end ?? '');
      const wave=k=>i===s.gap || h===RUIN || s.outcome?0:(s.sparks[s.turn+k] ?? []).reduce((sum,[j,a])=>sum+(j===i?a:0),0);
      const [now,later]=[wave(0),wave(1)];
      // Wet when they land: already, or because of this order.
      const soaks=plan && (plan.shield.includes(i) || plan.gap===i || plan.cool[i]>0 && plan.cool[i]>=h);
      const stops=[s.wet[i]>0 || soaks, plan?.gap===i || (preview?preview.wet[i]:s.wet[i]-1)>0];
      m.sparks.replaceChildren(...[[now,'sparkNow','now'],[later,'sparkNext','later']].map((row,k)=>[...row,stops[k]]).filter(([a])=>a && shows('embers')).map(([a,key,kind,stop])=>
        make('span',stop?'stop':kind,svg('0 0 36 34',spark),t(stop?'sparkBlocked':key,{n:a}))));
      const tags=[s.wet[i]?['wet',t('wetFor',{n:s.wet[i]})]:0, s.gap===i?['gap',t('gap')]:0,
        s.due===i?['due',t(preview?(preview.kept>s.kept?'keptShort':'brokenShort'):'dueShort')]:0].filter(Boolean);
      m.tag.replaceChildren(...tags.map(([kind,text])=>{ const el=make('span',kind); el.textContent=text; return el; }));
      // Fire that will jump, from this roof to the one downwind.
      const heat=preview?h-(plan?.cool[i] ?? 0):h, dry=j=>j>=0 && !s.wet[j] && j!==s.gap && s.heat[j]!==RUIN;
      if (h!==RUIN && heat>=SPREAD && dry(i) && shows('spread') && !s.outcome) for (const [way,a] of both?[[wind,2],[-wind,1]]:[[wind,2]]) {
        const j=downwind(i,way);
        if (!dry(j) || plan?.shield.includes(j) || plan?.gap===j) continue;
        // Beside the lane, so it does not hide the line to the roof.
        const off=Math.abs(way)===3?34:0, [ax,ay]=L.at(L.house(i),1.9*L.rise).map((q,k)=>k?q:q+off), [bx,by]=L.at(L.house(j),1.9*L.rise).map((q,k)=>k?q:q+off);
        const mx=(ax+bx)/2, my=(ay+by)/2-(Math.abs(way)===1?26:0), u=.3;
        path.push(`<path class="jump" d="M${ax+(bx-ax)*u} ${ay+(by-ay)*u}Q${mx} ${my} ${bx-(bx-ax)*u} ${by-(by-ay)*u}" marker-end="url(#tip-jump)"/>`+
          `<text x="${mx+(Math.abs(way)===3?16:0)}" y="${my+(Math.abs(way)===1?6:0)}">+${a}</text>`);
      }

      // The neighbour whose home it is.
      const r=replies[i], d=dolls[i], k=film||open?pair.indexOf(i):-1;
      const [px,py]=L.at(L.stand(i,k,done(i),post,n));
      put(d.el,px,py);
      // Words last one turn, so they lie over everyone else.
      d.el.style.setProperty('--z',Math.round(py)+(!open && v.beats[i]?1000:0));
      if (d.mood!==v.moods[i]) {
        d.mood=v.moods[i];
        const head=face(i,d.mood,48);
        head.firstChild?.remove?.();
        d.head.replaceChildren(head);
      }
      const yes=r.action===r.plan, drip=plan && k>=0 && done(i)==='dry';
      // A bucket up: will carry. Arms down: will do something else. Folded: nothing.
      d.el.dataset.pose=!open?'calm':k>=0?(['line','river'].includes(r.action) && !drip?'carry':r.action==='rescue'?'offer':'busy'):yes?'yes':r.action==='rescue'?'offer':does(r)?'else':'no';
      d.el.dataset.picked=String(k>=0);
      d.el.dataset.spare=String(Boolean(hasSpare(s,i)));
      d.el.dataset.tired=String(s.energy[i]<2);
      // One bubble a person: what went wrong for them, else why not.
      const beat=!open && v.beats[i], bad=preview && k>=0 && (drip?t('whyDry'):'');
      const words=beat || bad || (open && !yes && !film?why(s,i,r):open && call===i?t('agree'):'');
      // One word for why. What they would do instead comes with a tap.
      const owes=open && !(v.freeing && r.action==='rescue') && !film && !beat && s.favours?.includes(i) && (!yes || call===i), small=open && !film && !beat && !bad && !yes && does(r);
      const away=k>=0 && L.stand(i,k,done(i),post,n).join()!==L.home(i).join();
      d.say.hidden=!words || k>=0 && (owes || r?.action==='rescue');
      d.say.replaceChildren(words,...(small?[make('small','',t(small))]:[]));
      d.say.dataset.owes=String(Boolean(owes));
      d.say.dataset.side=away || beat?'top':L.w-px<118?'edge':'';
      d.say.dataset.news=String(Boolean(beat));
      d.say.style.setProperty('--edge',px-L.w+4+'px');
      d.say.dataset.tone=beat?v.tones[i]:bad?'bad':'';
      // Refusers keep to their answer. A tap shows their numbers too.
      const stats=open && (yes || k>=0) && (shows('energy')||shows('trust'));
      const step=(a,b)=>!preview || b===undefined?'':b>a?'↑':b<a?'↓':'';
      d.name.replaceChildren(names[i],...(stats?[make('small','',[shows('energy')&&'⚡'+s.energy[i]+(preview && s.energy[i] && !preview.energy[i]?'→0':''),shows('trust')&&!(preview && s.energy[i] && !preview.energy[i])&&'♥'+s.trust[i]+step(s.trust[i],preview?.trust[i])].filter(Boolean).join(' '))]:[]));
    }

    // The line: from the well, or the boat, through both places to the roof.
    const source=job==='river'?[L.dock,L.river+.75]:[0,0], places=L.slots(post,n);
    const free=open && !film && !busy;
    if (open && s.heat[post]!==RUIN && (free || pair.length)) {
      const [hx,hy]=L.at(L.house(post),post<3?-.6:1.5), dots=[L.at(source,.3),...places.map(p=>L.at(p,.2)),[hx,hy]];
      const order=post%3===1 && n===2?[dots[1],dots[0],dots[2]]:dots.slice(0,-1);
      path.unshift(`<polyline class="rope" points="${order.map(p=>p.map(Math.round)).join(' ')}"/>`,
        `<path class="rope" d="M${(post%3===1&&n===2?dots[0]:dots.at(-2)).map(Math.round)}L${[hx,hy].map(Math.round)}" marker-end="url(#tip-rope)"/>`);
    }
    lines.innerHTML=`<svg viewBox="0 0 ${L.w} ${L.h}" aria-hidden="true"><defs>${['jump','rope'].map(id=>`<marker id="tip-${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0L10 5L0 10Z"/></marker>`).join('')}</defs>${path.join('')}</svg>`;
    ghosts.replaceChildren(...(free?places.map((p,k)=>{
      const el=make('i','ghost');
      const [x,y]=L.at(p);
      put(el,x,y);
      // Someone in the order who stays at home leaves their place empty.
      const i=pair[k], here=i!==undefined && L.stand(i,k,done(i),post,n).join()!==L.home(i).join() && done(i)!=='rescue';
      el.hidden=here;
      el.dataset.empty=String(!here && pair.length===n);
      return el;
    }):[]));

    // The well holds as many buckets as there is water.
    // What the line takes and what the spring and the pumps bring are two things.
    const room=capacity(s), left=preview && !film?preview.water:s.water, kept=preview && plan && !film?plan.water:s.water;
    const [wx,wy]=L.at([0,.55]);
    put(pails,wx,wy);
    const cups=make('div','cups');
    cups.append(...Array.from({length:room},(_,k)=>make('i',k<kept?'full':k<left?'comes':k<s.water?'goes':'')));
    pails.replaceChildren(cups,...(preview && plan && !film?[make('b','',...[[kept-s.water,'takes'],[left-kept,'adds']].filter(([a])=>a).map(([a,kind])=>make('span',kind,(a>0?'+':'−')+Math.abs(a))))]:[]));

    // On the first fire a hand shows where to tap.
    pointer.hidden=!point;
    if (point) {
      const [x,y]=point.roof!==undefined?L.at(L.house(point.roof),.2):L.at(L.home(point.person),.3);
      put(pointer,x+12,y);
    }
  }
  return draw;
}

// The corner readouts: the turn, the stars and the wind.
export function corner(host,{t,onStars,onWind,onNight}) {
  const turn=make('b','turn'), goal=make('span','goal'), stars=make('button','stars'), wind=make('button','flag'), night=make('button','night');
  night.id='night';
  // The track is thin and lies on the roofs, so the turn and the goal over it take the tap too.
  night.onclick=turn.onclick=goal.onclick=onNight;
  stars.id='stars';
  wind.id='breeze';
  stars.onclick=onStars;
  wind.onclick=onWind;
  host.replaceChildren(turn,goal,stars,wind,night);
  return ({s,aims,goal:words,night:nightWords,label,shows,film})=>{
    goal.hidden=!words;
    goal.textContent=words;
    // The night from left to right: a step a turn, sparks where embers are
    // still to fall, dawn at the end.
    night.setAttribute('aria-label',nightWords);
    night.replaceChildren(...Array.from({length:LIMIT},(_,k)=>{
      const falls=k>=s.turn && s.sparks[k].some(([i])=>s.heat[i]!==RUIN && i!==s.gap);
      return make('i',k<s.turn?'gone':k===s.turn?'here':'',...(falls?[svg('0 0 36 34',spark,'drop')]:[]));
    }),svg('0 0 28 20','<path d="M5 17a9 9 0 0 1 18 0Z" fill="#ffd873"/><path d="M1 17H27M14 1V4M4 6L6 8M24 6L22 8" stroke="#ffd873" stroke-width="2.6" stroke-linecap="round"/>','dawn'));
    turn.replaceChildren(make('small','',t('turnWord')),String(Math.min(LIMIT,s.turn+1)),make('small','','/'+LIMIT));
    stars.hidden=!aims.length;
    stars.setAttribute('aria-label',aims.map(a=>a.text).join(' · '));
    stars.disabled=film;
    stars.replaceChildren(...aims.map(a=>{ const el=make('i',a.state); el.textContent=a.state==='done'?'★':a.state==='missed'?'✕':'☆'; return el; }));
    const now=s.wind[s.turn], next=s.wind[s.turn+1], both=s.level>=4 && s.turn%2===1;
    wind.hidden=!shows('spread') || !now;
    wind.setAttribute('aria-label',label);
    const arrow=(d,name)=>{ const el=svg('0 0 24 24','<path d="M3 12H19M12 5L19 12L12 19" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',name); el.style.setProperty('--turn',turnOf[d]+'deg'); return el; };
    wind.replaceChildren(svg('0 0 46 40',flag,'cloth'),...(both?[arrow(-now,'blow')]:[]),arrow(now,'blow'),...(next?[arrow(next,'then')]:[]));
  };
}
