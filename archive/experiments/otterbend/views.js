import { animals, species, parks, parties, shows, choices, forecast, price, upgrade, unlocked, attendance,
  keeperNames, result, overhead, progress, geared, won } from './sim.js';
import { t, say as l } from './text.js';

export const button = (id,title,note='',style='',locked=false) =>
  `<button data-id="${id}" class="${style}" ${locked?'disabled':''}>${title}${note?`<small>${note}</small>`:''}</button>`;
const move = (id,...args) => button('do:'+id,...args);
const title = (k,h) => `<div class="kicker">${k}</div><h2>${h}</h2>`;
const p = text => `<p>${text}</p>`;
const hint = text => `<p class="muted">${text}</p>`;
const row = (html,css='row') => `<div class="${css}">${html}</div>`;
const line = (a,b) => `<div class="line"><span>${a}</span><strong>${b}</strong></div>`;
const more = (label,html) => `<details><summary>${label}</summary>${html}</details>`;
const signed = n => n>0?'+'+n:String(n);
const cash = n => (n<0?'−':'')+'$'+Math.abs(n);
const delta = n => (n>0?'+':'')+cash(n);
const stress = n => l('stress ','stres ')+n;
const guests = n => l(n+' visitors',n+' ziyaretçi');
const goal = s => s.mode==='sandbox' ? l('No targets. Build freely.','Hedef yok. Serbestçe inşa et.') :
  s.mode==='daily' ? l(`Welcome ${s.goal} visitors in 7 weeks. Stay solvent.`,`7 haftada ${s.goal} ziyaretçi ağırla. Borçla bitirme.`) :
  l(`End week 14 with ${s.goal} visitors, $${s.reserve} and ${s.target} rare sightings.`,`14. haftayı ${s.goal} ziyaretçi, $${s.reserve} ve ${s.target} nadir gözlemle bitir.`);
const match = s => s.mode==='sandbox' ? '' : '/'+s.goal;
export function stats(s) {
  const stat = (n,w,id='') => `<span ${id?'id="'+id+'"':''}>${n}<small>${w}</small></span>`;
  return stat(cash(s.cash),l('Cash','Kasa'),'cash')+stat(s.visitors+match(s),l('Visitors','Ziyaretçi'))+
    stat(s.album.length+'/'+(s.target||8),l('Album','Albüm'))+stat('★ '+s.reputation,l('Ledger ›','Defter ›'));
}
function siteInfo(s,id) {
  const a=animals[id];
  return l(`+${a.draw} guests · $${a.upkeep}/week`,`+${a.draw} kişi · $${a.upkeep}/hafta`)+
    '<br>'+t(a.weather)+' +3';
}
function weather(s) {
  const f=forecast(s), group=parties[f.party];
  return t(f.party)+' · '+guests(group.size+(f.festival?5:0))+' · '+l('limit ','sınır ')+cash(group.cap)+' · '+t(group.likes);
}
function response(a, offer = '') {
  return title(a.name+' · '+t(a.verdict)+' · '+t(a.plan),t(a.action))+
    (a.plan!==a.action?`<blockquote>“${t(a.reason)}${offer ? ' ' + offer : ''}”</blockquote>`:'');
}
const gearRule = () => l('Matching gear adds 3 visitors and cuts stress by 1.','Uygun donanım 3 ziyaretçi getirir, stresi 1 azaltır.');
const showEffect = id => '+'+shows[id].draw+' · '+stress(signed(shows[id].stress));
const rules = () => more(l('How the park works','Park nasıl işler?'),
  p(l('Each point of reputation ★ brings one walk-in. Each point of stress costs one. Rain costs 3. Favorite weather adds 3 per matching habitat. Festivals add 7 walk-ins and 5 group seats.',
      'Her itibar puanı ★ bir kişi getirir. Her stres puanı bir kişi eksiltir. Yağmurda 3 kişi eksilir. Uygun havada her yaşam alanına 3 kişi eklenir. Şenlikte 7 kişi ve gruba 5 kişi eklenir.'))+
  p(l('For a rare sighting, finish at stress 0–1 with matching gear, favorite weather or quiet watch. Each resident has two. A new one earns a star.',
      'Nadir gözlem için stres 0–1 olmalı. Uygun donanım, sevilen hava veya sessiz gözlem de gerekir. Her hayvanın iki nadir anı var. Her yenisi bir yıldız kazandırır.'))+
  p(l('27+ walk-ins add 1 stress. At 3–4 stress you lose a star. Unfeatured sites recover 2. A $5 ticket that the group skips costs a star. You can run a deficit and recover.',
      'Grup dışında en az 27 kişi stresi 1 artırır. 3–4 streste bir yıldız gider. Dinlenen alanlarda stres 2 azalır. Grup $5 bileti almazsa bir yıldız gider. Borca girip sonra toparlanabilirsin.'))+
  p(gearRule()));
