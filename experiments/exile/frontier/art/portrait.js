// Subdivided head from scripts/exile-blender-face.py. Decode once and
// share the centreline across both halves. Hair, eyelids and the jaw
// follow the final profile in appearance.js.
import { count, encoded, streetCount, streetEncoded } from './facial-surface.js';
import { hash, sat, lerp, mix, tint, weight } from './forms.js';
import { dark } from './cloth.js';
import { features, streetFeatures } from './features.js';
import { unpack, projection } from './sculpture.js';

function fade(t){
  const q=sat(t);
  return q*q*(3-2*q);
}
function band(c,r){
  return fade(1-Math.abs(c)/r);
}

// The masks are independent of the actor. Compute them once for each
// Blender surface. Use positions, rather than vertex order, at both LODs.
function model(count,encoded){
  const data=unpack(count,encoded);
  data.relief=projection(data,q=>[q.x,q.y,q.z],1.568,.01,18,.071,1);
  for(const row of data.rows){
    const {x,y,z}=row;
    const front=fade((z-.034)/.067),side=fade(x/.052);
    const cheek=band(y-1.647,.037),chin=fade((1.59-y)/.048);
    const bridge=band(y-1.631,.044)*fade((.026-x)/.014)*front;
    const grin=band(y-1.597,.022)*fade((.053-x)/.025)*front;
    const orbit=band(y-1.669,.027)*fade((.071-x)/.023)*front;
    const cheekPad=front*band(x-.046,.032)*band(y-1.642,.037);
    const hollow=front*band(x-.055,.029)*band(y-1.601,.043);
    const chinPad=front*band(y-1.567,.019)*band(x,.046);
    const groove=front*band(y-1.608,.023)*band(x-(.025-(y-1.609)*.51),.0095);
    const underEye=front*band(y-1.656,.011)*band(x-.037,.025);
    const tip=front*band(x,.016)*band(y-1.634,.013);
    const philtrum=front*band(y-1.610,.012)*band(x,.011);
    const hinge=fade((1.627-y)/.07)*fade((z-.008)/.073);
    const corner=band(x-.028,.021)*grin;
    const drop=lerp(hinge,fade((1.5971-y)/.0017),grin);
    const arch=band(y-1.687,.018)*fade((x-.006)/.016)*fade((.074-x)/.026)*front;
    const radix=front*band(y-1.648,.029)*band(x,.015);
    const wing=front*band(x-.014,.012)*band(y-1.626,.013);
    const columella=front*band(y-1.623,.014)*band(x,.0065);
    const nostril=front*band(y-1.623,.009)*band(x-.010,.007);
    const noseBase=front*band(y-1.628,.021)*fade((.029-x)/.016);
    const jawAngle=side*band(y-1.586,.056)*fade((.09-z)/.05);
    const cleft=front*band(y-1.569,.009)*band(x,.009);
    const alarFold=front*band(y-1.627,.011)*band(x-(.019-(y-1.627)*.22),.0061);
    const lowerLip=front*band(y-1.593,.007)*band(x,.024);
    const topLip=front*band(y-1.602,.006)*band(x,.026);
    const chinFold=front*band(y-1.584,.008)*band(x,.033);
    const philtralRidge=front*band(y-1.611,.009)*band(x-.006,.005);
    const mouth=grin*fade((.034-x)/.014);
    // Preserve a rounded vermilion border at the corners, with a small
    // dip between the two peaks of the upper lip.
    const bow=mouth*(band(x-.0075,.008)-band(x,.006)*.6);
    const shade=1.04-.179*fade((1.631-y)/.085)-.33*orbit*(.56+.44*fade((x-.008)/.02))
      -.185*fade((.042-z)/.081)-.174*bridge*fade((1.634-y)/.012)
      -.17*band(y-1.584,.008)*band(x,.034)*front+.064*arch;
    Object.assign(row,{side,cheek,chin,bridge,grin,orbit,cheekPad,hollow,chinPad,groove,
      underEye,tip,philtrum,corner,drop,arch,mouth,bow,shade,radix,wing,columella,nostril,noseBase,
      jawAngle,cleft,alarFold,lowerLip,topLip,chinFold,philtralRidge,
      wide:fade((1.622-y)/.055),smile:grin*fade(x/.027),
      orbitShift:.035*orbit*fade(x/.019),hairline:1.649+.088*fade((z+.012)/.118)});
  }
  return data;
}
const detailed=model(count,encoded),street=model(streetCount,streetEncoded);

