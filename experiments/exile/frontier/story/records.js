// A public decision survives its witness. The account can support a
// claim, never consent to a relationship, a personal errand or a bargain.
const papers={
  mara:'Folded into the cart ledger, a sheet still gritty with river sand.',
  ivo:'The crossing book has dried in a fan. One page is marked with blue thread.',
  nell:'A note in the mill book, pencilled between two flour deliveries.',
  tam:'Letters punched into a narrow strip of tin.',
  sefa:'A copy in the toll book. Each correction carries the same small star.',
  varric:'Two cups in the cupboard. One bears the weight of a rolled statement.',
  oda:'A page of accounts, tied to the barn key with a lock of wool.',
  ren:'The ink has bled where the paper touched the bottom of the boat.',
};

const recordName={opening:'the cart ledger',bread:'the grain roll',river:'the flood register',crown:'the court roll',inquest:'the tally book',trail:'the road book'};
export function filedMission(q,name,site){
  return {...q,record:true,text:name+' died. Read '+recordName[q.id]+' at '+site+'.'};
}
export const publicMission=id=>Object.hasOwn(recordName,id);

const note={
  grain:'Four sacks for the road. Three for the camp. The guild crosses the cart and the case off the list.',
  cart:'The guild takes the load. After you mend the wheel, the camp lists your household for free passage.',
  case:'The case opens. One line in your father’s hand reads “Open the mill gate. Let the low fields take the water.”',
  hour:'A second copy of the toll book proves the bell rang after the hour on the charge.',
  order:'Two hands on the same sheet. Your father gave the order. Varric signed for the key.',
  ring:'The flattened edge matches a dent in the gate. The clerk files the ring beside the charge.',
  assembly:'The order goes on the court door. The families take their seats on the steps.',
  reign:'On the keep steps you swear to answer to the assembly. Nobody moves until you sign.',
};
export function paper(q,founder){
  const firstCrown=founder&&q.npc==='varric';
  const choices=q.choices.filter(o=>!(firstCrown&&o.ending==='compact')).map(o=>{
    const detail=firstCrown&&q.stage==='charge'?'Add this evidence to the court roll.':o.detail;
    const message=((firstCrown||q.id==='opening')&&note[o.key])||
      'You enter “'+o.label+'” in '+recordName[q.id]+'. The seal goes beside your name.';
    return {...o,detail,message};
  });
  return {...q,choices,record:true,text:papers[q.npc]+'\n\n“'+q.text+'”'};
}