export function ledger(s) {
  return button('close',l('‹ Return','‹ Geri'),'','wide teal')+title(t(parks[s.park]),l('Park ledger','Park defteri'))+p(goal(s))+
    line(l('Reputation','İtibar'),s.reputation+'/8')+
    line(l('Weekly costs','Haftalık gider'),cash(overhead(s))+l(' + $1 per visitor',' + kişi başına $1'))+
    (s.contract ? line(t(s.contract.kind),progress(s)+'/'+s.contract.goal+' · '+l('by week ','son hafta ')+s.contract.end) : '')+
    keeperNames.map((name,k)=>line(name+' · '+l('trust','güven'),s.trust[k]+'/9')).join('')+
    hint(l('Higher trust gives your suggestions more weight.','Güven arttıkça önerilerin daha etkili olur.'))+rules()+
    species.map((id,i)=>{
      const a=s.sites[id];
      return '<h3>'+animals[id].name+' · '+t(id)+'</h3>'+hint(!a ? i>=unlocked(s)+2 ? l('Earn at ','Açmak için ')+(i-1)*2+l(' rare sightings',' nadir gözlem') : siteInfo(s,id) :
        stress(a.stress)+'/4 · '+t(animals[id].weather)+' +3 · '+a.gear.map(g=>t(g+'Gear')).join(' · '))+
        ['A','B'].map(m=>s.album.includes(id+m)?p('✦ '+t(id+m)):'').join('');
    }).join('')+
    '<h3>'+l('Week by week','Haftalık kayıtlar')+'</h3>'+
    s.logs.map((r,i)=>more((i+1)+' · '+t(r.focus)+' · '+guests(r.visitors)+' · '+cash(r.cash),
      p(t(r.sighting))+receipt(r)+[r.keeper,r.guest].map(a=>p(a.name+' · '+t(a.plan)+' → '+t(a.action)+(a.plan!==a.action?' · '+t(a.reason):''))).join(''))).reverse().join('');
}
function receipt(r) {
  return line(l('Tickets + sales','Bilet + satış'),cash(r.tickets)+' + '+cash(r.shop))+
    line(l('Wages, care & supplies','Maaş, bakım ve malzeme'),'−'+cash(r.expenses))+
    (r.bonus!==null?line(l('Grant','Hibe'),cash(r.bonus)):'');
}

