// Subdivided head from scripts/exile-blender-face.py. Decode once and
// share the centreline across both halves. Hair, eyelids and the jaw
// follow the final profile in appearance.js.
import { count, encoded, streetCount, streetEncoded } from './facial-surface.js';
import { hash, sat, lerp, mix, tint, weight } from './forms.js';
import { features, streetFeatures } from './features.js';
import { carve, midface } from './midface.js';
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
function model(data){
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
    // Larger colour fields read at conversation distance. Keep the
    // capillary flush under both cheeks, across the bridge and ears.
    const apple=front*band(x-.046,.04)*band(y-1.64,.028);
    const temple=front*band(x-.071,.032)*band(y-1.673,.054);
    const muzzle=front*band(x,.059)*band(y-1.595,.03);
    const mandible=front*fade((1.611-y)/.037);
    const outline=fade((x-.049)/.047);
    const root=front*band(x-.018,.012)*band(y-1.675,.023);
    const shade=1.04-.179*fade((1.631-y)/.085)-.419*orbit*(.56+.44*fade((x-.008)/.02))-.142*root
      -.185*fade((.042-z)/.081)-.174*bridge*fade((1.634-y)/.012)
      -.196*band(y-1.584,.008)*band(x,.034)*front+.147*arch-.144*temple-.102*outline
      +.084*front*band(x,.044)*band(y-1.696,.025);
    Object.assign(row,{front,apple,temple,mandible,muzzle,outline,side,cheek,chin,bridge,grin,orbit,cheekPad,hollow,chinPad,groove,
      underEye,tip,philtrum,corner,drop,arch,mouth,bow,shade,radix,wing,columella,nostril,noseBase,
      jawAngle,cleft,alarFold,lowerLip,topLip,chinFold,philtralRidge,
      wide:fade((1.622-y)/.055),smile:grin*fade(x/.027),
      orbitShift:.035*orbit*fade(x/.019),hairline:1.649+.088*fade((z+.012)/.118)});
  }
  return data;
}
const detailed=model(carve(unpack(count,encoded))),street=model(unpack(streetCount,streetEncoded));

