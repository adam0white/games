// The posts and their patterns are fixed. Each valley supplies its own
// craftspeople, roads and prices. A household remembers who taught it.
import { roll } from './valley.js';

export function workshopName(seed,id){
  const names=GUILDS[id].names;
  return names[Math.floor(roll(seed,id,'name')*names.length)];
}
export const GUILDS={
  joiner:{
    site:'camp',role:'Joiner',color:'#9d522e',sex:'female',names:['Tamsin','Cora','Senna','Lisbet'],
    life:'The roof of my house washed up here. Two of the joints still held.',
    teaching:'See how the grain forks at that knot? Turn the blade with it. You can cut a hinge that way without a scrap of iron.',
    specialty:'wood',pattern:'hingeAxe'
  },
  tailor:{
    site:'hill',role:'Tailor',color:'#7d4b6c',sex:'male',names:['Keir','Bran','Lewin','Dov'],
    life:'My boy counted the sheep twice and charged me for every one. I told him to keep the extra wool.',
    teaching:'Over one shoulder, under the other. My boy can put his bad arm through this cloak all by himself.',
    specialty:'wool',pattern:'stormCape'
  },
  smith:{
    site:'mine',role:'Smith',color:'#486482',sex:'male',names:['Cedric','Eben','Giles','Edric'],
    life:'My sister and I used to ring the anvil before each shift. Now we have a bell for that. I miss the racket.',
    teaching:'Each face has its own ring. A dull note means you’ve found a fault. I put my sister’s mark on the good ones.',
    specialty:'iron',pattern:'bellHammer'
  },
  sailor:{
    site:'harbour',role:'Sailmaker',color:'#337474',sex:'female',names:['Minta','Zoya','Jori','Elka'],
    life:'One day of fair wind and I’d be on my own boat. There’s always one more sail to patch.',
    teaching:'Binding is the trick. Try to snap the shaft now. The cord holds the two halves under tension.',
    specialty:'rope',pattern:'lashSpear'
  },
  cobbler:{
    site:'marsh',role:'Cobbler',color:'#627645',sex:'female',names:['Sila','Gwynn','Bronte','Freya'],
    life:'I can tell you who walked the marsh road by the shape of their heels. Except my own mother. She borrows everybody’s boots.',
    teaching:'Stitch from the inside. The reeds wear through the first layer, and the lining stays dry all winter.',
    specialty:'herb',pattern:'reedCoat'
  },
  bowyer:{
    site:'crossing',role:'Bowyer',color:'#b67e36',sex:'male',names:['Willem','Tobias','Hugh','Lute'],
    life:'I trade yew for feathers with the watch. They send me the arrows that broke so I can see what went wrong.',
    teaching:'Look down the back. You should see one unbroken ring of wood from tip to tip. Follow it even where the stave bends.',
    specialty:'fish',pattern:'ringBow'
  }
};
export const TRADES=Object.keys(GUILDS);
