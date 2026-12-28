import { words } from '../../kit/i18n.js';
import { withLang } from '../../today/dailies.js';
import { iconUrl } from '../../all/icons.js';
import { catalogue } from './catalogue.js';
import { cover } from './covers.js';

const W=words({
  en:{
    title:'Game notes',active:'Experiments',private:'Tester notes',signin:'Sign-in required',
    experiments:'Try an experiment',picks:'Also on Pocket and Picnic',earlier:'Earlier editions',
    english:'Plays in English',
    party:'Back to Party',saves:'Archived game saves',
  },
  tr:{
    title:'Oyun notları',active:'Deneyler',private:'Testçi notları',signin:'Oturum açmanız gerekir',
    experiments:'Bir deney seç',picks:'Pocket ve Picnic oyunları',earlier:'Önceki sürümler',
    english:'Oyun İngilizce',
    party:'Party’ye dön',saves:'Kaldırılan oyunların kayıtları',
  },
});
const $=id=>document.getElementById(id);
function el(name,text,css){
  const e=document.createElement(name);
  if(text)e.textContent=text;
  if(css)e.className=css;
  return e;
}
function card(g,section){
  const a=el('a',null,'game');
  a.href=withLang(g.href,W.lang());
  const art=cover(g.slug);
  const src=iconUrl(g.slug==='convoy'?'exile':g.slug);
  if(art||g.slug==='classic'||src){
    const picture=el('div',null,'picture');
    if(art||g.slug==='classic')picture.innerHTML=art||cover('substitute');
    else{
      const img=el('img');
      img.src=src;img.alt='';img.width=img.height=54;
      picture.append(img);
    }
    a.append(picture);
  }
  const copy=el('div',null,'copy');
  const name=el('h3',g.name);
  copy.append(name);
  if(g.line)copy.append(el('p',g.line));
  if(g.english||g.room)copy.append(el('small',g.english?W.t('english'):g.room));
  const arrow=el('span','→','arrow');arrow.setAttribute('aria-hidden','true');
  if(section==='experiments')name.append(arrow);
  a.append(copy);
  if(section!=='experiments')a.append(arrow);
  return a;
}

function render(){
  W.apply();const lang=W.lang();
  document.documentElement.lang=lang;
  document.title=W.t('active')+' · Pocket Picnic Party';
  const next=lang==='en'?'Türkçe':'English';
  $('lang').textContent=lang==='en'?'TR':'EN';
  $('lang').setAttribute('aria-label',next);$('lang').title=next;
  for(const a of document.querySelectorAll('header a,footer a,nav a[aria-current]')){
    a.href=withLang(a.pathname,lang);
  }
  const data=catalogue(lang);
  for(const [section,rows] of Object.entries(data)){
    const title=el('h2',W.t(section));title.id='heading-'+section;
    const list=el('div',null,'games');
    list.append(...rows.map(g=>card(g,section)));
    $(section).replaceChildren(title,list);
    $(section).hidden=rows.length===0;
  }
}
$('lang').onclick=()=>{W.setLang(W.lang()==='en'?'tr':'en');render();};
render();
