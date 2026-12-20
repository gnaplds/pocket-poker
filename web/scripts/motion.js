const FX=(()=>{
 const TIME={fold:200,chip:300,cue:200,winner:180,dealer:300,highlight:300,reveal:350,payout:250,collection:1500},MOVE='cubic-bezier(.77,0,.175,1)';
 const enhanced=true;let epoch=0,timers=[],animations=[],nodes=[],cleanups=[],abortShuffle=null;
 const reduced=()=>Preferences.reduced();
 const on=()=>enhanced&&!reduced();
 function later(fn,delay){const id=epoch;timers.push(setTimeout(()=>{if(id===epoch)fn();},delay));}
 function clear(){epoch++;timers.forEach(clearTimeout);timers=[];animations.forEach(a=>a.cancel());animations=[];nodes.forEach(n=>n.remove());nodes=[];cleanups.splice(0).forEach(fn=>fn());abortShuffle?.();abortShuffle=null;}
 function animate(el,frames,options){if(!el||!on())return;const a=el.animate(frames,options);animations.push(a);a.finished.catch(()=>{});return a;}
 function cue(el){animate(el,[{outline:'3px solid var(--gold)'},{outline:'3px solid transparent'}],{duration:TIME.cue});}
 function snapshot(mode,actor){return document.querySelectorAll(mode==='mp'?'.mp-oval .mp-seat':'#players .seat')[actor]?.getBoundingClientRect();}
 function fold(mode,actor){
  const seat=document.querySelectorAll(mode==='mp'?'.mp-oval .mp-seat':'#players .seat')[actor];
  animate(seat?.querySelector('.fold-marker'),[{transform:'scale(1.18)',opacity:.65},{transform:'scale(1)',opacity:1}],{duration:TIME.fold,easing:MOVE});
 }
 function contribution(mode,from,amount){if(!on()||!from||amount<=0)return;const to=document.querySelector(mode==='mp'?'#mp-community strong':'#sim-pot')?.getBoundingClientRect();if(!to)return;
 const chip=document.createElement('span');chip.className='fx-chip';chip.textContent='●';chip.setAttribute('aria-hidden','true');Object.assign(chip.style,{left:from.left+from.width/2+'px',top:from.top+from.height/2+'px'});document.body.append(chip);nodes.push(chip);
 const dx=to.left+to.width/2-from.left-from.width/2,dy=to.top-from.top-from.height/2;
 animate(chip,[{transform:'translate(0,0)'},{transform:`translate(${dx/2}px,${dy/2-24}px)`,offset:.5},{transform:`translate(${dx}px,${dy}px)`}],{duration:TIME.chip,easing:MOVE,fill:'forwards'});
 later(()=>{chip.remove();cue(document.querySelector(mode==='mp'?'.mp-oval .acting':'#players .acting'));},TIME.chip);
 }
 function reveal(previous,next){
  if(!previous||!on())return 0;
  let count=0;
  next.seats.forEach((seat,i)=>{
   if(!seat.publicCards||previous.seats[i]?.publicCards||seat.folded)return;
   for(let j=0;j<2;j++){
    const card=document.getElementById(`mp-hole-${i}-${j}`);if(!card)continue;
    const box=card.getBoundingClientRect(),scene=document.createElement('span');scene.className='public-flip';scene.setAttribute('aria-hidden','true');
    Object.assign(scene.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'});
    const rotor=document.createElement('span');rotor.className='public-flip-rotor';
    const back=document.createElement('span');back.className='card card-back public-flip-back';
    const face=card.cloneNode(true);face.removeAttribute('id');face.classList.add('public-flip-face');
    rotor.append(back,face);scene.append(rotor);document.body.append(scene);nodes.push(scene);
    const visibility=card.style.visibility;card.style.visibility='hidden';const restore=()=>{card.style.visibility=visibility;scene.remove();};cleanups.push(restore);
    animate(rotor,[{transform:'rotateY(0deg)'},{transform:'rotateY(180deg)'}],{duration:TIME.reveal,easing:MOVE,fill:'forwards'});later(restore,TIME.reveal);count++;
   }
  });return count?TIME.reveal:0;
 }
 function payoutGroups(pots){return (pots||[]).flatMap(p=>p.shares.map(share=>share.awards.filter(a=>a.amount>0))).filter(group=>group.length);}
 function collect(mode,group,duration){
  const source=document.querySelector(mode==='mp'?'#mp-community strong':'#sim-pot');if(!source)return;
  const a=source.getBoundingClientRect(),seats=document.querySelectorAll(mode==='mp'?'.mp-oval .mp-seat':'#players .seat');
  for(const award of group){const target=seats[award.player];if(!target)continue;const b=target.getBoundingClientRect(),chip=document.createElement('span');chip.className='fx-chip';chip.textContent='●●';chip.setAttribute('aria-hidden','true');Object.assign(chip.style,{left:a.left+a.width/2+'px',top:a.top+'px'});document.body.append(chip);nodes.push(chip);
   const dx=b.left+b.width/2-a.left-a.width/2,dy=b.top+b.height/2-a.top;
   animate(chip,[{transform:'translate(0,0)'},{transform:`translate(${dx/2}px,${dy/2-20}px)`,offset:.5},{transform:`translate(${dx}px,${dy}px)`}],{duration,easing:MOVE,fill:'forwards'});later(()=>chip.remove(),duration);
  }
 }
 // Reveal → best five → main/side pots (A then B) → result; accounting is already settled.
 function winner(dialog,{mode='mp',pots=[],revealDelay=0,showdown=true}={}){
  if(!on()){highlightResults();dialog.showModal();return;}
  const groups=payoutGroups(pots),duration=groups.length?Math.min(TIME.payout,TIME.collection/groups.length):0;
  later(()=>{if(showdown)highlightResults();cue(document.querySelector(mode==='mp'?'.mp-oval .seat-winner':'#players .seat-winner'));},revealDelay);
  const start=revealDelay+(showdown?TIME.highlight:0);
  groups.forEach((group,i)=>later(()=>collect(mode,group,duration),start+i*duration));
  later(()=>{if(!document.hidden&&!dialog.open)dialog.showModal();},start+groups.length*duration);
 }
 // Crisp waveform (ms): split, alternate the inner edges on the riffle
 // peaks, push the halves together, lift and tap the deck square.
 const SHUFFLE={
  split:120,drops:[170,215,275,330,400,455,505,550,605,697],
  push:720,square:875,lift:910,tap:970,settle:1050,
  glide:'cubic-bezier(.32,0,.23,1)',fall:'cubic-bezier(.45,0,.82,.55)'
 };
 function riffle(el,i,duration){
  const {split,drops,push,square,lift,tap,settle,glide,fall}=SHUFFLE;
  const side=i%2?1:-1,layer=(drops.length-1-i)*1.2;
  const frame=(ms,x,y,angle,tilt,easing=glide)=>({
   offset:ms/duration,easing,
   transform:`perspective(480px) translate3d(${side*x}px,${layer+y}px,0) rotateZ(${side*angle}deg) rotateY(${side*tilt}deg) rotateX(12deg)`
  });
  const drop=drops[i],release=Math.max(split,drop-85);
  return animate(el,[
   frame(0,0,0,0,0),
   frame(split,42,-10,9,26),
   frame(release,42,-10,9,26,fall),
   frame(drop,23,2,5,0),
   frame(push,23,2,5,0),
   frame(square,2,0,1,0),
   frame(lift,1,-8,0,0,fall),
   frame(tap,0,2,0,0),
   frame(settle,0,0,0,0),
   frame(duration,0,0,0,0)
  ],{duration,fill:'both'});
 }
 async function shuffle(){
  if(!on())return true;
  const dialog=document.createElement('dialog');
  dialog.className='fx-shuffle';
  dialog.setAttribute('aria-label','Preparing hand');
  const back='<i class="card-back"></i>';
  dialog.innerHTML='<div class="fx-stacks" aria-hidden="true">'+back.repeat(SHUFFLE.drops.length)+'</div><h2>Shuffling…</h2><button>Pause preparation</button>';
  document.body.append(dialog);
  dialog.showModal();
  const cards=[...dialog.querySelectorAll('i')];
  const motions=cards.map((el,i)=>riffle(el,i,GameSound.shuffleDuration));
  GameSound.shuffle(motions[0]);
  return new Promise(resolve=>{
   let finished=false;
   function finish(ok){
    if(finished)return;
    finished=true;
    if(!ok)GameSound.stop();
    dialog.close();dialog.remove();abortShuffle=null;
    resolve(ok);
   }
   abortShuffle=()=>finish(false);
   dialog.querySelector('button').onclick=clear;
   dialog.oncancel=e=>{e.preventDefault();clear();};
   motions[0].finished.then(()=>finish(true),abortShuffle);
  });
 }
 // Pitch edge to edge, sweep the backs under one another to the left,
 // turn the packet over in transit, then spread from the top to the right.
 const FLOP={pitch:440,rest:120,gather:480,lift:650,spread:480,middleSlide:245,stagger:60,
  dealEase:'cubic-bezier(.32,0,.2,1)',spreadEase:'cubic-bezier(.29,0,.58,1)'};
 function fullFlop(game){
  return on()&&game.queue.length===3&&game.queue[0].stage==='flop';
 }
 function stageFlop(mode,board){
  if(!on())return;
  document.documentElement.classList.add('flop-dealing');
  const community=document.getElementById(mode==='mp'?'mp-community':'sim-community');
  const label=community.querySelector('.board-stage');
  if(label)label.textContent=(community.querySelectorAll('.board-line').length>1?'Board '+'ABC'[board]+' · ':'')+'Flop';
  const deck=document.getElementById(mode==='mp'?'mp-deck':'deck-source');
  const scroll=document.getElementById(mode==='mp'?'game-scroll':'sim-scroll');
  // Keep the pitch visible below the sticky board on crowded, short tables.
  const bottom=Math.min(window.innerHeight,scroll.getBoundingClientRect().bottom);
  scroll.scrollTop+=Math.max(0,deck.getBoundingClientRect().bottom+8-bottom);
 }
 async function flop(mode,events){
  stageFlop(mode,events[0].board);
  const prefix=mode==='mp'?'mp-':'';
  const deck=document.getElementById(prefix?'mp-deck':'deck-source');
  const center=deck.closest('.mp-center').getBoundingClientRect(),source=deck.getBoundingClientRect();
  const slots=events.map((e,i)=>document.getElementById(prefix+'board-'+e.board+'-'+i));
  const targets=slots.map(el=>el.getBoundingClientRect());
  const {width:w,height:h}=targets[0],font=getComputedStyle(slots[0]).fontSize;
  const scale=Math.min(.78,(center.width-6)/(3*w)),stride=w*scale;
  const x=center.left+center.width/2,y=source.top-h*scale/2-6;
  const pose=(cx,cy,size=1,angle=0)=>'translate3d('+(cx-w/2)+'px,'+(cy-h/2)+'px,0) rotate('+angle+'deg) scale('+size+')';
  const origin=pose(source.left+source.width/2,source.top+source.height/2,source.width/w,-6);
  const landed=targets.map(t=>pose(t.left+w/2,t.top+h/2));
  const left=x-stride;
  const staged=events.map((_,i)=>pose(left+i*stride,y,scale));
  const stack=events.map((_,i)=>pose(left+i,y+i,scale));
  const packet=[],motions=[],speed=Preferences.get().speed;
  function move(el,frames,duration,delay=0,easing=FLOP.dealEase){
   const a=el.animate(frames,{duration:duration/speed,delay:delay/speed,easing,fill:'both'});
   motions.push(a);
   return a.finished;
  }
  const cancel=()=>motions.forEach(a=>a.cancel());
  cleanups.push(cancel);
  window.addEventListener('resize',cancel);
  try{
   for(const [i,event] of events.entries()){
    // Pitch from the right, keeping the visual array in left-to-right order.
    const slot=events.length-1-i;
    const el=document.createElement('span');
    el.className='public-flip flop-card';
    el.setAttribute('aria-hidden','true');
    Object.assign(el.style,{left:0,top:0,width:w+'px',height:h+'px',zIndex:1203-slot,fontSize:font});
    el.innerHTML='<span class="public-flip-rotor"><span class="card card-back"></span></span>';
    document.body.insertBefore(el,packet[0]??null);packet.unshift(el);
    document.getElementById(prefix+'remaining').textContent=52-event.position;
    GameSound.deal(event,i);
    const arc=pose((source.left+source.width/2+left+slot*stride)/2,y+10,scale,-5);
    await move(el,[{transform:origin},{transform:arc,offset:.55},{transform:staged[slot]}],FLOP.pitch);
   }
   // In one sweep the right card catches the middle, then both tuck under the stationary left card.
   await Promise.all([1,2].map(i=>move(packet[i],[
    {transform:staged[i]},
    {transform:pose(x+i-1,y+i-1,scale),offset:.5},
    {transform:stack[i]}
   ],FLOP.gather,FLOP.rest)));
   const tx=targets[0].left+w/2,ty=targets[0].top+h/2;
   const apex=pose((left+tx)/2-12,(y+ty)/2-Math.abs(y-ty)*.12,(1+scale)/2,-4);
   // Reveal in board order and reverse the layers edge-on during the flip.
   packet.forEach((el,i)=>el.firstElementChild.insertAdjacentHTML('beforeend',card(events[i].card,'public-flip-face')));
   await Promise.all(packet.flatMap((el,i)=>[
    move(el,[
     {transform:stack[i],zIndex:1203-i},
     {transform:apex,offset:.5,zIndex:1203-i},
     {transform:apex,offset:.5,zIndex:1201+i},
     {transform:landed[0],zIndex:1201+i}
    ],FLOP.lift),
    move(el.firstElementChild,[{transform:'rotateY(0deg)'},{transform:'rotateY(180deg)'}],FLOP.lift)
   ]));
   // The top card leads, carrying the middle card just one slot before sliding free.
   await Promise.all([
    move(packet[2],[{transform:landed[0]},{transform:landed[2]}],FLOP.spread,0,FLOP.spreadEase),
    move(packet[1],[{transform:landed[0]},{transform:landed[1]}],FLOP.middleSlide,FLOP.stagger,FLOP.spreadEase)
   ]);
  }catch(error){
   if(error.name!=='AbortError')throw error;
  }finally{
   window.removeEventListener('resize',cancel);
   cleanups=cleanups.filter(fn=>fn!==cancel);
   packet.forEach(el=>el.remove());
  }
 }
 const dealingLocks=new Set();let dealingShield=null,lockedSurfaces=[];
 function unlockDealing(){
  dealingLocks.clear();dealingShield?.remove();dealingShield=null;
  document.documentElement.classList.remove('cards-dealing','flop-dealing');
  lockedSurfaces.forEach(([el,inert])=>{el.inert=inert;});lockedSurfaces=[];
 }
 function lockDealing(){
  const token={};dealingLocks.add(token);
  if(!dealingShield){
   document.documentElement.classList.add('cards-dealing');
   lockedSurfaces=[...document.querySelectorAll('#pocket-app,#simulation')].map(el=>[el,el.inert]);
   lockedSurfaces.forEach(([el])=>{el.inert=true;});
   dealingShield=document.createElement('div');dealingShield.className='dealing-shield';dealingShield.setAttribute('role','status');dealingShield.setAttribute('aria-label','Dealing cards');document.body.append(dealingShield);
  }
  return ()=>{dealingLocks.delete(token);if(!dealingLocks.size)unlockDealing();};
 }
 // Keep programmatic table positioning available; block only user input during a deal.
 for(const type of ['wheel','touchmove','pointerdown','click','keydown'])document.addEventListener(type,e=>{
  if(!dealingLocks.size||e.target.closest?.('dialog[open],#break-notice,#online-pause-deal'))return;
  if(type==='keydown'&&(e.metaKey||e.ctrlKey||e.altKey))return;
  e.preventDefault();e.stopImmediatePropagation();
 },{capture:true,passive:false});
 window.addEventListener('blur',unlockDealing);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)unlockDealing();});
 async function moveDealer(previous,next){
  if(previous===next||!on())return true;
  const seats=document.querySelectorAll('.mp-oval .mp-seat'),marker=seats[next]?.querySelector('.dealer');
  if(!marker||!seats[previous])return true;
  const from=seats[previous].getBoundingClientRect(),to=marker.getBoundingClientRect();
  const motion=animate(marker,[{transform:`translate(${from.right-to.right}px,${from.top-to.top}px)`},{transform:'translate(0,0)'}],{duration:TIME.dealer,easing:MOVE});
  try{await motion.finished;return true;}catch{return false;}
 }
 const highlighted=new Set();
 function highlightResults(){
  for(const el of document.querySelectorAll('[data-winning-hand]')){
   const key=el.dataset.winningHand;if(highlighted.has(key))continue;
   highlighted.add(key);
   if(el.closest('details')?.open&&on())animate(el,[{opacity:.55},{opacity:1}],{duration:TIME.highlight});
  }
 }
 function install(){
 document.body.dataset.effects='true';
 const seen=new Map();new MutationObserver(()=>{if(!on())return;for(const [key,selector] of [['mp-actor','.mp-oval .acting'],['sim-actor','#players .acting'],['mp-street','#mp-community .board-stage'],['sim-street','#stage .board-stage']]){const el=document.querySelector(selector),value=key.includes('actor')?el?.querySelector('strong,.seat-name')?.textContent:el?.textContent;if(seen.get(key)!==value){const old=seen.get(key);seen.set(key,value);if(old&&value)later(()=>cue(document.querySelector(selector)),key.includes('actor')?TIME.chip:0);}}}).observe(document.body,{childList:true,subtree:true});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>{clear();});
 }
 // Any new user action cancels obsolete decoration, never game state or card travel.
 document.addEventListener('click',()=>{if(!abortShuffle)clear();},true);
 window.addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 document.addEventListener('DOMContentLoaded',install);
 return {stageFlop,fullFlop,flop,dealEase:'cubic-bezier(.22,.7,.3,1)',get enhanced(){return enhanced;},clear,shuffle,winner,reveal,fold,payoutGroups,snapshot,contribution,moveDealer,resetHighlights:()=>highlighted.clear(),lockDealing,unlockDealing};
})();
