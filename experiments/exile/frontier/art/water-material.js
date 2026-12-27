// The Alder uses the measured channel, two reflected elevations on each
// bank and moving surface detail. All shade, foam and wakes stay in the
// one water draw. The shader never samples or copies the scene buffer.
import * as T from '../../../kitchen/vendor/r187/three.module.js';

const vertexShader=`
attribute vec4 channel;
attribute float travel;
varying vec4 basin;
varying vec3 pos;
varying float lane;
uniform float age,rain,motion;
void main(){
  basin=channel;
  lane=travel;
  pos=(modelMatrix*vec4(position,1.)).xyz;
  float centre=channel.y-abs(channel.x);
  float u=travel-age*1.36;
  float a=sin(u*1.61+channel.x*.81),b=sin(u*1.039-channel.x*1.343);
  pos.y+=motion*(.017*a+.013*b)*(1.+.46*rain)*smoothstep(-.16,2.6,centre);
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;

const fragmentShader=`
uniform sampler2D shore,wave;
uniform vec3 horizon,zenith,lightDir,glint,tint;
uniform float age,level,fogDensity,rain,power,deck;
uniform vec4 piers,craft[4];
uniform int traces;
uniform bool low;
varying vec4 basin;
varying vec3 pos;
varying float lane;

float cap(float a){return clamp(a,0.,1.);}
float veil(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float squared(float x){return x*x;}
float post(float x){
  float cell=max(0.,floor((abs(x)-piers.x)/piers.y+.5));
  return abs(x)-min(piers.z,piers.x+piers.y*cell);
}

// The rise of water round the upstream face of a post and the two
// unsteady threads of foam which pull away on the downstream side.
float eddy(float x,float z,float noise){
  float d=length(vec2(x,z));
  float ring=veil(.018,.147,abs(d-.16-.042*noise));
  float stern=cap(z*.887)*veil(.51,3.47,z);
  float track=abs(x-.102*noise-.079*sin(6.176*z-4.81*age));
  float edge=veil(.027,.126,abs(track-.139-.111*z-.116*noise));
  return ring+stern*(.82+.58*noise)*edge;
}

vec3 bridge(vec3 background,vec3 ref,float levelY,float wear){
  // Intersect the reflected ray with the plank deck, then the nearest
  // guard rail. On a broken span the gap remains open in both.
  float run=max(0.,deck-.135-levelY)/max(.026,ref.y);
  vec2 plank=pos.xz+ref.xz*run;
  float across=abs(plank.x),along=abs(plank.y);
  float exists=step(piers.x,across)*veil(piers.z,piers.z+.04,across);
  float dark=exists*veil(1.649,1.756,along)*veil(19.,39.,run);
  float begin=(pos.z>0.?piers.w:-piers.w)-pos.z;
  float time=begin/(sign(ref.z)*max(abs(ref.z),.021)+.00001);
  if(time>0.&&time<24.){
    float x=pos.x+ref.x*time;
    float h=levelY+time*ref.y-deck;
    float rail=min(abs(h-.435),abs(h-.935));
    float mast=veil(.093,.141,abs(post(x)))*veil(1.138,1.218,h);
    float timber=veil(.051,.102,rail)*step(piers.x,abs(x))*step(abs(x),piers.z);
    dark=max(dark,max(mast,timber)*.916);
  }
  return mix(background,vec3(.121,.057,.031)*power*(.82+.71*wear),cap(dark));
}

vec3 painted(vec3 sky,float z,float y,float layer,float strength){
  vec2 at=vec2(z/384.+.5,(layer+clamp(y,.46,31.54)/32.)*.25);
  vec4 c=texture2D(shore,at);
  float a=strength*veil(23.,31.,y)*veil(174.,191.,abs(z));
  return sky*(1.-a*c.a)+c.rgb*power*a;
}

vec3 reflected(vec3 eye,vec3 n,float wear,float range){
  vec3 ref=reflect(-eye,n);
  vec3 backdrop=mix(horizon,zenith,smoothstep(.016,.85,ref.y));
  float slope=ref.x-basin.z*ref.z;
  float side=step(0.,slope),weight=smoothstep(.086,.313,abs(slope));
  float distanceToBank=max(0.,basin.y-(2.*side-1.)*basin.x);
  float travel=1./max(.111,abs(slope));
  if(range<88.){
    float rise=max(.014,ref.y);
    if(!low||range<26.){
      float d=(distanceToBank+24.)*travel;
      backdrop=painted(backdrop,pos.z+ref.z*d,level+rise*d,side+2.,
        weight*veil(36.,81.,d)*.803);
    }
    float d=(distanceToBank+6.41)*travel;
    backdrop=painted(backdrop,pos.z+ref.z*d,level+rise*d,side,
      weight*veil(22.,58.,d)*veil(51.,88.,range)*.957);
  }
  if(abs(pos.z)<34.)backdrop=bridge(backdrop,ref,level,wear);
  return backdrop;
}

void main(){
  vec3 eye=cameraPosition-pos;
  float range=length(eye);
  eye/=max(.001,range);
  float distanceInland=abs(basin.x)-basin.y;
  float ford=veil(2.8,8.,min(abs(pos.z+111.),abs(pos.z-70.)));
  // Inside the channel this is the same cubic bed as the walk simulation.
  // Outside it we keep the local bank lip sampled by the ribbon.
  float bed=distanceInland>0.?basin.w:
    -mix(2.6,.39,ford)*smoothstep(0.,4.9,-distanceInland);
  float depth=max(.0,level-bed);
  float nearView=veil(16.,72.,range);
  float bend=basin.z;
  float crossway=basin.x*6.83/basin.y;
  float t=lane-age*1.294;
  vec2 path=vec2(crossway,t);
  vec4 a=texture2D(wave,path*vec2(.087,.054));
  vec4 b=texture2D(wave,path.yx*vec2(.162,.106)+a.rb*.032-vec2(.02,.005)*age);
  vec3 detail=vec3(.5);
  if(range<62.){
    vec2 fine=mat2(.381,.176,-.119,.157)*path+(a.rg+b.rb)*.052;
    detail=texture2D(wave,fine-vec2(.034,-.014)*age).gba;
  }
  float ripple=.91*(a.r-.5)+.68*(b.g-.5)+.41*(detail.g-.5);
  float fleck=detail.r*.44+detail.g*.86+detail.b*.43-.865;
  float disturbance=0.,shade=0.,foam=0.;
  // Changes in stream velocity break up the foam in the two shallow fords.
  float riffle=ford*veil(.63,1.39,depth);
  float scour=veil(.09,1.18,depth);
  float bore=abs(fract(1.712*depth+ripple*.49+fleck*.17-age*.267)-.5);
  foam+=scour*.623*veil(.021,.143,bore)*smoothstep(.29,.63,b.r+fleck);
  foam+=riffle*.83*smoothstep(.216,.513,ripple+.73*fleck);
  foam+=.36*veil(.023,.112,depth+.185*ripple+.064*fleck)*(.652+detail.r*.415);
  if(abs(pos.z)<7.){
    float x=post(pos.x),z=abs(pos.z)-piers.w;
    float frame=step(piers.x-.086,abs(pos.x))*step(abs(pos.x),piers.z);
    float overhead=frame*veil(1.511,2.064,abs(pos.z));
    shade+=.71*overhead+.81*veil(.141,.497,length(vec2(x,z)));
    disturbance+=eddy(x,pos.z-piers.w,ripple)+eddy(x,pos.z+piers.w,ripple);
    foam+=disturbance*.852;
  }
  for(int i=0;i<4;i++){
    if(i>=traces)break;
    vec4 hull=craft[i];
    vec2 delta=pos.xz-hull.xy;
    if(dot(delta,delta)>182.)continue;
    float s=sin(hull.z),c=cos(hull.z);
    vec2 local=vec2(c*delta.x-s*delta.y,s*delta.x+c*delta.y);
    bool swimmer=hull.w<0.;
    float speed=swimmer?cap((-hull.w-1.)*.472):cap(hull.w*.153);
    float width=swimmer?.212:.868;
    float bow=swimmer?.33:2.527;
    float beam=abs(local.x);
    float hullSide=width*(1.-squared(local.y/bow));
    float band=veil(.91,1.05,abs(local.y)/bow);
    float wash=band*veil(.053,.227,abs(beam-hullSide+.14*ripple));
    float behind=max(0.,-local.y);
    float tail=smoothstep(.081,bow,behind)*veil(bow,swimmer?3.89:11.3,behind);
    float fork=abs(beam-width-behind*.239+.235*ripple+.149*fleck);
    float line=veil(.022,.256,fork);
    float wake=tail*speed*(line*.872+veil(.12,width+.58,beam)*(.44+.65*fleck));
    shade+=.811*band*veil(hullSide-.139,hullSide+.461,beam);
    disturbance+=wash+wake;
    foam+=wash*(.126+.47*speed)+wake;
  }
  float scale=(1.+rain*.79+.79*riffle+disturbance*.86)*nearView;
  vec2 capillaries=(a.gb+b.br-1.)*vec2(.052,.072)+.053*(detail.rg-.5);
  capillaries.y+=.034*(b.g-.5);
  vec2 slope=vec2(capillaries.x,capillaries.y-bend*capillaries.x)*scale;
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 reflectedLight=reflected(eye,n,fleck,range);
  float exposure=1.-cap(dot(n,eye));
  float fresnel=.044+.814*pow(exposure,4.67);
  vec3 deep=tint*vec3(.71,.891,.922);
  vec3 shoal=mix(vec3(.074,.276,.244),vec3(.123,.187,.163),rain);
  vec3 sand=vec3(.337,.301,.164)*(.9+.389*fleck);
  vec3 water=mix(deep,shoal,cap(1.-depth*.436+.073*ripple));
  water=mix(water,sand,.721*veil(.06,.835,depth+.097*ripple));
  float sunlit=smoothstep(.043,.22,lightDir.y)*(1.-.64*rain);
  // Intersecting narrow caustics remain anchored to the visible gravel.
  if(!low&&depth<1.336&&range<26.){
    float lace=veil(.013,.08,abs(a.g+.391*b.g+.246*detail.g-.845));
    water+=sunlit*vec3(.169,.143,.101)*lace*cap(1.-.763*depth)*nearView;
  }
  water*=power*(1.+.179*ripple+.153*fleck);
  vec3 col=mix(water,reflectedLight,fresnel);
  float bright=cap(dot(n,normalize(eye+lightDir)));
  float gleam=.117*pow(bright,79.)+.543*pow(bright,231.)+1.671*pow(bright,851.);
  col+=glint*sunlit*gleam*(.37+.973*detail.g);
  col*=1.-.649*cap(shade);
  foam+=.176*rain*smoothstep(.392,.641,ripple+fleck);
  col=mix(col,vec3(.721,.839,.843)*power,.817*cap(foam)*nearView);
  float mist=range*fogDensity;
  gl_FragColor=vec4(mix(col,horizon,1.-exp(-mist*mist)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function waterMaterial(shore,wave){
  const uniforms={
    shore:{value:shore},wave:{value:wave},horizon:{value:new T.Color()},zenith:{value:new T.Color()},
    tint:{value:new T.Color()},glint:{value:new T.Color()},lightDir:{value:new T.Vector3()},
    age:{value:0},level:{value:0},power:{value:1},motion:{value:1},low:{value:false},
    fogDensity:{value:.009},rain:{value:0},deck:{value:1.25},piers:{value:new T.Vector4()},
    craft:{value:Array.from({length:4},()=>new T.Vector4())},traces:{value:0}
  };
  return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side:T.DoubleSide});
}
