// Three paper panels, five seconds each. Replay uses a separate clock.
// The 480 by 320 safe area also fits a portrait phone.
import { words as W } from './text.js';
export const panelTicks=300;
export const sceneLength=3*panelTicks;
export function paintScene(canvas,id,t,reduced=false){
  const w=canvas.width,h=canvas.height,c=canvas.getContext('2d');
  const panel=Math.min(2,Math.floor(t/panelTicks));
  const u=(panel+(reduced?.6:(t%panelTicks)/panelTicks))/3;
  const wave=Math.sin(u*12), gold='#ffe49a', ink='#271728', rust='#9a3431';
  const day=['school','night','tour'].includes(id);
  const sky=c.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,day?'#934249':'#152339');
  sky.addColorStop(.63,day?'#ffc477':'#6a4055');
  sky.addColorStop(1,'#34182b');
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  c.save();
  c.translate(w/2,h/2);
  const z=Math.min(w/480,h/320);
  c.scale(z,z);c.translate(-240,-160);
  function dot(x,y,r,colour=gold,a=1){
    c.fillStyle=colour;c.beginPath();c.ellipse(x,y,r,r*a,0,0,7);c.fill();
  }
  function cut(colour,...points){
    c.fillStyle=colour;c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  function place(x,y,size,draw){
    c.save();c.translate(x,y);c.scale(size,size);draw();c.restore();
  }
  function moon(x,y,r,cracked=false){
    const light=c.createRadialGradient(x,y,r*.65,x,y,2.3*r);
    light.addColorStop(0,'#ffe59699');light.addColorStop(1,'#ffc96300');
    dot(x,y,2.3*r,light);dot(x,y,r,'#fff1bb');
    if(cracked)place(x,y,r/60,()=>cut(rust,3,-60,-9,-22,1,-24,-17,8,11,-31,-3,-28));
    dot(x+r*.35,y-r*.23,r*.12,'#efce94');
  }
  function lamp(x,y,k){
    place(x,y,k,()=>{
      cut(ink,-4,0,-3,160,2,160,3,0);
      dot(0,0,22,ink,1.22);dot(0,0,17,gold,1.25);
      cut('#ed6e37',-8,9,1,-14,2,-3,7,-6,9,8,0,15);
    });
  }
  function fox(x,y,k,teeth=false){
    place(x,y,k,()=>{
      c.rotate(wave*.045);
      cut(ink,-53,86,-76,12,-108,-79,-48,-49,-20,-56,10,-97,12,-28,91,18,24,45,-6,96);
      cut(rust,-73,6,-102,-71,-44,-38,-19,-45,5,-83,6,-23,81,15,8,31,-39,58);
      cut('#ed9462',-56,6,4,19,82,14,23,32,-28,53);
      cut(ink,-39,-13,-3,-9,5,-15,-3,-4);
      dot(-6,-10,3);dot(83,15,9,ink,.76);
      if(teeth){
        cut(ink,-40,23,73,54,24,70,-28,53);
        cut('#fff1bb',-15,26,-1,25,-8,38,4,24,18,23,10,35,29,21,40,20,33,29);
        cut(rust,-27,39,15,57,-10,58);
      }
    });
  }
  function bird(x,y,k){
    place(x,y,k,()=>{
      cut(ink,-62,-22,-9,0,12,-7,28,2,-10,17,-46,3);
      dot(21,-5,14,ink);dot(25,-8,3);
      cut(gold,33,-8,50,-1,32,-2);
      cut('#d57950',-17,7,-57,-21-23*wave,-14,-14-12*wave,4,4);
    });
  }
  function person(x,y,k,hat=false){
    place(x,y,k,()=>{
      dot(0,0,17,ink,1.13);
      cut(ink,-8,11,-23,26,-28,79,29,79,19,28,6,9,20,4,15,-4);
      dot(11,-2,1.7);
      if(hat)cut('#e45a36',-25,-4,-14,-26,9,-18,20,-9);
    });
  }
  function houses(y,k){
    for(let i=-25;i<38;i++)place(i*50*k,y-((i+25)*17%41)*k,k,()=>{
      cut(ink,0,121,0,0,22,-31,53,-5,53,121);
      for(let j=0;j<3;j++)dot(9+j*15,14,3.4,j===1?rust:gold,1.7);
    });
  }
  for(let i=0;i<133;i++)dot((i*521%1403)-450,(i*73%236)-40,i%5===0?1.5:.65,'#ffe3aeaa');
  switch(id){
    case 'moon':
      cut('#1f121b',-700,-80,1100,-80,1100,25,-700,34);
      for(const x of [23,428])cut(ink,x,4,x+42,0,x+26,385,x-4,385);
      lamp(378,183,1.1);person(109,196,1.65);moon(236,94+80*u,55);
      cut(ink,233,221,238,221,240,350,234,350);fox(170,295,1.09);break;
    case 'encore':case 'open':case 'call':{
      const call=id==='call',open=id==='open';
      cut('#ffba67',53,24,426,24,443,260,41,260);
      const edge=id==='encore'?85+62*u:120-45*u;
      for(const side of [1,-1]){
        c.save();if(side<0){c.translate(480,0);c.scale(-1,1);}
        cut('#692035',-600,-80,edge,-80,edge-45,141,edge,320,-600,320);
        cut('#ae3741',0,0,edge-7,0,edge-56,136,14,266);c.restore();
      }
      if(call){
        for(let i=0;i<4;i++){lamp(129+i*75,83-16*Math.sin(22*u-i),.72);person(117+i*75,188,.98);}
        person(361,251,1.67,true);
      }else if(open){
        moon(236,127,71);fox(203,190,.83);bird(277,118-36*u,.52);
        for(let i=0;i<9;i++)dot(145+i*24,235,6,panel*4>=i?gold:rust);
      }else {person(214,130+40*u,1.35);person(269,150+31*u,1);bird(365-70*u,68,.51);}
      for(let i=0;i<15;i++)person(i*35,282+8*Math.sin(i+12*u),1,i===3);
      break;
    }
    case 'bird':
      houses(218,.8);
      for(let i=0;i<12;i++)person(49+34*i,247+(i%2)*12,1,i===5);
      for(const x of [0,378])cut(ink,x,0,x+24,0,x+26,340,x,340);
      cut(ink,0,209,480,215,480,226,0,225);
      moon(357-24*u,108,44);bird(85+196*u,121+28*wave,1.24);break;
    case 'tour':
      houses(161,1.15);
      cut('#4d5263',-600,204,1100,204,1100,360,-600,360);
      for(let i=0;i<32;i++)dot((137*i)%521,213+(53*i)%108,8,'#ffdd9999',.08);
      place(95+236*u,240+wave*3,1,()=>{
        cut(ink,-111,-12,108,-10,70,25,-74,25);lamp(51,-61,.4);
        person(10,-54,.6);fox(-28,-47,.46);
      });break;
    case 'bite':
      moon(302,42+137*u,39);fox(206,184+22*u,1.88,true);break;
    case 'school':
      cut('#f8cb87',27,13,447,19,453,223,23,226);
      for(let i=0;i<5;i++){person(57+i*86,201+(i%2)*16,1,i===2);lamp(83+i*86,148+wave*12+i*4,.76);}
      break;
    case 'lamp':
      cut('#ffcb7a',73,207,419,12,463,253);person(35,131,1.96);
      fox(341,159,1.22+u*.36,true);lamp(114+u*46,180+wave*5,1.36);break;
    case 'street':
      houses(109,1.76);
      for(let i=0;i<5;i++){lamp(28+i*104,67+i*7,.81);if(Math.abs(i/4-u)<.19)cut('#ffcb7777',26+i*104,67+i*7,151+i*104,288,-113+i*104,288);}
      fox(78+325*u,193+9*wave,.94);break;
    case 'answer':
      moon(236,117,82,panel>0);
      for(let i=0;i<24;i++)person(i*22,251-40*Math.sin(i*.6-12*u),1,i===6);
      break;
    case 'towns':
      for(let i=0;i<40;i++){
        const x=26+i%8*60,y=56+Math.floor(i/8)*56;
        cut(ink,x-22,y+19,x-21,y-7,x,y-26,x+20,y-8,x+22,y+19);
        if(i<=40*u)dot(x,y,10);
      }
      bird(55+357*u,51+175*u,.82);break;
    case 'night':
      moon(242,148,69,true);houses(296,.65);
      for(let i=0;i<400;i++){
        const a=i*.065, r=88+i*.19+16*Math.sin(a*3);
        dot(240+Math.cos(a+u)*r,155+Math.sin(a+u)*r*.81,1.9,i%3?gold:'#ff8343');
      }
      fox(142,112+18*wave,.88);break;
  }
  c.restore();
}

