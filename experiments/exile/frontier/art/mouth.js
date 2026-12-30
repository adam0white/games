// The jaw opens behind a pair of independently mobile lip margins.
// Both share a commissure. It follows part of the jaw's downward arc.
// Keep the controls continuous through blends between speech contacts.
export function mouth(b,voice,smile,word,round,spread,accent,breath,warm,concerned,strain,profile,oda){
  const seal=voice?.seal||0,bite=voice?.bite||0;
  const open=word*(1-seal)*(1-.69*bite);
  const purse=round*(1-seal)*(1-.81*bite),stretch=spread*(1-seal);
  const wide=open*(1-.462*purse);
  const press=Math.max(0,1-8*open-bite-purse);
  const pull=smile*(1-.746*purse-.429*open);
  const side=voice?.side||0;
  b.smile.position.y=.036+pull+.00031*breath-.0059*purse-.00628*open+
    accent*(warm?.00078:concerned?-.00071:.00013);
  b.smile.scale.x=1+pull*12.77-.365*purse+.118*stretch-.046*open-.021*seal;
  b.smile.position.z=.093+.00611*purse-.00356*stretch-.00161*open-.641*pull;
  b.smile.rotation.z=side*(accent*(warm?.03:concerned?-.023:.014)+4.17*pull)*(1-.77*purse);
  // Keep the corners high on spread vowels and on the labiodental
  // contact. Let the chin carry less of the opening than the lips.
  const travel=oda?1-.24*stretch-.24*open+.12*purse*open:1;
  if(oda){
    b.smile.position.y+=.0017*stretch+.0034*bite+.0016*open+.0009*purse;
    b.smile.scale.x+=.059*purse-.066*stretch;
  }
  const hinge=(voice?.phrase?voice.jaw??word:word)*(1-seal)*(1-.69*bite)*travel;
  const tongue=(voice?.tongue||0)*(1-Math.max(seal,bite));
  const liftTip=Math.min(1,tongue/.45),dental=Math.max(0,(tongue-.45)/.55);
  const room=Math.min(1,dental*1.94);
  b.jaw.rotation.x=strain?.049:Math.max(.154*hinge+.045*purse+.011*bite,.058*room*room*(3-2*room));
  if(!b.lip)return;
  // Narrow and bring the lips forward for rounded vowels. Spread and
  // retract for E. Roll the lower margin under the upper teeth for F/V.
  const lift=wide*(.00189+.00219*stretch)+.00265*bite;
  b.lip.position.y=.035+lift-.00175*purse-.00034*seal-(warm?.000654:.000346)*press;
  b.lip.position.z=.1+.00444*purse-.00138*stretch+.00056*bite+.00043*seal;
  b.lip.scale.x=1-.385*purse+.117*stretch-.017*seal;
  b.lip.scale.y=1+.096*purse-.087*stretch-(warm?.043:0)-.054*wide-.136*seal;
  b.lip.rotation.x=-.071*lift/.004+.156*purse;
  b.lower.position.y=-.030+.000341*press+.00053*seal-.00054*bite+.00121*purse-.00047*wide;
  b.lower.position.z=.093+.00886*purse-.00522*bite-.00067*stretch+.00057*seal;
  b.lower.scale.x=1-.382*purse+.108*stretch-.023*seal;
  b.lower.scale.y=1+.097*purse-.064*stretch-.159*seal-.049*wide;
  b.lower.rotation.x=-.327*bite-.156*purse;
  if(oda){
    // The lower vermilion is already set back. Follow the upper
    // margin on a pucker and meet the incisors without passing them.
    b.lower.position.z+=.0021*bite-.0031*purse+.00063*dental;
    // At small jaw angles the lower lip has less hinge travel.
    b.lower.position.z-=.00163*purse*(1-open)**2;
    b.lip.position.z-=.0017*purse;
  }
  // Close from both sides on rounded vowels. Compression follows the
  // distance between the wet margins. A small central aperture remains.
  const gap=Math.max(0,.099*b.jaw.rotation.x+lift-.00439*purse-.00191*bite-.00031);
  // Keep the wet margins forward as they meet. The upper sides
  // descend further than the lower sides rise on a rounded vowel.
  const squeeze=gap*(.096+1.092*purse+.327*bite);
  b.lipWing.scale.x=b.lowerWing.scale.x=1-.274*purse;
  b.lipWing.position.y=-(.529+.049*purse)*squeeze;
  b.lowerWing.position.y=(.497-.049*purse)*squeeze;
  b.lipWing.position.z=.0003*purse;
  b.lowerWing.position.z=.00121*purse;
  if(!b.tongue)return;
  // The blade lifts behind the upper incisors on L, T, D and N.
  // For TH it flattens and advances into the gap. Compensate for
  // jaw travel to keep the tip below the incisal edge while opening.
  const floor=-.041+.00508*open+.00279*stretch-.00319*purse;
  const back=.0748+.00366*open-.00382*purse+.00241*stretch;
  const arc=.0104+.055*((profile?.depth??1)-1);
  b.tongue.position.y=floor+liftTip*(-.031+.051*b.jaw.rotation.x-floor)-dental*(.00393+arc*(1-dental)-.00038*dental**3);
  b.tongue.position.z=back+liftTip*(.0801-back)+.0147*dental;
  b.tongue.rotation.x=-.13*stretch-.282*bite+.276*open*(1-liftTip)-.518*liftTip+.347*dental+.068*dental**4;
  b.tongue.scale.x=1-.094*purse-.127*liftTip-.131*dental+.274*open*(1-liftTip);
}
