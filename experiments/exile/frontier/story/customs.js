// The name is the only benefit carried into a new valley. A source
// household earns its options in coat.js. The solo worker checks them.
export const CUSTOMS={
  seam:{name:'Travel stitch',icon:'craft',
    detail:'Spend 1 wool and 1 yarrow to mend a coat or line it when cold. Look in Pack for Warmth +25.'},
  bundle:{name:'Split payments',icon:'basket',
    detail:'Pay back a wool loan one roll at a time.'},
  tell:{name:'The passenger’s account',icon:'book',
    detail:'Hear the passenger’s side of the ferry crossing and the fire.'}
};
export const customId=id=>typeof id==='string'&&Object.hasOwn(CUSTOMS,id);
