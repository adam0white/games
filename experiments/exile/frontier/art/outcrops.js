// The iron-bearing rock breaks on the same tilted bedding plane as the
// greywacke. Rust follows that seam, with a bright fracture near the crest.
import { TAU, random, mix, tint } from './forms.js';

const grey=0x84847c,shadow=0x4e5156,ochre=0xc67637,dark=0x513127;
const quartz=0xc1b8a6,haematite=0x5a4b4d,lichen=0x788046;
const between=(a,b,f)=>[a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])];

function slab(g,r,ore,x,z,w,d,h,tilt,n,coarse){
  const base=ore?mix(haematite,0xb96137,r()*.56):mix(grey,shadow,r()*.578);
  const seam=ore?mix(ochre,0xcc3f22,r()*.31):mix(shadow,quartz,.14+.87*r());
  const edge=[],cap=[];
  const spin=r()*.71;
  for(let i=0;i<n;i++){
    const a=spin+i*TAU/n+.21*(r()-.5),rise=h*(.962+.076*r());
    const dx=w*Math.sin(a)*(.839+.236*r()),dz=d*Math.cos(a)*(.89+.239*r());
    const shear=(dx*.27+dz*.12)*tilt;
    const crack=rise*(.479+.123*r())+shear;
    const stripe=h*(ore?.063+.101*r():.021+.038*r());
    const face=(u,y,k)=>[x+u*dx-.087*h*k,y,z+u*dz+.108*h*k];
    const lo=face(1.14,-.48,0),foot=face(1.021,.151*h+.18*shear,.114);
    const lower=face(.94,crack,.29),upper=face(.901,crack+stripe,.334);
    const cut=face(.814,rise+shear-.143*h,.78),top=face(.664,h+shear,1);
    edge.push({lo,foot,lower,upper,cut,top});cap.push(top);
  }
  for(let i=0;i<n;i++){
    const a=edge[i],b=edge[(i+1)%n];
    const facet=tint(base,.801+r()*.328),tone=tint(base,1.03+r()*.327);
    if(coarse){
      g.face(facet,[a.lo,b.lo,b.cut,a.cut]);
      g.face(tone,[a.cut,b.cut,b.top,a.top]);
      continue;
    }
    g.face(tint(facet,.636),[a.lo,b.lo,b.foot,a.foot]);
    g.face(facet,[a.foot,b.foot,b.lower,a.lower]);
    g.face(tint(seam,.849+.51*r()),[a.lower,b.lower,b.upper,a.upper]);
    g.face(facet,[a.upper,b.upper,b.cut,a.cut]);
    g.face(tone,[a.cut,b.cut,b.top,a.top]);
    const split=between(a.cut,b.cut,.227+r()*.391);
    if(i%2!==0&&h>.48){
      // Narrow spalls along the shoulder. The tip breaks the silhouette.
      const tip=between(a.top,b.top,.283+r()*.481);
      tip[1]+=.114*h;
      const start=between(a.upper,b.upper,.32),end=between(a.upper,b.upper,.78);
      const ridge=between(start,tip,.41);
      ridge[0]+=(ridge[0]-x)*.198;ridge[2]+=(ridge[2]-z)*.193;
      g.face(ore?haematite:shadow,[start,ridge,tip]);
      g.face(ore?ochre:tint(facet,1.23),[ridge,end,tip]);
      g.face(facet,[start,end,ridge]);
      const pts=[start,between(start,ridge,.637),between(start,tip,.481)];
      g.face(ore?0xedd191:quartz,pts);
    }
    if(i%3===1&&h>.5){
      // A shorter fracture at right angles to the bedding.
      const end=between(a.upper,b.upper,.284);
      const p=between(split,end,.578);
      p[0]+=(p[0]-x)*.034;p[2]+=(p[2]-z)*.038;
      g.face(ore?dark:shadow,[split,between(split,a.cut,.107),p]);
      g.face(ore?0xd28c4e:quartz,[p,between(p,b.upper,.094),end]);
    }
  }
  g.face(tint(base,1.226),cap);
  if(!coarse&&h>.51){
    for(let i=0;i<n;i+=2){
      const a=cap[i],b=cap[(i+1)%n],c=cap[(i+2)%n];
      const pts=[between(a,b,.162),b.slice(),between(b,c,.61),between(b,cap[(i+3)%n],.39)];
      for(const p of pts)p[1]+=.012;
      g.face(ore?mix(ochre,haematite,.27+.39*r()):mix(lichen,quartz,r()*.64),pts);
    }
  }
}

export function outcrop(g,ore,coarse){
  const r=random(ore?'Cinder gorge':'Alder gravel');
  const k=ore?-1:1;
  slab(g,r,ore,-.095,.074,.749,.675,ore?.979:.837,k,8,coarse);
  slab(g,r,ore,.438,-.278,.483,.497,.514,k,6,coarse);
  slab(g,r,ore,-.461,-.357,.374,.414,.421,-k,5,coarse);
  if(coarse)return;
  for(let i=0;i<5;i++){
    const a=i*2.399,s=.827+.323*r();
    const x=Math.sin(a)*s,z=Math.cos(a)*s,h=.118+.137*r();
    slab(g,r,ore&&i%3===0,x,z,h*1.36,h*.841,h*.821,k,5,true);
  }
}

export function rubble(g,ore){
  const r=random('spent vein');
  for(let i=0;i<8;i++){
    const a=i*2.399,s=.061+.219*Math.sqrt(i);
    const x=Math.sin(a)*s,z=Math.cos(a)*s,h=.113+.16*r();
    slab(g,r,ore&&i%2===1,x,z,h*1.362,h*.867,h*.814,1,5,true);
  }
}