export function theatre(get,audio,reduced,done){
  const screen=get('scene'), canvas=get('sceneArt'), button=get('sceneSkip');
  let id,age=0,repeat;
  function draw(){
    const panel=Math.min(2,Math.floor(age/panelTicks));
    const [title,...lines]=W.chapters[id];
    screen.dataset.panel=String(panel);
    get('sceneName').textContent=title;
    get('sceneLine').textContent=lines[panel];
    get('sceneBar').style.setProperty('--fill',(age/sceneLength*100)+'%');
    button.hidden=button.disabled=age<180;
    button.textContent=panel===2?W.continueScene:W.skipScene;
    paintScene(canvas,id,age,reduced());
  }
  function finish(){
    if(!screen.open || age<180)return;
    screen.close();screen.hidden=true;
    done(id,repeat);
  }
  button.addEventListener('click',finish);
  screen.addEventListener('cancel',e=>{e.preventDefault();finish();});
  return {
    start(key,replay=false){
      if(screen.open)return;
      id=screen.dataset.chapter=key;age=0;repeat=replay;
      screen.hidden=false;screen.showModal();
      audio.paper();draw();
    },
    step(){
      if(++age>=sceneLength)return finish();
      if(age%panelTicks===0)audio.note(age/panelTicks);
      if(age%4===0 && (!reduced()||age%panelTicks===0||age===180))draw();
    }
  };
}
