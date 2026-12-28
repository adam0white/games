// Shape a syllable in the speaker's own face. The corner muscle shares
// both lips. The upper lip can lift independently and the lower lip rolls
// over the teeth for F/V. The tongue and lower lip inherit the jaw hinge.
export function mouth(b,voice,smile,word,round,spread,accent,breath,warm,concerned,strain){
  const seal=voice?.seal||0,bite=voice?.bite||0;
  const open=word*(1-seal)*(1-.44*bite);
  const roundness=round*(1-seal),stretch=spread*(1-seal);
  const purse=roundness*(1-.78*bite);
  b.smile.position.y=.036+smile+.00044*breath-.00192*purse-.00147*open+
    accent*(warm?.00057:concerned?-.00039:0);
  b.smile.scale.x=1+smile*8.3-.337*purse+.119*stretch-.059*open;
  b.smile.position.z=.093+.0059*purse-.0028*stretch-(warm?.00129:0);
  b.smile.rotation.z=voice?voice.side*accent*(warm?.026:.017):0;
  b.jaw.rotation.x=strain?.049:.186*open+.018*purse+.018*bite;
  if(!b.lip)return;
  const lift=open*(.00182+.00267*stretch)+.00244*bite;
  b.lip.position.y=.035+lift-.0011*purse-.00012*seal;
  b.lip.position.z=.1+.0048*purse-.00134*stretch+.00067*bite;
  b.lip.scale.x=1-.233*purse+.109*stretch;
  b.lip.scale.y=1+.144*purse-.187*stretch-(warm?.062:0)-.081*open;
  b.lip.rotation.x=-.083*lift/.004;
  b.lower.position.y=-.030+.00011*seal+.00098*bite+.0008*purse-.0011*open;
  b.lower.position.z=.093+.0044*purse-.0037*bite-.00081*stretch;
  b.lower.scale.x=1-.261*purse+.104*stretch;
  b.lower.scale.y=1+.189*purse-.146*stretch+.071*seal;
  b.lower.rotation.x=-.234*bite+.096*purse;
  if(!b.tongue)return;
  b.tongue.position.y=-.041+.00932*open+.0023*stretch;
  b.tongue.position.z=.076-.0028*purse+.0015*stretch;
  b.tongue.rotation.x=-.11*stretch-.24*bite;
  b.tongue.scale.setScalar(Math.min(1,open*2.109));
}
