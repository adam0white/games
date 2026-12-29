// A traveller's advice belongs to their own household. The other people
// on this road share the workshop, its cargo and its prices.
import { GUILDS } from '../guilds.js';
import { RECIPES, TECH, gain } from '../progress.js';
import { PLACES } from '../valley.js';
import { fail, HZ, pass } from '../mechanics.js';

const stories={
  joiner:{
    title:'The doorpost',
    greeting:'My roof floated past me upside down. Two joints held. I spent the next mile admiring my own work.',
    text:'Two sisters grew up in that kitchen. I found the doorpost with their heights cut across it. They live a day’s walk apart now. Both want it.',
    road:'There’s a little row of notches near the foot of that post. I thought they’d measured the cat.',
    lesson:'One of the sisters told me. That was how high the water came each spring.',
    choices:[
      {reply:'cart',label:'Mount it on the cart for both sisters',tool:'hingeAxe',
        answer:'A folding post. I can put it up at either door.',
        walk:'Show me where you’d put the pin. There’s a knot just under your thumb.',
        later:'I swung the post upright at the quay. Six children queued to be measured. So did the ferryman. He took his hat off.'},
      {reply:'halves',label:'Split it lengthwise',tool:'axe',
        answer:'All the cuts go right across the face. Each sister will get every year.',
        walk:'Look along the grain. I can follow that line all the way to the top.',
        later:'They put up a half at each house. Now I carry the new heights back and forth on a piece of string.'}
    ]
  },
  tailor:{
    title:'One hand',
    greeting:'My son made a fastening you can use with one hand. He made me get dressed with my other hand in my pocket before he would let me sell it.',
    text:'The drovers want fifty fastenings. My son wants his mark on every one and his afternoons to himself. He says we can offer advice. What should he do?',
    road:'Feel the deep end of this toggle. Your fingers know which way it goes, even in the dark.',
    lesson:'My boy tried it in a mitten. That was the end of the little brass one I’d spent all winter on.',
    choices:[
      {reply:'orders',label:'Let him set the pace',tool:'stormCape',
        answer:'I’ll give him the order book and a very sharp pencil.',
        walk:'He’ll need a mark you can feel through a mitten, too. A raised seam, maybe.',
        later:'Seven a week, he wrote. I asked why seven. He said it was the largest number I could keep up with.'},
      {reply:'class',label:'Show the drovers how',tool:'cloak',
        answer:'He can teach a whole room before dinner. I’ll find a room.',
        walk:'Pass the cord back through the loop. Good. You can sit at the far end and show them that bit.',
        later:'He taught twelve drovers in a morning. They stitched his mark inside their cloaks. Twelve little sheep, all facing left.'}
    ]
  },
  smith:{
    title:'Six knocks',
    greeting:'My sister can recognise my hammer from halfway up the mine. She says I hurry the third blow. She’s right.',
    text:'Six knocks means water in the mine. Yesterday we made six riveting a wheel. My sister got the whole shift out. Now they’re laughing at her.',
    road:'One, two, three. There. I did it again. My left foot’s still in the air on three.',
    lesson:'She taught me to count the quiet between strokes. She could hear a crack before I could see one.',
    choices:[
      {reply:'bell',label:'Give the alarm its own bell',tool:'bellHammer',
        answer:'She gets to choose the note. I’ll take her up to the bell yard.',
        walk:'I’ve got two little test pieces on this cord. Listen. Which one carries further?',
        later:'My sister tried the new bell at noon. The foreman got out first. She’s kept his time chalked up over the forge.'},
      {reply:'rhythm',label:'Change the riveting rhythm',tool:'hammer',
        answer:'Keep the six knocks for her. We can change how we work.',
        walk:'Two quick, three slow. I can manage that if somebody else starts us off.',
        later:'The wheel crew wrote her a song with five beats to a line. She made them sing it twice.'}
    ]
  },
  sailor:{
    title:'A fair tide',
    greeting:'My skiff has had six names. I keep repainting it while I wait for time to take it out.',
    text:'A barge captain offered me a paid berth for the next tide. Or she’ll show me the channel if I take my skiff alongside. I’ve patched sails for years. I’d like to feel one pull.',
    road:'Watch my hands. One turn to hold it still. The next one takes the strain.',
    lesson:'I once mended a sail with my best bootlace. The sail made it home. I lost a boot.',
    choices:[
      {reply:'skiff',label:'Take the skiff out',tool:'lashSpear',
        answer:'Right. I’ll lash the spare oar down before I think of a seventh name.',
        walk:'That tug on the binding is how I test a spar. You can use the same knot on a spear.',
        later:'She waited for me at the bend. In the shallows I had to wait for her. She stood on the tiller shouting and laughing.'},
      {reply:'berth',label:'Sign on for one tide',tool:'spear',
        answer:'I’ll take the pay if she’ll give me a turn at the tiller.',
        walk:'The captain keeps an ash pole by the tiller. Same straight grain I use for a spear.',
        later:'I brought the barge home myself. Spent the whole of my first pay on a chart. There’s a little inlet I want to try alone.'}
    ]
  },
  cobbler:{
    title:'Borrowed boots',
    greeting:'I know every heel on the marsh road except my mother’s. She borrows everybody’s boots.',
    text:'Mother lends borrowed boots to people who come out of the ford with wet feet. They bring the boots back to me, and I don’t know who owns half the pairs. What shall we do?',
    road:'See the little teeth in that heel mark? I cut those for a man who works on wet boards.',
    lesson:'I saw his prints outside our house this morning. I wonder which pair he went home in.',
    choices:[
      {reply:'rack',label:'Put a loan rack by the ford',tool:'reedCoat',
        answer:'I can weave one out of reeds. A low shelf for the little pairs.',
        walk:'Turn the cut ends down. Water slips off them. Try it with a sleeve.',
        later:'The first thing on the rack was a boot I lost as a girl. A wren’s moved in. We’ve put up a second rack.'},
      {reply:'stove',label:'Keep dry pairs by the stove',tool:'leather',
        answer:'I’ve got quilt scraps for the linings. People can wait by the fire while I fit them.',
        walk:'Turn the seam out. I learnt that one by walking home on a blister.',
        later:'Mother pours the tea. I fit the boots. Yesterday someone came in with perfectly dry feet and a cake.'}
    ]
  },
  bowyer:{
    title:'The last stave',
    greeting:'A sentry came to apologise for breaking this shaft. The knot was there when I sold it. I owe him an arrow.',
    text:'One stave left from the old yew by the ferry. I can give the watch a fine long bow. Or cut a pair of short ones for the boat crews to cast lines across the water.',
    road:'Trace the dark ring down the back. It bends around that little eye in the wood.',
    lesson:'I spent a week trying to make my first bow straight. The tree had put a perfectly good bend in it.',
    choices:[
      {reply:'stave',label:'Keep the stave whole',tool:'ringBow',
        answer:'The watch can have it. I’ll ask the sentry to take the first draw.',
        walk:'See where the ring narrows? I’ll need to leave a little extra wood there.',
        later:'The sentry’s first shot took a thread across to the ferry. They hauled a rope back on it. The crews want to borrow him.'},
      {reply:'pair',label:'Make the two boat bows',tool:'bow',
        answer:'A matched pair. I’ll mark them fore and aft so the crews can argue about who gets which.',
        walk:'Try the shorter grip. There’s room to draw under an awning.',
        later:'The skippers exchanged lines at the bend. Then they used them to send a hot pie across in a basket.'}
    ]
  }
};

