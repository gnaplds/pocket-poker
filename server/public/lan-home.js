// Served only by the laptop; the published site keeps its offline navigation.
(()=>{
  const app=document.getElementById('pocket-app');
  function addOnline(){
    const actions=app.querySelector('.opening-actions');
    if(!actions||document.getElementById('play-online'))return;
    const button=document.createElement('button');button.id='play-online';button.innerHTML=uiIcon('wifi')+'Play online';button.onclick=()=>{location.href='/online';};
    actions.insertBefore(button,actions.querySelector('.home-study-actions'));
  }
  new MutationObserver(addOnline).observe(app,{childList:true,subtree:true});addOnline();
})();