export function panel(s) {
  const f=forecast(s), k=keeperNames[f.keeper], group=parties[f.party], moves=choices(s);
  const ids=Object.keys(s.sites), name=animals[s.focus]?.name;
  const report=s.logs.at(-1);
  const news=hint(weather(s));
  const next=forecast(s,s.week+1);
  const tomorrow=l('Next week','Gelecek hafta')+' · '+t(next.weather)+' · '+t(next.party);
  switch(s.phase) {
    case 'found':
      return title(t(s.mode)+' · '+t(parks[s.park]),l('Which habitat opens first?','Önce hangi alan açılsın?'))+
        p(l('Both bids include a public feed with Mina.','İki teklifte de Mina ile açık besleme var.'))+
        row(moves.map(id=>move(id,`<b>${t(id)}</b><span class="money">${cash(price(s,id))}</span>`,animals[id].name+'<br>'+siteInfo(s,id),'split')).join(''),'grid')+
        p(goal(s))+hint(t(parks[s.park]+'Note'));
    case 'counter': {
      const a=s.keeper;
      const offer = a.action === 'trail' ? t(s.focus+'Trail') : t(a.action+'Offer', { name });
      return response(a,offer)+p(name+' · '+showEffect(a.action)+' · '+l('Trust','Güven')+' '+s.trust[f.keeper]+'/9')+
        (moves.includes('backing') ? move('backing',t(a.action+'Gear')+' · '+cash(s.mode==='sandbox'?0:16),
          gearRule()+' '+l('Trust +1','Güven +1'),'wide primary') :
          hint(geared(s)?gearRule():l('Need $16 to fit gear.','$16 ile donanım ekleyebilirsin.')))+
        row(move('simple',t('simple'),l('Trust +1','Güven +1'))+
          move('extra',t('extra'),l('+5 guests · stress +1 · trust −1','+5 kişi · stres +1 · güven −1')),'grid')+
        hint(l('Only a keeper can propose the track walk.','İz yürüyüşünü yalnız bakıcı önerebilir.'));
    }
    case 'tickets': {
      const walk = n => attendance(s,+n);
      return title(k+' · '+name+' · '+t(s.keeper.action),l('Set admission','Bilet fiyatı'))+p(weather(s))+
        row(moves.map(n=>move(n,cash(n),l(walk(n)+' walk-ins',walk(n)+' kişi'),n==='4'?'primary':'soft')).join(''))+
        hint(l('Walk-ins exclude the group. Their leader chooses after you post the price.','Grup bu sayıya dahil değil. Fiyatı görünce liderleri karar verir.'))+
        line(l('Costs','Giderler'),cash(overhead(s))+l(' + $1 per visitor',' + kişi başına $1'))+rules();
    }
    case 'group':
      return response(s.guest)+hint(t(f.party)+' · '+guests(group.size+(f.festival?5:0))+' · '+cash(s.ticket)+l(' admission',' giriş'))+
        p(s.guest.action==='visit'?l('They’re coming. What will you offer?','Geliyorlar. Ne sunacaksın?'):
          l('Invite them in free or sell on the public bank.','Ücretsiz içeri al ya da kıyıda satış yap.'))+
        row(moves.map((m,i)=>{
          const r=result(s,m);
          return move(m,t(m),guests(r.visitors)+' · '+delta(r.net)+'<br>★ '+r.rep+' · '+stress(r.stress)+(r.discovery?' · ✦':''),i?'':'soft');
        }).join(''),'grid')+hint(l('Forecast for the whole day. ✦ New rare sighting.','Günün toplam tahmini. ✦ Yeni nadir gözlem.'))+rules();
    case 'report': {
      const r=report, reward=s.album.length===2?'turtle':s.album.length===4?'pelican':null;
      const finish=moves.includes('finish');
      return title(guests(r.visitors)+' · '+delta(r.net)+' · ★ '+r.rep,
        (r.discovery?'✦ ':'')+t(r.sighting))+
        (r.discovery && reward && s.earned < species.indexOf(reward)-1 ? p(l('Unlocked · ','Açıldı · ')+t(reward)):'')+
        hint(t(s.keeper.action)+' · '+stress(r.stress)+'/4 · '+l('Album ','Albüm ')+s.album.length+'/8')+
        receipt(r)+
        (moves.includes('next')?move('next',l('Next week →','Gelecek hafta →'),tomorrow,'wide primary'):'')+
        (finish?move('finish',l('Close the books','Hesabı kapat'),'',s.mode==='sandbox'?'wide':'wide primary'):'')+
        (s.contract?hint(t(s.contract.kind)+' · '+progress(s)+'/'+s.contract.goal):'')+rules();
    }
    case 'grant':
      return title(l('River trust · $55','Nehir vakfı · $55'),l('Pick a four-week grant','Dört haftalık hibe seç'))+
        p(l(`By week ${s.week+3}, starting now. No penalty for a miss.`,`Bu haftadan ${s.week+3}. haftanın sonuna kadar. Başaramazsan ceza yok.`))+
        row(moves.map(m=>move(m,t(m),'','soft')).join(''))+hint(tomorrow);
    case 'invest':
      return title(l('One project','Tek proje'),l('Build or bank the cash?','İnşa mı, tasarruf mu?'))+news+
        row(move('keep',l('Save the cash','Parayı tut'),tomorrow,'primary')+
          species.filter(id=>!ids.includes(id)).map(id=>{
            const lock=species.indexOf(id)-1>unlocked(s);
            return move(id,t(id)+' · '+cash(price(s,id)),lock?l('Rare sightings needed · ','Gerekli nadir gözlem · ')+(species.indexOf(id)-1)*2:siteInfo(s,id),'soft',!moves.includes(id));
          }).join('')+ids.filter(id=>s.sites[id].gear.length<4).map(id=>move('fit-'+id,animals[id].name+' · '+cash(upgrade(s,id)),l('Add gear','Donanım ekle'),'',!moves.includes('fit-'+id))).join(''),'grid')+rules();
    case 'fit':
      return title(name+' · '+cash(upgrade(s,s.focus)),l('Choose permanent gear','Kalıcı donanım seç'))+
        p(gearRule())+row(moves.filter(m=>m!=='back').map(m=>move(m,t(m+'Gear'),t(m),'soft')).join(''),'grid')+
        move('back',l('‹ Back','‹ Geri'),'','wide');
    case 'plan':
      return title(k+' · '+l('Trust ','Güven ')+s.trust[f.keeper]+'/9',l('Suggest a program','Etkinlik öner'))+news+
        hint(l('Base visitors · stress change. ◆ Gear adds 3 guests and cuts stress by 1.','Ziyaretçi · stres değişimi. ◆ Donanım 3 kişi getirir, stresi 1 azaltır.'))+
        ids.map(id=>{
          const a=s.sites[id];
          const last = s.logs.findLastIndex(r => r.focus === id);
          const visit = s.logs[last];
          const note = visit ? hint(visit.keeper.name+' · '+l('Week '+(last+1),(last+1)+'. hafta')+' · '+t(visit.sighting)) : '';
          return '<h3>'+animals[id].name+' · '+stress(a.stress)+'/4 · '+t(animals[id].weather)+' +3</h3>'+note+
            row(['feed','lesson','hide'].map(m=>move(id+'-'+m,t(m),(a.gear.includes(m)?'◆ ':'')+showEffect(m),'soft')).join(''));
        }).join('')+rules();
    case 'end':
      return title(t(parks[s.park]),s.mode==='sandbox'?l('Your park','Parkın'):won(s)?l('Season won','Sezonu kazandın'):l('Season closed','Sezon bitti'))+
        p(goal(s))+p(guests(s.visitors)+' · '+cash(s.cash)+' · ✦ '+s.album.length+'/8')+
        (s.mode!=='sandbox'&&!won(s)?hint([
          s.goal>s.visitors?l('More visitors needed · ','Eksik ziyaretçi · ')+(s.goal-s.visitors):'',
          s.reserve>s.cash?l('Cash shortfall · ','Eksik para · ')+cash(s.reserve-s.cash):'',
          s.target>s.album.length?l('Missing sightings · ','Eksik gözlem · ')+(s.target-s.album.length):'',
        ].filter(Boolean).join('<br>')):'')+
        (s.mode==='campaign' && won(s) && s.park<2?button('park'+(s.park+1),l('Open ','Aç · ')+t(parks[s.park+1]),'','wide primary'):'')+
        row(button('retry',l('Play again','Tekrar oyna'))+button('ledger',l('Album & books','Albüm ve defter')))+
        button('home',l('All parks','Tüm parklar'),'','wide teal');
  }
}