export function portrait(g,p,j,tier='portrait'){
  const data=tier==='portrait'?detailed:street;
  const first=g.xyz.length/3,age=fade((p.age-24)/44);
  const face=p.likeness;
  const sideBias=hash(p.seed+'/expression')/4294967296-.5;
  // Work in linear colour relative to the traveller's own complexion.
  // A fixed pink swatch used to wash out very dark skin.
  const [red,green,blue]=tint(p.skin,1);
  const skin=[red*1.039,green*1.044,blue*1.142];
  const blush=[red*1.169,green*.534,blue*.827];
  const lip=[red*.919+.023,green*(p.female?.437:.491),blue*.83+.012];
  const brow=mix(p.hair,0x1b1119,p.age>45?.746:.589);
  const mouth=mix(0x250f18,p.skin,.025);
  const scalp=p.style==='shaved'?mix(p.skin,brow,.476):null;
  const underLip=mix(lip,skin,.61);
  const jaw=p.jaw*(p.female?.933:.996);
  const volume=(p.female?.0011:.00058)-.00113-.0036*age+.00056*face.malar;
  const fullness=p.lipHeight*(p.female?.924:.877);
  for(const row of data.rows){
    const {x,y,z,slot,cheek,side,wide,grin,bridge,orbitShift,chin,smile,
      cheekPad,hollow,chinPad,arch,groove,underEye,tip,philtrum,corner,drop,bow}=row;
    const adjust=(p.cheek-1)*cheek*side+(jaw-1)*wide*side;
    const contour=.00424*row.jawAngle*(.15+1.31*face.angle)-.00481*row.outline*cheek
      +row.outline*wide*(age*.0038);
    const boneWidth=1+adjust*(1-grin)+grin*.738*(p.lipWidth/.0307-1)+bridge*.67*(p.noseWidth-1);
    const X=x*boneWidth+orbitShift*(p.eyes-1)+contour+.00082*row.wing*face.wing;
    const seam=band(y-1.5964,.0035)*row.mouth;
    const Y=y+chin*p.chin+grin*(y-1.597)*(fullness-1)-seam*(y-1.5964)*.314+smile*(p.smile+.00021-.0012*age)
      +.00065*bow*face.cupid*(1-.81*seam)+.00059*seam*band(x,.0058)-.0058*age*row.apple-.00251*chinPad
      +(.00091*face.turn-.00121*age-.00073)*row.noseBase-.0011*row.columella;
    const Z=z+bridge*(tier==='distant'?(p.nose-1)*.048-.0052:(p.nose-1)*.094)+volume*cheekPad-hollow*(.00473+.0032*age)
      -.00356*row.temple-.0042*row.outline*row.front+.00161*row.mandible+.00134*arch
      +chinPad*((p.female?.0012:.0023)+.001*face.chin)-groove*(.00181+.00306*age)
      -.0019*row.chinFold-((face.cleft??face.mark==='cleft')?.00216:0)*row.cleft
      +(.00131+.00112*face.ridge)*row.radix+.00297*row.wing-.0011*row.nostril+.00166*row.columella-.00117*row.alarFold
      +.00083*row.philtralRidge+.00128*row.lowerLip+.00072*row.topLip
      +(age*.00291+.00071)*underEye-.00076*philtrum+tip*.00216
      -.0006*row.mouth;
    const glow=age*.381;
    const tinting=row.apple*(p.female?.579:.457)*(.822-glow)+.263*tip
      +.23*row.wing+.14*underEye+.183*row.orbit+.172*bridge;
    let colour=skin,shade=row.shade-(.137+.328*age)*underEye+.147*cheekPad-(.071+.347*age)*groove
      -.154*corner-.144*row.nostril+.21*row.wing+.183*row.tip-.196*row.alarFold-.145*philtrum-.045*row.chinFold;
    shade*=1-(p.hat==='none'?.176:.283)*fade((y-1.684)/.049)*row.front;
    shade*=1-(p.beard?.484:0)*row.mandible;
    shade*=1-.038*row.mandible-(.119+.163*age)*hollow;
    if(!slot)shade*=1+.026*Math.sin(1318*x+942*y)*Math.cos(1459*y);
    if(slot&&data===street){
      // At a distance, indicate a crease. The close guild version fits
      // a separate curved edge over these much larger triangles.
      if(slot===2)colour=mix(skin,mouth,tier==='street'?.13:.58);
    }else if(slot){
      colour=underLip;
      shade*=slot===2?.81:slot===1?1.006:.964;
    }else if(scalp&&y>row.hairline)colour=scalp;
    else{
      const warm=sat(tinting);
      const cool=(.148*row.temple+.23*row.orbit+
        (p.female?.123:.502)*row.mandible+.131*hollow+.096*row.outline+.111*age*underEye);
      colour=mix(skin,blush,warm);
      colour[0]*=1-.389*cool;
      colour[1]*=1-.225*cool;
      colour[2]*=1+.351*cool;
    }
    const bone=corner>.017?weight(drop>.5?j.jaw:j.head,j.smile,corner)
      :drop>.007?weight(j.head,j.jaw,drop)
      :row.apple>.02?weight(j.head,j.cheek,row.apple):j.head;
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
  g.tones.push([first,g.xyz.length/3,1]);
  const cast=data.relief(g.xyz,first*3);
  const patch=data===detailed?midface(g,p,j,first,detailed,skin,lip,sideBias,age):null;
  const depth=(x,y,sample)=>(p.quality==='high'&&patch?patch(x,y,sample):cast(x,y,sample)??patch?.(x,y,sample))??.096;
  if(tier==='street')g.detail(()=>streetFeatures(g,p,j,lip,brow,depth));
  else features(g,p,j,lip,brow,depth,sideBias,age);
  return depth;
}