export function portrait(g,p,j,tier='portrait'){
  const data=tier==='portrait'?detailed:street;
  const first=g.xyz.length/3,age=fade((p.age-28)/49),style=p.emphasis;
  const face=p.likeness;
  const sideBias=hash(p.seed+'/expression')/4294967296-.5;
  // Work in linear colour relative to the traveller's own complexion.
  // A fixed pink swatch used to wash out very dark skin.
  const [red,green,blue]=tint(p.skin,1);
  const skin=[red,green,blue];
  const blush=[red*1.14,green*.61,blue*.74];
  const lip=[red*.862+.018,green*((p.female?.492:.611)-.061*style),blue*.711+.007];
  const brow=mix(p.hair,dark,p.age>40?.76:.46);
  const mouth=mix(0x401f1e,p.skin,.081);
  const scalp=p.style==='shaved'?mix(p.skin,brow,.476):null;
  const lower=tint(lip,1.124),upper=tint(lip,.819);
  const jaw=p.jaw*(p.female?.872:.958);
  const volume=(p.female?.0026:.0012)+.0033*style-.0021*age+.001*face.malar;
  const fullness=p.lipHeight*(p.female?1.044:.985)+.103*style;
  for(const row of data.rows){
    const {x,y,z,slot,cheek,side,wide,grin,bridge,orbitShift,chin,smile,
      cheekPad,hollow,chinPad,arch,groove,underEye,tip,philtrum,corner,drop,bow}=row;
    const adjust=(p.cheek-1)*cheek*side+(jaw-1)*wide*side;
    const X=x*(1+adjust*(1-grin)+grin*.747*(p.lipWidth/.0307-1)+bridge*.812*(p.noseWidth-1)
      -style*.052*wide*side)+orbitShift*(p.eyes-1)+.0045*row.jawAngle*face.angle
      +.001*row.wing*face.wing;
    const seam=band(y-1.5964,.0035)*row.mouth;
    const Y=y+chin*p.chin+grin*(y-1.597)*(fullness-1)-seam*(y-1.5964)*.314+smile*(p.smile+.0011+.0014*style)
      +.00065*bow*face.cupid*(1-.81*seam)+.00059*seam*band(x,.0058)-.0015*age*cheekPad+.001*face.turn*row.noseBase-.0011*row.columella;
    const Z=z+bridge*(p.nose-1)*.094+volume*cheekPad-hollow*(.00169+.0019*age-.002*style)
      +chinPad*((p.female?.0012:.0023)+.001*face.chin)-groove*(.00117+.00219*age)
      -.00154*row.chinFold-((face.cleft??face.mark==='cleft')?.00216:0)*row.cleft
      +.001*face.ridge*row.radix+.00311*row.wing-.00194*row.nostril+.00166*row.columella-.00251*row.alarFold
      +.00083*row.philtralRidge+.00079*row.lowerLip+.00047*row.topLip
      +.00097*underEye-.0009*philtrum+tip*(.00233-.0045*style)
      +(slot===1?.00058:slot===3?.00034:slot===2?-.00048:0)*row.mouth;
    let colour=skin,shade=row.shade-(.074+.194*age)*underEye+.084*cheekPad-(.051+.19*age)*groove
      -.097*corner-.185*row.nostril+.141*row.wing+.079*row.tip-.182*row.alarFold-.071*philtrum-.081*row.chinFold;
    if(!slot)shade*=1+.026*Math.sin(1318*x+942*y)*Math.cos(1459*y);
    if(slot&&data===street){
      // At a distance, indicate a crease. The close guild version fits
      // a separate curved edge over these much larger triangles.
      if(slot===2)colour=mix(skin,mouth,tier==='street'?.13:.58);
    }else if(slot){
      colour=slot===2?mouth:slot===1?lower:upper;
      shade=slot===2?.804:slot===1?.891+.176*band(y-1.593,.003):.96-.104*corner;
    }else if(scalp&&y>row.hairline)colour=scalp;
    else if(cheekPad||bridge||underEye){
      colour=mix(skin,blush,cheekPad*((p.female?.373:.306)+.305*style)+.173*bridge+.157*underEye);
    }
    const bone=corner>.017?weight(drop>.5?j.jaw:j.head,j.smile,corner)
      :drop>.007?weight(j.head,j.jaw,drop):j.head;
    const bias=(.00091*sideBias+.001*face.slant)*smile;
    const id=g.v(X,Y+bias,Z,colour,shade,arch>.01?weight(j.head,j.brow1,arch):bone);
    if(g.sheen)g.sheen[id]=slot===1?14:slot===2?0:5;
    if(x){
      g.v(-X,Y-bias,Z,colour,shade,arch>.01?weight(j.head,j['brow-1'],arch):bone);
      if(g.sheen)g.sheen[id+1]=g.sheen[id];
    }
  }
  for(const i of data.index)g.index.push(first+i);
  if(tier==='distant')return;
  const cast=data.relief(g.xyz,first*3);
  const depth=(x,y)=>cast(x,y)??.096;
  if(tier==='street')g.detail(()=>streetFeatures(g,p,j,lip,brow,depth));
  else features(g,p,j,lip,brow,depth);
  return depth;
}
