// Distances are millimetres in the unscaled head. The identity follows
// the person. Inheriting the same workshop does not copy the last face.
import { random } from './forms.js';
import { eyeShades } from '../faces.js';

// For each founder, span adjusts the half width of the lips. Corner
// height and incisor edge also use millimetres. Upper and lower adjust
// height separately. Curve controls the seam and warm the greeting.
const originals={
  // High left brow with a break, long nose and an off-centre smile.
  mara:{lips:{span:.32,upper:.98,lower:1,curve:1.13,corner:.66,edge:.18,warm:1},
    open:1.011,tilt:.00095,fold:.00012,ridge:3.2,turn:-2.1,wing:1.1,chin:1.6,angle:-.43,malar:2.5,
    arch:2.6,slope:-1.3,brow:.93,mouth:1.10,cupid:.78,slant:1.56,mark:'brow',iris:0x466d61},
  // A high cheek line and a short, upturned tip.
  ivo:{lips:{span:1.16,upper:.93,lower:.91,curve:.39,corner:-.87,edge:-.42,warm:.75},
    open:.928,tilt:-.00101,fold:-.00124,ridge:-1.7,turn:2.8,wing:-1,chin:-1,angle:.34,malar:1.8,
    arch:-1.2,slope:-1.8,brow:1.24,mouth:.92,cupid:1.44,slant:-1.1,mark:'cheek',iris:0x587b7a},
  nell:{lips:{span:-.38,upper:1.07,lower:.9,curve:1.27,corner:1.23,edge:.29,warm:1.09},
    open:1.09,tilt:.00188,fold:.00023,ridge:-2.1,turn:3.4,wing:.42,chin:1.1,angle:-.84,malar:3.1,
    arch:3.4,slope:1.9,brow:.71,mouth:.89,cupid:1.26,slant:.51,mark:'mole',iris:0x697133},
  // A flattened bridge, wider alae and straight, heavy brows.
  tam:{lips:{span:-.06,upper:.93,lower:.96,curve:.13,corner:-.36,edge:-.52,warm:.68},
    open:.879,tilt:.00031,fold:-.0017,ridge:1.1,turn:-.7,wing:2.7,chin:2.9,angle:.94,malar:-1.1,
    arch:-1.4,slope:-2.4,brow:1.38,mouth:1.12,cupid:.34,slant:-.81,mark:'brow',iris:0x507a88},
  sefa:{lips:{span:-.71,upper:1.06,lower:1.01,curve:.54,corner:.71,edge:-.21,warm:.84},
    open:.991,tilt:.0021,fold:-.00089,ridge:1.8,turn:-2.7,wing:-.91,chin:-1.4,angle:-.26,malar:1.2,
    arch:1.76,slope:.4,brow:1.16,mouth:1.03,cupid:.71,slant:-1.52,mark:'lip',iris:0x77411c},
  varric:{lips:{span:.95,upper:.91,lower:.96,curve:.69,corner:-1.64,edge:-.24,warm:.51},
    open:.862,tilt:.00148,fold:-.00115,ridge:4.4,turn:-3.3,wing:1.3,chin:3.3,angle:.82,malar:-1.7,
    arch:-.4,slope:2.3,brow:1.19,mouth:.94,cupid:.49,slant:.7,mark:'cleft',iris:0x566979},
  oda:{lips:{span:.61,upper:.96,lower:.93,curve:.76,corner:.72,edge:-.87,warm:1.03},
    open:.84,tilt:-.00112,fold:-.00068,ridge:3.8,turn:-3.7,wing:.4,chin:4.5,angle:-.58,malar:-2,
    arch:.72,slope:-1.9,brow:.91,mouth:1.12,cupid:.81,slant:-.46,mark:'mole',iris:0x655427},
  ren:{lips:{span:1.91,upper:.98,lower:.89,curve:.72,corner:-1.06,edge:.14,warm:.87},
    open:.981,tilt:.00064,fold:.00087,ridge:-1.6,turn:1.5,wing:2,chin:-1.3,angle:-.64,malar:1.4,
    arch:.23,slope:.77,brow:.74,mouth:1.03,cupid:1.21,slant:1.3,mark:'cleft',iris:0x704b24}
};

