// Native option rows drop inline art on phones. Keep the select as the
// source of labels and values and enhance it only where dialogs work.
// One tap chooses a good. No transaction goes through this control.
import { esc, icon } from './icons.js';
import { itemIcon } from './goods-art.js';

const symbol=k=>k?itemIcon(k):icon('compass',19);
const line=o=>symbol(o.value)+'<span>'+esc(o.text)+'</span>';

// Read the current rows for each event. Travellers can leave while the
// list is open. Goods, by contrast, come from a fixed selection.
export function bindPicker(modal,items,finish,cycle){
  modal.addEventListener('cancel',e=>{e.preventDefault();finish();});
  modal.addEventListener('click',e=>{
    const b=e.target.closest('button'),buttons=items();
    if(b)finish(buttons.includes(b)?b:null);
    else if(e.target===modal){
      const box=modal.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)finish();
    }
  });
  modal.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();finish();return;}
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(cycle&&e.code==='KeyQ'){
      e.preventDefault();if(!e.repeat)cycle(e.shiftKey?-1:1);return;
    }
    const buttons=items(),n=buttons.length,start=buttons.indexOf(modal.ownerDocument.activeElement);
    if(!n)return;
    const cols=buttons.findIndex(b=>b.offsetTop!==buttons[0].offsetTop);
    const row=cols===-1?n:cols;
    const step={ArrowDown:row,ArrowUp:-row,ArrowRight:1,ArrowLeft:-1}[e.key];
    let target;
    if(step)target=buttons[Math.max(0,Math.min(n-1,start+step))];
    else if(e.key==='Home')target=buttons[0];
    else if(e.key==='End')target=buttons[n-1];
    else if(/^[a-z]$/i.test(e.key))target=buttons.slice(start+1).concat(buttons.slice(0,start+1)).find(b=>
      b.textContent.toLowerCase().startsWith(e.key.toLowerCase()));
    if(target){e.preventDefault();target.focus();}
  });
}

export function goodsPickers(root){
  const doc=root.ownerDocument;
  if(!doc||!doc.createElement('dialog').showModal)return;
  for(const select of root.querySelectorAll('select[data-goods]')){
    const trigger=doc.createElement('button'),label=select.dataset.goods;
    trigger.type='button';trigger.id=select.id;trigger.className='goodsPick';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('data-plain','');
    function display(option){
      trigger.value=option.value;
      trigger.innerHTML=line(option)+icon('next',15);
      trigger.setAttribute('aria-label',label===option.text?label:label+' · '+option.text);
    }
    display(select.selectedOptions[0]);
    select.replaceWith(trigger);
    trigger.addEventListener('click',()=>{
      // A command picker can start with a hidden prompt and no chosen good.
      const options=Array.from(select.options).filter(o=>!o.hidden);
      const modal=doc.createElement('dialog');
      modal.className='goodsDialog';modal.setAttribute('data-plain','');
      modal.setAttribute('aria-label',label);
      modal.innerHTML='<header><h2>'+esc(label)+'</h2>'+
        '<button type="button" aria-label="Cancel">'+icon('x')+'</button></header>'+
        '<div>'+options.map(o=>'<button type="button" value="'+esc(o.value)+'" aria-pressed="'+(o.value===trigger.value)+'">'+
          line(o)+'</button>').join('')+'</div>';
      // Closing the parent also dismisses this dialog.
      root.append(modal);
      const buttons=Array.from(modal.lastElementChild.children);
      const current=buttons.find(b=>b.value===trigger.value);
      function finish(button){
        modal.close();modal.remove();
        if(!trigger.isConnected)return;
        trigger.focus({preventScroll:true});
        if(!button||button===current)return;
        display(options[buttons.indexOf(button)]);
        trigger.dispatchEvent(new Event('change',{bubbles:true}));
      }
      bindPicker(modal,()=>buttons,finish);
      modal.showModal();(current||buttons[0])?.focus();
    });
  }
}
