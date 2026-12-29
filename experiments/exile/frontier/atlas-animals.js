// Side elevations in map metres. Keep the outline, hooves and characteristic
// head shape legible even when one metre is only a dozen screen pixels.
import { odaLamb } from './combat.js';

const ink='#29272a',cream='#fff1c7',iron='#4b5662',brass='#ffcf60';

export function spriteInk(c,shape,oval){
  function stroke(colour,width,...points){
    c.strokeStyle=colour;c.lineWidth=width;c.beginPath();
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.stroke();
  }
  function eye(x,y){
    oval(x,y,.066,.059,cream,null);
    oval(x+.013,y,.038,.048,ink,null);
  }
  // Alternate diagonal feet. A narrow ankle and a bent hock keep four
  // separate legs readable under a wide body.
  function legs(span,height,width,stride,colour){
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=span*end+side*.091,knee=x+end*.037+stride*end*side*.36;
      const foot=x+stride*end*side;
      stroke(ink,width+.053,x,-height,knee,-height*.4,foot,-.063,foot+.06,-.044);
      stroke(side<0?'#44393b':colour,width,x,-height,knee,-height*.4,foot,-.135);
    }
    c.lineWidth=.047;
  }
  function wolf(q,stride,down){
    const coat='#707e88',ruff='#dadacb';
    if(down){
      c.translate(0,down*.49);
      for(const x of [-.53,-.37,.36,.54]){
        const paw=x+down*(x<0?.26:.48),y=-.08-.274*down;
        stroke(ink,.14,x,-.58,paw,y,paw+.084,y);
        stroke(iron,.086,x,-.58,paw,y,paw+.084,y);
      }
    }else legs(.443,.541,.098,stride,iron);
    shape([-.4,-.744,-.88,-.684,-1.31,-.293,-.948,-.322,-.743,-.433,-.426,-.401],iron);
    shape([-.95,-.325,-1.31,-.293,-1.095,-.491],ruff,null);
    shape([-.648,-.418,-.595,-.674,-.35,-.823,.19,-.818,.57,-.991,.701,-.623,
      .539,-.341,.254,-.306,-.14,-.426,-.473,-.354],coat);
    shape([-.55,-.667,-.311,-.787,.22,-.79,.19,-.659,.055,-.692,.018,-.618,-.24,-.726],iron,null);
    c.save();c.translate(.476,-.692);
    if(q.attack||down)c.rotate(down?.38*down:.163);
    shape([-.28,-.201,-.079,-.265,-.14,-.602,.138,-.412,.341,-.585,.34,-.307,
      .496,-.143,.78,-.062,.71,.087,.38,.167,.195,.147,.043,.453,-.14,.29,
      -.076,.25,-.294,.166,-.163,.103,-.339,.038,-.185,-.095],coat);
    shape([-.079,-.482,.081,-.359,-.024,-.347],ink,null);
    shape([.75,-.039,.68,.061,.307,.113,.166,.088,.037,.354,-.106,.163,-.013,.176,
      -.132,.041,.062,.085,.196,-.073,.354,-.104,.476,-.047],ruff,null);
    shape([.181,-.265,.43,-.205,.304,-.111],ink,null);
    if(down<.58)oval(.309,-.189,.056,.039,brass,null);
    oval(.727,-.026,.074,.055,ink,null);
    stroke(ink,.041,.401,.011,.518,.045,.681,.02);
    c.restore();
  }
  function boar(q,stride){
    const bristle='#493134',hide='#794735';
    legs(.432,.49,.112,stride,bristle);
    stroke(ink,.054,-.65,-.601,-.858,-.468,-.958,-.685,-.85,-.663,-.892,-.543);
    shape([-.764,-.468,-.605,-.774,-.198,-.951,.24,-1.016,.558,-.906,.783,-.636,
      1,-.472,1,-.275,.567,-.239,.325,-.279,-.339,-.231,-.657,-.307],hide);
    shape([-.626,-.78,-.379,-.989,-.313,-.934,-.193,-1.081,-.089,-1.009,.056,-1.109,
      .263,-1.042,.509,-.895,.323,-.606,.083,-.852,-.372,-.786],bristle,null);
    shape([.378,-.821,.231,-1.053,.55,-.956,.536,-.779],bristle);
    oval(.991,-.377,.104,.149,'#ca8470');
    shape([.646,-.311,.836,-.367,.83,-.663,.753,-.457,.615,-.424],cream);
    eye(.606,-.603);
  }
  function sheep(q,day,stride){
    legs(.342,.48,.082,stride,iron);
    const wool=q.sheared<=day;
    if(wool){
      for(const [x,y,r] of [[-.406,-.563,.272],[-.214,-.763,.269],[.095,-.806,.273],
        [.341,-.684,.282],[.306,-.483,.265],[-.057,-.48,.289],[-.398,-.471,.241]])
        oval(x,y,r,r,cream);
      oval(-.067,-.615,.492,.303,cream,null);
    }else oval(-.047,-.526,.534,.219,'#dfbb91');
    oval(.531,-.67,.251,.291,'#463940');
    shape([.383,-.733,.102,-.893,.209,-.68,.371,-.631],odaLamb(q)?'#49aeff':'#694a40');
    if(q.id==='a0'){
      oval(.379,-.851,.167,.171,'#cb9c5d');
      oval(.417,-.822,.061,.065,ink,null);
    }
    oval(.718,-.508,.154,.116,'#75524c');
    eye(.627,-.723);
  }
  function deer(q,stride){
    const coat='#ad6336';
    legs(.412,.699,.059,stride,coat);
    shape([-.535,-.736,-.836,-1.022,-.749,-.685,-.496,-.503],cream);
    shape([-.628,-.531,-.514,-.886,-.193,-.966,.321,-.921,.641,-1.445,.815,-1.332,
      .554,-.574,.278,-.472,-.173,-.574],coat);
    shape([.609,-.762,.375,-.554,-.167,-.574,.214,-.651,.723,-1.329],cream,null);
    for(const x of [-.409,-.229,-.048])oval(x,-.766+.059*Math.cos(x*12),.046,.044,cream,null);
    if(q.id==='a3'){
      stroke(ink,.064,.68,-1.289,.437,-1.62,.462,-1.917);
      stroke(ink,.052,.448,-1.707,.251,-1.775,.106,-1.955);
      stroke(ink,.053,.724,-1.384,.768,-1.691,.66,-1.858);
    }
    c.lineWidth=.049;
    shape([.51,-1.248,.343,-1.49,.593,-1.42,.836,-1.511,.846,-1.33,
      1.103,-1.197,1.089,-1.091,.786,-1.055,.663,-1.133],coat);
    oval(1.063,-1.157,.075,.066,ink,null);eye(.788,-1.274);
  }
  function horse(stride){
    const coat='#9a4b30',mane='#452a28';
    legs(.545,.81,.096,stride,coat);
    shape([-.716,-.998,-.987,-.943,-1.161,-.192,-.883,-.339,-.758,-.711],mane);
    shape([-.85,-.634,-.719,-1.026,-.31,-1.093,.337,-.99,.603,-1.628,.867,-1.644,
      1.269,-1.251,1.227,-1.077,.995,-1.084,.807,-1.248,.703,-.546,
      .445,-.413,-.326,-.447,-.708,-.376],coat);
    shape([.175,-.997,.285,-1.283,.549,-1.64,.772,-1.633,.491,-1.186,.512,-1.048],mane);
    shape([.643,-1.531,.605,-1.869,.837,-1.641],coat);
    shape([.851,-1.576,1.199,-1.288,1.123,-1.202],cream,null);
    oval(1.156,-1.167,.155,.117,'#d6a578');eye(.928,-1.421);
    shape([-.452,-1.097,.282,-1.065,.17,-.557,-.332,-.59],'#244967','#e5bd6e');
    stroke(mane,.131,-.367,-1.043,.063,-.984,.253,-1.082);
    stroke(cream,.038,1.139,-1.349,.991,-1.109,.574,-.911,.264,-1.042);
  }
  function animal(q,kind,day,now,down=0){
    const stride=q.speed?.173*Math.sin(now*.62):0;
    if(kind==='wolf')wolf(q,stride,down);
    if(kind==='boar')boar(q,stride);
    if(kind==='sheep')sheep(q,day,stride);
    if(kind==='deer')deer(q,stride);
    if(kind==='horse')horse(stride);
  }

  // Weapon silhouettes are visible before the overhead name appears.
  function armour(kind){
    const captain=kind==='captain';
    if(kind==='archer'){
      shape([-.289,-.849,-.312,-1.201,.046,-1.354,.311,-1.162,.312,-.902,
        .173,-1.042,-.156,-1.038],'#58302a');
      stroke(cream,.034,.431,-1.137,.431,-.091);
      stroke(ink,.085,.431,-1.137,.667,-.816,.665,-.41,.431,-.091);
      stroke('#dca060',.041,.431,-1.137,.667,-.816,.665,-.41,.431,-.091);
      stroke(ink,.058,.234,-.594,.804,-.594);
      shape([.937,-.594,.771,-.68,.771,-.51],cream,null);
      return;
    }
    if(captain)shape([-.076,-1.117,-.004,-1.475,-.325,-1.517,-.55,-1.332,-.632,-1.521,
      -.337,-1.71,.053,-1.663,.181,-1.519,.132,-1.159],'#c64025');
    const trim=captain?brass:'#c7cbd0';
    shape([-.325,-.984,-.274,-1.196,0,-1.363,.274,-1.196,.325,-.984],iron);
    stroke(trim,.072,-.306,-1.008,.307,-1.008);
    stroke(ink,.089,.235,-.365,.335,-.594);
    c.lineWidth=.04;
    shape([.272,-.611,.558,-1.341,.676,-1.483,.689,-1.298,.413,-.557],'#d2e3e5');
    stroke(trim,.072,.189,-.644,.478,-.514);
    c.lineWidth=.05;
    if(captain){
      shape([-.699,-.79,-.372,-.916,-.082,-.79,-.126,-.363,-.375,-.159,-.661,-.395],'#7b2530',trim);
      shape([-.372,-.802,-.204,-.567,-.372,-.291,-.527,-.567],trim,null);
    }else{
      oval(-.307,-.502,.249,.262,'#7f3b29');
      oval(-.307,-.502,.096,.106,trim);
    }
  }
  return {animal,armour};
}