// The first eight adults have individual proportions. Keep the same
// measurements when the king becomes a brother, including after a load.
const measurements={
  // spacing, jaw, cheek, projection, nose width, lip width and fullness
  mara:   [.996,.969,.985,1.025,.994,.0282,1.025],
  ivo:    [1.02,1.036,.968,.96,.964,.031,1.086],
  nell:   [.983,.991,1,.945,.96,.0312,1.116],
  tam:    [1.057,1.041,.983,.992,1.094,.03,.86],
  sefa:   [1.016,.969,1.017,1.041,1.009,.0294,1.13],
  varric: [.96,1.019,.991,1.058,.949,.029,.874],
  oda:    [1.04,1.06,1.011,1.071,.973,.0258,.844],
  ren:    [1.014,.917,.959,.952,1.057,.0287,1.187]
};

export function likeness(p){
  const id=p.identity??p.seed;
  const rand=random(id+'/likeness');
  const shape=Object.hasOwn(originals,id)&&p.role!=='hero'?originals[id]:{
    ridge:rand()*6-2.1,turn:rand()*5.4-2.9,wing:rand()*3-1.42,chin:rand()*4.4-2.2,
    angle:rand()*1.46-.77,malar:rand()*4.3-1.9,arch:rand()*4.6-1.37,slope:rand()*4.1-2,
    brow:.73+rand()*.46,mouth:.921+rand()*.167,cupid:.61+rand()*.69,slant:rand()*1.83-.96,
    mark:['','', 'mole','cleft','lip','cheek','',''][Math.floor(rand()*8)],iris:p.iris
  };
  if(p.role!=='hero'&&Object.hasOwn(measurements,id)){
    [p.eyes,p.jaw,p.cheek,p.nose,p.noseWidth,p.lipWidth,p.lipHeight]=measurements[id];
  }else{
    p.cheek=.986+.48*(p.cheek-1);
    p.jaw=1+.726*(p.jaw-1);
  }
  if(p.role==='hero'&&p.seat)fit(p,shape);
  p.likeness=shape;
  p.iris=shape.iris;
  p.lipWidth*=shape.mouth*1.174;
  p.lipHeight*=.936;
  p.chin-=.00274;
  p.cheek*=.983;
  p.jaw*=1.019;
  p.noseWidth*=.943;
  const age=Math.min(1,Math.max(0,(p.age-30)/40));
  p.eyeHeight=(shape.open??p.profile?.open??1)*.01154*
    ((p.female?1:.945)-age*.105+.008*shape.arch);
  p.eyeHeight+=.287*Math.max(0,.0112-p.eyeHeight);
}

// The head and its fitted parts are constructed from the same landmarks.
// Never change the shared shape table or an existing cast member.
function fit(p,m){
  m.iris=eyeShades[p.eyeShade][1];
  switch(p.browCut){
    case 1:m.brow=1.34;m.arch=.41;p.brow=-.0025;break;
    case 2:m.brow=.93;m.arch=-1.75;m.slope=-.8;p.brow=0;break;
    case 3:m.brow=.91;m.arch=3.54;m.slope=1.2;p.brow=.0019;break;
    case 4:m.brow=.58;m.arch=1.78;p.brow=.0022;break;
  }
  switch(p.eyeCut){
    case 1:m.open=.864;m.fold=-.00106;break;
    case 2:m.tilt=.00182;m.open=.966;break;
    case 3:m.open=1.121;m.tilt=.00013;m.fold=.00087;break;
    case 4:m.tilt=-.00141;m.open=.927;break;
  }
  switch(p.noseCut){
    case 1:m.ridge=1.36;m.turn=.27;m.wing=-.92;p.nose=1.046;p.noseWidth=.93;break;
    case 2:m.ridge=-1.86;m.turn=3.11;m.wing=-.47;p.nose=.929;p.noseWidth=.965;break;
    case 3:m.ridge=-1;m.turn=-.45;m.wing=2.8;p.nose=.96;p.noseWidth=1.145;break;
    case 4:m.ridge=4.62;m.turn=-3.82;m.wing=.38;p.nose=1.093;p.noseWidth=1;break;
  }
  if(p.lipCut){
    const [width,height,bow]=[null,[.0349,.95,.53],[.0309,1.27,.83],[.0277,.747,.52],[.0264,1.16,1.72]][p.lipCut];
    m.mouth=1;m.cupid=bow;p.lipWidth=width;p.lipHeight=height;
  }
  if(p.jawCut){
    const [width,chin,angle]=[null,[1.106,3.71,.86],[.824,-.82,-.86],[1.011,-1.61,-.41],[.983,3.48,.32]][p.jawCut];
    p.jaw=width;m.chin=chin;m.angle=angle;
  }
  if(p.detailMark){
    p.freckles=p.detailMark===2;
    m.mark=['','','','mole','brow','cheek'][p.detailMark];
  }
  m.cleft=p.jawCut?p.jawCut===4:m.mark==='cleft';
}