const choice=(trade,reply)=>stories[trade].choices.find(x=>x.reply===reply);
function effect(w,p,trade,tool){
  const item=RECIPES[tool],when=p.patterns[trade]?'Now':'After the lesson';
  const gate=item.tech&&!w.tech.includes(item.tech)?' Crafting needs '+TECH[item.tech].name+'.':'';
  return when+' · '+item.name+' familiarity +1. May improve quality.'+gate;
}

export function workshopTalk(w,p,c){
  const id=c.trade,s=stories[id],memory=p.workshopTales?.[id];
  if(!memory){
    const choices=s.choices.map(({reply,label,tool})=>({reply,label,detail:effect(w,p,id,tool)}));
    return {line:s.greeting,thread:{title:s.title,text:s.text,choices}};
  }
  const q=choice(id,memory.reply);
  const status=p.patterns[id]?RECIPES[q.tool].name+' familiarity +1.':effect(w,p,id,q.tool);
  return {line:w.day>memory.day?q.later:q.answer,
    thread:{title:s.title,text:'Your advice on day '+memory.day+' · '+q.label+'. '+status,choices:[]}};
}

// Called once, when both the advice and a successful lesson are on file.
// The player can do those in either order. No item, crowns or XP change.
export function applyAdvice(p,trade){
  const memory=p.workshopTales?.[trade];
  if(!memory)return '';
  const {tool}=choice(trade,memory.reply);
  gain(p,0,tool);
  // Saved lesson events keep this wording. Display the pattern bonus in field-notices.
  return ' +1 practice with '+RECIPES[tool].name+'.';
}

// joinRoad checks the day and distance on the authority.
export function advise(w,p,c,reply){
  const id=c.trade,q=choice(id,reply);
  if(!q||p.workshopTales?.[id])return fail('That question is closed.');
  p.workshopTales??={};
  p.workshopTales[id]={reply,day:w.day};
  return pass(q.answer+(p.patterns[id]?applyAdvice(p,id):''));
}

// Only distance actually walked together triggers speech. The short route
// has room for one line. Leave time to read before the arrival notice.
export function roadWords(w,p,c,before){
  const {walked,needed}=p.trek,s=stories[c.trade];
  if(before<5&&walked>=5){
    if(c.trip.hire?.bell)return 'The Marsh Bell rang for three portions. Mind that knot or the clinic’s breakfast ends up in the reeds.';
    if(c.trip.hire)return PLACES[c.trip.to].name+' missed breakfast. They paid me '+c.trip.hire.fee+' crowns to carry their food.';
    return s.road;
  }
  const later=Math.max(24,Math.ceil(needed*.7));
  if(c.trip.end-w.tick>=6*HZ&&before<later&&walked>=later){
    return choice(c.trade,p.workshopTales?.[c.trade]?.reply)?.walk??s.lesson;
  }
  return '';
}

export function validAdvice(w,p){
  const tales=p.workshopTales;
  if(tales===undefined)return true;
  if(!tales||typeof tales!=='object'||Array.isArray(tales))return false;
  return Object.entries(tales).every(([trade,m])=>{
    if(!Object.hasOwn(GUILDS,trade)||!m||Object.keys(m).length!==2||
      !Number.isSafeInteger(m.day)||m.day<1||m.day>w.day)return false;
    const q=choice(trade,m.reply);
    if(!q)return false;
    const n=p.practice[q.tool]??0;
    return Number.isSafeInteger(n)&&n>=(p.patterns[trade]?1:0)&&n<Number.MAX_SAFE_INTEGER;
  });
}
