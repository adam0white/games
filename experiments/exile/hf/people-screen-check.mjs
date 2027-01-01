export const sheet = `
#post-home {
  position:fixed; inset:0; z-index:60; display:grid; align-items:center; overflow:auto;
  padding:var(--top) max(var(--left),6vw) var(--bottom);
  background:linear-gradient(90deg,#06161e 0%,#0a1c26ed min(36%,420px),#09192038 min(76%,970px),transparent);
}
#post-home article { width:min(100%,26rem); display:grid; gap:1.15rem }
#post-home header,#post-sheet header { display:flex; align-items:center; gap:1rem }
#post-home small,#post-sheet header small,#post-clock small {
  color:var(--gold); text-transform:uppercase; font:650 .75rem/1.25 var(--sans); letter-spacing:.16em
}
#post-home h1,#post-sheet h2 { color:var(--ivory); font:400 clamp(3.6rem,6.1vw,5.6rem)/1.04 var(--display); margin:0; letter-spacing:-.035em }
#post-home p { font:normal 1.4rem/1.4 var(--display); margin:0; text-wrap:pretty }
#post-home footer { color:var(--muted); font-size:.89rem }
#post-home b { font-variant-numeric:tabular-nums; color:var(--gold) }
.postChoices { margin-top:.5rem; display:grid; gap:.55rem }
.postChoices button { justify-content:space-between; padding:.84rem 1.2rem; min-height:50px; font-size:1.05rem }
#post-clock {
  position:fixed; z-index:6; right:var(--right); top:calc(var(--top) + 116px); background:#0a1d26ec;
  border:1px solid var(--rule); display:grid; text-align:left; gap:.25rem; justify-items:start;
  padding:.62rem .95rem; box-shadow:0 4px 22px #0002; min-width:12rem; max-width:25vw
}
#post-clock strong { font:400 1.15rem/1.25 var(--display); color:var(--ivory); max-width:100%; overflow-wrap:anywhere }
body.reading #post-clock { display:none }
#post-sheet {
  background:#0b1e27f9; color:var(--ivory); border:1px solid var(--rule); border-radius:10px;
  width:min(31rem,96vw); max-width:100%; max-height:calc(100dvh - var(--top) - var(--bottom));
  padding:0 1.3rem 1rem; margin:auto var(--right) auto auto; overflow:auto; overscroll-behavior:contain;
  box-shadow:0 10px 64px #050d16aa; scrollbar-color:var(--brass) transparent
}
#post-sheet::backdrop { background:#03101b52 }
#post-sheet h2 { font-size:2rem; letter-spacing:-.018em }
#post-sheet header { position:sticky; top:0; justify-content:space-between; padding:.75rem 0; background:#0b1e27 }
#post-sheet p { margin:.55rem 0; color:var(--muted); font-size:.92rem }
#post-sheet ul,#post-sheet ol { list-style:none; margin:.7rem 0; padding:0 }
#post-sheet li { display:flex; align-items:center; justify-content:space-between; gap:.6rem; line-height:1.3; padding:.4rem 0; font-size:.94rem }
#post-sheet ul li { border-top:1px solid var(--rule) }
#post-sheet ul li>span:first-child { font:400 1.13rem/1.25 var(--display) }
#post-sheet ul li>span:last-child { text-align:right; color:var(--muted); max-width:58% }
#post-sheet li small { display:block; color:#a7bdbd; font:400 .77rem/1.23 var(--sans) }
#post-sheet ol li { justify-content:start; font-size:.9rem }
#post-sheet time { color:var(--gold); white-space:nowrap; font-variant-numeric:tabular-nums }
#post-sheet summary { color:var(--gold); font-size:.92rem; padding:.8rem 0; cursor:pointer }
.postActions { display:grid; grid-template-columns:1fr 1fr; gap:.55rem; padding-top:.35rem }
#post-busy {
  position:fixed; left:50%; top:50%; transform:translate(-50%,-50%); z-index:70; display:grid;
  min-width:15rem; gap:.5rem; justify-items:stretch; padding:1rem 1.2rem; border:1px solid var(--rule);
  border-radius:8px; background:var(--shade); text-align:center
}
#post-busy progress { width:100%; accent-color:var(--gold) }
#post-sheet[inert] { opacity:.78 }
@media (max-width:760px) {
  #post-home { align-items:end; padding-inline:max(var(--left),6vw); background:linear-gradient(0deg,#0a1820 20%,#0a1820ee 54%,#0a18208a 81%,transparent) }
  #post-home article { gap:.8rem }
  #post-home p { font-size:1.2rem }
  #post-home h1 { font-size:3.6rem }
  #post-sheet { margin:auto; padding-inline:.95rem }
}
@media (max-height:560px) {
  #post-home { align-items:start; background:linear-gradient(90deg,#0a1820fc,#0a1820ae) }
  #post-home article { gap:.5rem; width:min(100%,42rem) }
  #post-home header img { width:32px; height:32px }
  #post-home h1 { font-size:2.8rem }
  #post-home p { font-size:1.08rem }
  .postChoices { display:flex; flex-wrap:wrap; margin:0 }
  .postChoices button { font-size:.95rem; min-height:44px }
}
.touch #post-clock {
  padding:.45rem .6rem; max-width:10rem; min-width:0; gap:.15rem
}
.touch #post-clock strong { font-size:.92rem }
@media (max-width:773px), (max-height:490px) {
  #post-clock { min-width:0 }
  #post-clock strong { display:none }
}
@media (max-width:610px) and (min-height:491px), (max-width:480px) {
  #hud #objective { max-width:60vw }
  #post-clock,.touch #post-clock { top:calc(var(--top) + 156px); max-width:calc(40vw - var(--left) - var(--right) - 4px); padding:.45rem }
  #post-clock small { font-size:clamp(.62rem,2.65vw,.75rem); letter-spacing:.095em }
}
@media (max-height:350px) and (orientation:landscape) {
  #post-clock,.touch #post-clock { right:calc(var(--right) + 152px); top:calc(var(--top) + 89px); padding:.45rem }
  #post-clock small { font-size:.74rem; letter-spacing:.095em }
}
body:has(#instrument .windDial,#instrument .threat) #post-clock { display:none }
`;
