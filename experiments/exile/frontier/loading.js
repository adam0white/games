// The game cannot report a failed import from within that same import.
// Leave a slow request alone. Reload only on request, keeping any invite.
{
  const client=document.getElementById('client');
  const retry=document.getElementById('retryLoad');
  const label=document.getElementById('loadText');
  const timer=setTimeout(()=>{retry.hidden=false;},9000);
  client.addEventListener('error',()=>{
    clearTimeout(timer);
    label.textContent='The game didn’t finish loading.';
    retry.hidden=false;
  });
  client.addEventListener('load',()=>clearTimeout(timer));
  retry.addEventListener('click',()=>location.reload());
}
