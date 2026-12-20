let serverOffset=0,holeRevealTimer;
const serverNow=()=>Date.now()+serverOffset;
'use strict';
const content=document.getElementById('content'),status=document.getElementById('status'),error=document.getElementById('error'),app=document.getElementById('pocket-app');
const settings=document.getElementById('settings-panel'),confirmation=document.getElementById('confirm-action'),winner=document.getElementById('winner-popup');
const requests=document.getElementById('requests-panel');
let rulesOpen=false,rulesChanged=false,requestsKey='',entryName='',entryCode=new URLSearchParams(location.search).get('room')||'';
let confirmationReturn=null;
const key='pocket-poker-lan-guest-v1';
let token,lastView,concealed=false,viewingTable=false,turnKey='',clock,leaving=false,returnOffer=false,raiseAmount=null,dialogCommand=null,unlockDeal=null,flight=null,catchingUp=true,pageActive=true;
const collapsedBoards=boardDisclosure();
try{token=localStorage.getItem(key);}catch{error.textContent='Storage unavailable. Reloading may lose your seat.';}
const socket=io({auth:{token},transports:['websocket'],autoConnect:false});
function text(tag,value='',cls=''){const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e;}
function markup(tag,value,cls=''){const e=text(tag,'',cls);e.innerHTML=value;return e;}
function button(label,action,cls=''){const b=text('button',label,cls);b.type='button';b.onclick=action;return b;}
function cards(values,cls='hole-cards',idPrefix=''){
  const row=text('div','',cls);
  values.forEach((c,i)=>row.append(markup('span',c?card(c,'',idPrefix?idPrefix+i:''):`<span ${idPrefix?`id="${idPrefix+i}"`:''} class="card card-back" aria-label="Face-down card"></span>`)));
  return row;
}
function clearEffects(){if(typeof FX!=='undefined')FX.clear();flight?.cancel();flight=null;unlockDeal?.();unlockDeal=null;}
function closeDialog(dialog,focus=true){dialog.close();if(dialog===settings)document.documentElement.classList.remove('settings-open');if(focus)document.getElementById('online-settings')?.focus();}
function ask(title,description,label,cls,action){
  confirmationReturn=document.activeElement?.id;concealed=true;render(lastView);confirmation.replaceChildren(text('h2',title),text('p',description));
  const actions=text('div','','action-row');actions.append(button(label,()=>{confirmation.close();dialogCommand=null;action();if(requests.open)(document.getElementById(confirmationReturn)||document.getElementById('requests-close'))?.focus();},cls),button('Cancel',()=>{confirmation.close();dialogCommand=null;(requests.open?document.getElementById(confirmationReturn)||document.getElementById('requests-close'):document.getElementById('online-settings'))?.focus();}));
  confirmation.append(actions);confirmation.setAttribute('aria-label',title);confirmation.showModal();
  dialogCommand={room:lastView?.code,revision:lastView?.revision,phase:lastView?.phase,host:lastView?.host,status:lastView?.status};actions.children[1].focus();
}
function send(command){
  if(!socket.connected){error.textContent='Disconnected. Wait before trying again.';return;}
  error.textContent='';clearEffects();winner.close();
  const request={roomCode:lastView?.code,...command};
  socket.timeout(5000).emit('command',request,(err,response)=>{
    if(err){error.textContent='No reply yet. Reconnect to check the current table before retrying.';return;}
    if(!response.ok){error.textContent=response.error;if(response.view)render(response.view);return;}
    if(command.type==='leave'&&response.view.status!=='closed'){leaving=true;socket.disconnect();render({status:'left'});return;}
    returnOffer=false;render(response.view);if(settings.open)settingsFields();
  });
}
function bet(v,action,amount){
  const all=action==='raise'&&amount===v.legal.max||action==='call'&&v.legal.call===v.players.find(p=>p.id===v.you).chips;
  const title=action==='fold'?'Fold hand?':action==='check'?'Check turn?':all?'Commit all chips?':action==='call'?'Call bet?':v.currentBet?'Raise bet?':'Place bet?';
  const caption=action==='fold'?'Leave this hand. Chips already in the pot stay there.':action==='check'?'Stay in this hand without adding chips. Your turn ends.':action==='call'?`Pay ${chipCount(v.legal.call)} to match the bet${all?', using your remaining chips':''}.`:`Pay ${chipCount(amount-(v.players.find(p=>p.id===v.you).paid||0))} now · ${amount} total this round${all?' · All-in':''}.`;
  const warning=all||action==='call'&&v.players.some(p=>!p.folded&&p.chips===0)
    ?' If betting ends with an all-in, remaining hands become public.':'';
  ask(title,caption+warning,all?'All-in':action==='call'?'Confirm call':action==='check'?'Confirm check':action==='fold'?'Fold hand':'Confirm '+(v.currentBet?'raise':'bet'),action==='fold'?'danger':all?'confirm-all':action==='raise'?'confirm-raise':action==='call'?'confirm-call':'primary',()=>send({type:'bet',roomCode:v.code,action,amount,revision:v.revision,id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}));
}
function guidance(g){
  const d=text('details','','eq-guidance');d.open=true;d.id='online-guidance';d.append(text('summary','Hand details'));
  const body=text('section','','hand-guidance');body.append(text('h3','You have · '+g.category),text('p',g.description));
  function group(list){const row=text('div','','guide-cards');for(const c of list||[]){const item=markup('div',card(c.card,c.defining?'defining':''),'guide-card');item.append(text('small',c.source,'guide-source'),text('small',c.role));row.append(item);}return row;}
  if(g.cards?.length)body.append(group(g.cards));if(g.boardOnly)body.append(text('p','Your best hand is on the board; your hole cards do not improve it.'));
  for(const draw of g.draws||[]){const row=text('div','','draw-guide');row.append(text('strong',draw.title),text('p',draw.description));for(const pattern of draw.patterns||[])row.append(group(pattern.cards));body.append(row);}
  d.append(body);return d;
}
function header(v){
  const h=text('div','','game-top screen-head');h.append(markup('div',pocketBrand(),'brand-small brand-home'));
  const actions=text('div','','header-actions');
  if(!['game','lobby'].includes(v.status)){const back=button('Back',()=>{location.href='/';},'back-control');back.innerHTML=uiIcon('back')+'Back';actions.append(back);}
  const gear=button('',openSettings,'settings-gear');gear.innerHTML=uiIcon('settings');gear.id='online-settings';gear.setAttribute('aria-label','Settings');gear.disabled=false;actions.append(gear);h.append(actions);return h;
}
function confirmLeave(){
  const v=lastView,me=v.players.find(p=>p.id===v.you&&!p.vacant);
  let message='Leave this lobby. The room closes if you are the last player.';
  if(v.status==='game'){
    if(!me)message=v.host===v.you?'You will stop hosting. Another connected player can take over.':'You will give up your place for the next hand.';
    else if(v.config?.format!=='casual')message=me.name+', your tournament seat stays reserved. Another player can call clock while you are away.';
    else{
      const timing=v.phase==='result'?'now':'after this hand';
      const effect=v.phase==='result'||me.folded?'':me.chips===0?' Your all-in hand stays live.':' You will fold on your turn.';
      message=me.name+', your seat will be released '+timing+'.'+effect+' Your remaining chips leave the table.';
    }
  }
  ask('Leave room?',message,'Leave room','leave-room',()=>{if(settings.open)closeDialog(settings,false);send({type:'leave'});});
}
function openSettings(){
  if(confirmation.open)return;
  closeRequests(false);concealed=true;clearEffects();render(lastView);settingsFields();document.documentElement.classList.add('settings-open');settings.showModal();
}
function settingsFields(){
  const v=lastView,prefs=Preferences.get();settings.replaceChildren();const heading=text('div','','settings-heading');heading.append(text('h2','Settings'),button('Close',()=>closeDialog(settings)));settings.append(heading,text('h3','On this device'));
  function toggle(label,checked,change){const l=text('label','','theme-setting'),input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');input.checked=checked;input.onchange=()=>{change(input.checked);document.documentElement.dataset.reducedMotion=String(Preferences.reduced());render(lastView);feedback.textContent=Preferences.error||'';};l.append(text('span',label),input);settings.append(l);}
  toggle('Dark mode',prefs.dark,value=>Preferences.set('dark',value));toggle('Quote chip amounts',prefs.quoteChips,value=>Preferences.set('quoteChips',value));toggle('Show seat positions',prefs.positions,value=>Preferences.set('positions',value));toggle('Reduce motion',prefs.motion==='reduced',value=>Preferences.set('motion',value?'reduced':'device'));
  function radioChoices(name,title,options){
    const fieldset=text('fieldset','','setting-choices'),row=text('div','','choice-row');
    for(const [value,caption] of options){
      const label=text('label'),input=document.createElement('input');
      input.type='radio';input.name='online-'+name;input.value=value;input.checked=prefs[name]===value;
      input.onchange=()=>{Preferences.set(name,value);if(name==='tens')render(lastView);feedback.textContent=Preferences.error||'';};
      label.append(input,text('span',caption));row.append(label);
    }
    fieldset.append(text('legend',title),row);settings.append(fieldset);
  }
  radioChoices('tens','Show tens as',[['10','10'],['T','T']]);
  radioChoices('suitColors','Suit colors',[['four','Four colors'],['two','Red and black']]);
  settings.append(text('p','Your device’s reduced-motion preference is always respected. Shared dealing speed is controlled by the laptop.'));
  const feedback=text('p',Preferences.error||'');feedback.setAttribute('role','status');settings.append(feedback);
  if(!['lobby','game','pending'].includes(v.status))return;
  settings.append(text('h3','Room'),text('p',v.code,'room-code'));
  if(v.config)settings.append(text('p',`${v.config.format==='tournament'?'Tournament · '+v.config.levelMinutes+' minutes per level':'Casual · Fixed 1/2 blinds'} · ${v.config.startingStack} starting chips · ${v.config.clockSeconds}s called clock. Rules stay fixed until the next game.`));
  const link=text('a','Invitation link','invite-link');link.href='/online?room='+encodeURIComponent(v.code);link.textContent=new URL(link.href,location.href||'http://localhost').href;settings.append(link);
  const controls=text('div','','room-controls');
  controls.append(button('Copy invitation',async()=>{try{await navigator.clipboard.writeText(link.textContent);feedback.textContent='Invitation copied.';}catch{feedback.textContent='Copy the invitation address above to share it.';}}));
  if(v.status==='lobby'&&v.host===v.you)controls.append(button('Hand guidance: '+(v.guidance===false?'Off':'On'),()=>send({type:'guidance',enabled:lastView.guidance===false})));
  if(v.status==='game'){controls.append(roomAdministration(v,true));}
  if(v.status!=='pending')controls.append(button('Leave room',confirmLeave));
  settings.append(controls);
  if(v.host===v.you){const danger=text('section','','room-danger');danger.append(button('Delete room',()=>ask('Delete room?','This ends the game for everyone. An unfinished hand and its pot will be discarded. This room code will stop working.','Delete room','danger',()=>{closeDialog(settings,false);send({type:'delete-room',roomCode:v.code});}),'danger'));settings.append(danger);}
}
function requestButton(v){
  const b=button('Requests · '+((v.pending?.length||0)+(v.chipRequests?.length||0)),openRequests);b.id='online-requests';return b;
}
function openRequests(){
  if(confirmation.open)return;closeDialog(settings,false);concealed=true;clearEffects();render(lastView);requestsKey='';requests.showModal();document.documentElement.classList.add('settings-open');renderRequests(lastView);requests.querySelectorAll('button')[0]?.focus();
}
function closeRequests(focus=true){
  requests.close();document.documentElement.classList.remove('settings-open');requestsKey='';if(focus)(document.getElementById('online-requests')||document.getElementById('break-shortcut'))?.focus();
}
function renderRequests(v){
  if(!requests.open)return;
  if(v.host!==v.you||!['game','lobby'].includes(v.status)){closeRequests(false);return;}
  const key=JSON.stringify([v.pending,v.chipRequests,v.approvedChips,v.waiting,v.players.map(p=>[p.id,p.name]),v.config?.startingStack]);
  if(key!==requestsKey){
    requestsKey=key;const focus=document.activeElement?.id,scroll=requests.scrollTop;
    requests.replaceChildren();const heading=text('div','','settings-heading');const close=button('Close requests',()=>closeRequests());close.id='requests-close';heading.append(text('h2','Requests'),close);requests.append(heading);
    const urgent=text('div');urgent.id='requests-urgent';requests.append(urgent);
    function section(title,items,empty){const group=text('section','','request-group');group.append(text('h3',title));if(!items.length){const message=text('p',empty,'subtle');group.append(message);if(title==='Join requests')group.append(copyInvitation(v,message));}requests.append(group);return group;}
    const joins=section('Join requests',v.pending||[],'No one is waiting to join. Share your invitation to invite friends.');
    for(const p of v.pending||[]){const row=text('article','','request-card'),actions=text('div','','request-actions');row.append(text('strong',p.name),text('p','Waiting for your approval.'));
      for(const [label,type,cls] of [['Approve player','approve','primary'],['Decline player','remove','']]){const b=button(label,()=>send({type,guest:p.id}),cls);b.id='request-'+type+'-'+p.id;actions.append(b);}row.append(actions);joins.append(row);}
    const chips=section('Chip requests',v.chipRequests||[],'No chip requests waiting.');
    for(const id of v.chipRequests||[]){const player=v.players.find(p=>p.id===id);if(!player)continue;const row=text('article','','request-card'),actions=text('div','','request-actions');row.append(text('strong',player.name),text('p',v.config.startingStack+' chips · added next hand'));
      const approve=button('Add '+v.config.startingStack+' chips',()=>ask('Add chips?',`Add ${v.config.startingStack} chips to ${player.name} before the next hand.`,'Add '+v.config.startingStack+' chips','primary',()=>send({type:'chips-decision',guest:id,approve:true})),'primary');approve.id='request-chips-'+id;actions.append(approve,button('Decline',()=>send({type:'chips-decision',guest:id,approve:false})));row.append(actions);chips.append(row);}
    for(const id of v.approvedChips||[])requests.append(text('p',(v.players.find(p=>p.id===id)?.name||'Player')+' · Approved · '+v.config.startingStack+' chips arrive next hand.','queued-status'));
    for(const p of v.waiting||[])requests.append(text('p',p.name+' · '+(p.ready?'Ready to join next hand':'Approved · waiting for Ready'),'queued-status'));
    requests.scrollTop=scroll;if(focus)(document.getElementById(focus)||document.getElementById('requests-close'))?.focus({preventScroll:true});
  }
  timingFeedback(v);
}
function copyInvitation(v,feedback){
  const url=new URL('/online?room='+encodeURIComponent(v.code),location.href).href;
  return button('Copy invitation',async()=>{try{await navigator.clipboard.writeText(url);feedback.textContent='Invitation copied.';}catch{feedback.textContent='Copy this address: '+url;}});
}
function roomAdministration(v,inSettings=false){
  const area=text('section','','room-administration');if(v.status!=='game')return area;
  const host=v.you===v.host,me=v.players.find(p=>p.id===v.you),waiting=v.waiting?.find(p=>p.id===v.you);
  if(waiting)area.append(text('p',waiting.ready?'Ready · joining next hand':'You have a place. Ready to join the next hand?'),button(waiting.ready?'Not ready':'Ready',()=>send({type:'ready',ready:!waiting.ready}),'primary'));
  if(v.phase==='paused'){if(host&&inSettings)area.append(button('Resume game',()=>{closeDialog(settings);send({type:'resume'});},'primary'));}
  else if(v.phase!=='save-error')area.append(button(host?'Pause game':'Request break',()=>send({type:host?'break':'request-break'})));
  if(v.phase==='turn'&&v.actor!==v.you&&(host||me&&!me.folded)){
    area.append(text('p',(v.players.find(p=>p.id===v.actor)?.name||'Player')+' is acting','acting-status'));
    const call=button('Call clock',()=>ask('Call clock?',`Give the acting player ${v.config?.clockSeconds||60} seconds. At expiry they check if free, otherwise fold.`,'Start clock','primary',()=>send({type:'call-clock',actor:v.actor,revision:v.revision})));call.dataset.callClock='true';call.disabled=!!v.deadline||serverNow()<(v.clockAvailableAt||0);area.append(call);
  }
  const clockText=text('p','','timer');clockText.dataset.publicClock='true';area.append(clockText);
  if(v.config?.format==='casual'&&me&&!me.vacant&&!me.leaving){const pending=v.chipRequests?.includes(v.you)||v.approvedChips?.includes(v.you),b=button(pending?(v.approvedChips?.includes(v.you)?'Approved · '+v.config.startingStack+' chips next hand':'Waiting for host approval'):'Request '+v.config.startingStack+' chips',()=>send({type:'request-chips'}));b.disabled=!!pending;area.append(b);}
  if(host)area.append(requestButton(v));
  if(v.waiting?.length)area.append(text('p','Joining: '+v.waiting.map(p=>p.name+(p.ready?' · Ready':' · Not ready')).join(', ')));
  if(v.approvedChips?.length)area.append(text('p','Chips queued for next hand: '+v.approvedChips.map(id=>v.players.find(p=>p.id===id)?.name||'Player').join(', ')));
  if(v.phase==='result'&&v.config?.format==='casual'&&v.canDealNextHand===false)area.append(text('p','Waiting for at least two players with chips. Approve additions or a ready newcomer to continue.'));
  if(v.ledger?.length){const history=text('details');history.append(text('summary','Table activity'));for(const e of v.ledger)history.append(text('p',e.name+' · '+e.kind+' · '+Math.abs(e.amount)+' chips'));area.append(history);}
  return area;
}
function timingFeedback(v){
  let notice=document.getElementById('break-notice');
  if(!notice){notice=text('aside','','break-notice');notice.id='break-notice';document.body.append(notice);}
  const noticeHome=requests.open?document.getElementById('requests-urgent'):document.getElementById('online-urgent');
  if(noticeHome&&notice.parentElement!==noticeHome)noticeHome.append(notice);
  notice.className='break-notice confirmation-dialog';
  const shortcut=document.getElementById('break-shortcut');
  if(shortcut){
    const seconds=Math.ceil(((v.breakNotice?.expiresAt||0)-serverNow())/1000);
    shortcut.hidden=seconds<=0;
    shortcut.textContent=seconds>0?'Break requested · '+seconds+'s':'';
  }
  const n=v.breakNotice,shown=noticeHome&&n&&n.expiresAt>serverNow()&&v.you===v.host;
  if(!shown){notice.replaceChildren();notice.hidden=true;notice.dataset.request='';if(noticeHome&&v.status==='game'&&v.breakFeedback?.expiresAt>serverNow()&&(v.host===v.you||v.breakFeedback.players.includes(v.you))){notice.hidden=false;notice.append(text('p',v.breakFeedback.text));}}
  else{
    notice.hidden=false;notice.setAttribute('role','status');
    const key=String(n.expiresAt)+n.players.join(',');
    if(notice.dataset.request!==key){notice.dataset.request=key;notice.replaceChildren();const timer=text('p');timer.id='break-request-time';const actions=text('div','','action-row');actions.append(button('Grant break',()=>send({type:'break-decision',approve:true}),'primary'),button('Cancel',()=>send({type:'break-decision',approve:false})));notice.append(text('h2','Grant break?'),text('p',n.players.map(id=>v.players.find(p=>p.id===id)?.name||'Player').join(', ')),timer,actions);}
    const timer=document.getElementById('break-request-time');if(timer)timer.textContent=Math.ceil((n.expiresAt-serverNow())/1000)+' seconds to respond';
  }
  for(const e of document.querySelectorAll('[data-call-clock]'))e.disabled=!!v.deadline||serverNow()<(v.clockAvailableAt||0);
  for(const e of document.querySelectorAll('[data-public-clock]'))e.textContent=v.deadline?'Decision time · '+Math.max(0,Math.ceil((v.deadline-serverNow())/1000))+'s':'';
}
socket.on('timing',data=>{
  if(lastView?.status!=='game')return;if(data.serverTime!==undefined)serverOffset=data.serverTime-Date.now();Object.assign(lastView,data);
  const e=document.getElementById('online-level');if(e)e.textContent=tournamentTime(lastView.config,lastView.elapsed,lastView.chipSupply||1,lastView.bigBlind||2);
  timingFeedback(lastView);
});
let equityGeneration=0,equityKey='',equityWorkers=[],equityResults=[],equityProgress='';
function updateEquity(v){
  const eligible=(v.players||[]).filter(p=>!p.folded);
  const valid=v.status==='game'&&v.publicCards&&v.phase!=='dealing'&&eligible.length>1&&eligible.every(p=>p.cards.length===2&&p.cards.every(Boolean))&&v.boards.every(b=>[0,3,4,5].includes(b.length));
  const key=valid?JSON.stringify([v.code,v.hand,v.boards,eligible.map(p=>p.cards)]):'';
  if(key===equityKey)return;
  const generation=++equityGeneration;
  equityWorkers.forEach(w=>w.terminate());equityWorkers=[];equityResults=[];equityKey=key;equityProgress='';
  if(!valid||typeof Worker==='undefined')return;
  equityProgress='Calculating hand equity…';
  function calculate(boardIndex){
    if(generation!==equityGeneration)return;
    const board=v.boards[boardIndex];
    try{
      const w=new Worker('/scripts/equity-worker.js');equityWorkers.push(w);
      w.onmessage=({data})=>{
        if(generation!==equityGeneration)return;
        if(data.error){equityProgress='Equity unavailable: '+data.error;w.terminate();}
        else{
          equityResults[boardIndex]=data.result;
          equityProgress=`Board ${String.fromCharCode(65+boardIndex)} · ${data.result.exact?'Exact':'Estimated'} · ${data.result.completed}/${data.result.total} boards`;
          if(data.result.done){w.terminate();if(boardIndex+1<v.boards.length)calculate(boardIndex+1);}
        }
        if(lastView)paintEquity(lastView);
      };
      w.onerror=()=>{if(generation===equityGeneration){equityProgress='Equity unavailable. Play can continue.';w.terminate();if(lastView)paintEquity(lastView);}};
      w.postMessage({id:boardIndex,input:{hands:eligible.map(p=>p.cards),board,dead:[...new Set(v.boards.flat())].filter(c=>!board.includes(c))}});
    }catch{equityProgress='Equity unavailable. Play can continue.';}
  }
  calculate(0);
}
function equityBars(v,p,i){const el=text('div','','mp-equity');el.id='online-equity-'+i;fillEquity(el,v,p);return el;}
function fillEquity(el,v,p){
  if(p.folded||!v.publicCards)return;
  const seat=v.players.filter(p=>!p.folded).findIndex(x=>x.id===p.id);
  el.innerHTML=v.boards.map((_,i)=>{const r=equityResults[i];return EquityBars.html(r?.players?.[seat]?.equity,!r?.exact||!r?.done,v.boards.length>1?'ABC'[i]:'');}).join('');
}
function paintEquity(v){v.players?.forEach((p,i)=>{const el=document.getElementById('online-equity-'+i);if(el)fillEquity(el,v,p);});const label=document.getElementById('online-equity-status');if(label)label.textContent=equityProgress;}
function boardView(v){
  const boardIndex=v.event?.board??v.boardIndex??0;
  collapsedBoards.follow(v.boards,boardIndex,v.phase==='dealing');
  const board=text('section','','mp-board');board.id='mp-community';board.setAttribute('aria-label','Community cards');
  const strip=text('div','','pot-strip');strip.append(text('strong',potLabel(v.pot,v.phase==='result'?v.players.map(p=>p.award||0):null)),markup('span',communityMeta(v.boards,v.shared,v.phase==='result'?'complete':v.stage,v.hand,true,(v.smallBlind??1)+'/'+(v.bigBlind??2),boardIndex)));board.append(strip);if(v.config?.format==='tournament'){const level=text('p',tournamentTime(v.config,v.elapsed||0,v.chipSupply||1,v.bigBlind||2),'subtle');level.id='online-level';board.append(level);}
  v.boards.forEach((b,i)=>{
    const line=text('div','','board-line'),toggle=button('ABC'[i],()=>{collapsedBoards.toggle(i);render(v);document.getElementById('online-toggle-'+i)?.focus({preventScroll:true});},'board-name board-toggle');toggle.id='online-toggle-'+i;toggle.append(text('span'));toggle.setAttribute('aria-label','Board '+'ABC'[i]);toggle.setAttribute('aria-expanded',String(!collapsedBoards.has(i)));toggle.setAttribute('aria-controls','online-board-'+i);
    const row=markup('div',Array.from({length:5},(_,j)=>card(b[j],j<v.shared?'shared':'',`mp-board-${i}-${j}`)).join(''),'board-cards');row.id='online-board-'+i;row.hidden=collapsedBoards.has(i);line.append(toggle,row);board.append(line);
    const results=v.boardResults?.[i]||(v.pots||[]).flatMap((pot,j)=>pot.shares[i]?[{pot:j,...pot.shares[i]}]:[]);
    if(results.length&&v.boards.length>1){
      const brief=boardSummary(results,j=>v.players[j].name);
      toggle.append(text('b',brief,'board-brief'));toggle.setAttribute('aria-label','Board '+'ABC'[i]+', '+brief);
    }
    if(results?.length&&!collapsedBoards.has(i)){const verdict=text('div','','board-verdict');for(const share of results){const payout=text('div','','board-payout'),names=share.winners.map(seat=>v.players[seat].name).join(' + ');const name=text('div');if(results.length>1)name.append(text('small',share.pot?'Side pot '+share.pot:'Main pot','payout-label'));name.append(text('strong',names+(share.winners.length>1?' tie':' wins')));payout.append(name,text('span',share.amount+' chips','payout-amount'));verdict.append(payout);}if(v.phase!=='result')verdict.append(text('small','Paid after all boards finish.'));board.append(verdict);}
  });return board;
}
function resultAction(v){
  if(!v.gameOver&&v.canDealNextHand===false){
    const waiting=v.pending?.length||v.chipRequests?.length||v.waiting?.length;
    return button(waiting?'Review requests':'Invite player',()=>{winner.close();openRequests();},'primary');
  }
  return button(v.gameOver?'Return to lobby':'Next hand',()=>send({type:v.gameOver?'lobby':'next-hand'}),'primary');
}
function progression(v){
  const host=v.hostName||v.players.find(p=>p.id===v.host)?.name||'the host';
  const shared=text('section','','shared-actions');
  if(v.phase==='ready-to-deal'){
    const board=v.boards[v.boardIndex||0],next=v.remaining===52?'hole cards':({0:'flop',3:'turn',4:'river'}[board.length]||'cards');
    shared.append(text('h2','Ready to deal '+next+'?'),text('p','Take a moment to look at the table.','subtle'),v.host===v.you?button('Deal '+next+(v.boards.length>1?' · Board '+'ABC'[v.boardIndex||0]:''),()=>send({type:'deal'}),'primary'):text('p','Waiting for '+host+' to deal.'));
  }
  if(v.phase==='paused')shared.append(text('h2','Game paused'),text('p',v.pauseReason||'Waiting to resume.'),text('p','Offline: '+(v.players.filter(p=>p.online===false).map(p=>p.name).join(', ')||'Nobody'),'subtle'),v.host===v.you?button('Resume game',()=>send({type:'resume'}),'primary'):text('p','Waiting for '+host));
  if(v.phase==='save-error'){shared.append(text('h2','Saving failed'),text('p','Play is paused. The last accepted game is protected.'));if(v.host===v.you)shared.append(button('Retry saving',()=>send({type:'retry-save'}),'primary'));}
  if(v.phase==='result'){const heading=text('div','','result-heading');heading.append(text('h2',v.gameOver?'Game complete':'Hand result'));if(v.host===v.you)heading.append(resultAction(v));shared.append(heading);if(v.host!==v.you)shared.append(text('p','Waiting for '+host+' to continue.','subtle'));for(const p of v.players.filter(p=>p.award))shared.append(text('p',p.name+' won '+p.award+' chips.'));}
  if(v.breakRequested)shared.append(text('p','Break requested · finish this round first.','subtle'));
  return shared;
}
function holeCardsDealing(v){return v.stage==='dealing'||(!Preferences.reduced()&&v.event?.kind==='hole'&&serverNow()<v.eventAt+Math.min(v.cardDelay*.7,600));}
function ownView(v,focused,voting){
  const me=v.players.find(p=>p.id===v.you),own=text('section','',focused||voting?'turn-box':'own-hand');
  const heading=text('div','','private-heading');const title=text('h2');
  if(focused||voting)title.append(text('span',voting?'Runout vote':'Your turn','turn-label'),text('span',me.name));
  else title.textContent='Your hand';
  heading.append(title);
  if(focused||voting)heading.append(button('View table',()=>{concealed=true;viewingTable=true;render(v);}));own.append(heading);
  if((focused||voting)&&v.you===v.host){
    const shortcut=button('',openRequests);
    shortcut.id='break-shortcut';shortcut.hidden=true;own.append(shortcut);
  }
  if(v.deadline&&(focused||voting)){const timer=text('p','','timer');const tick=()=>timer.textContent=Math.max(0,Math.ceil((v.deadline-serverNow())/1000))+'s remaining';tick();clock=setInterval(tick,250);own.append(timer);}
  if(focused){own.append(text('p',turnContext(v.history,v.stage,i=>v.players[i].name,v.legal),'turn-context'));const amount=text('p','','turn-amount');amount.append(text('strong',callCost(v.legal)),text('span',chipCount(me.chips)+' available'));own.append(amount);}
  const strip=text('div','','private-strip');strip.append(cards(holeCardsDealing(v)||concealed&&!v.publicCards?me.cards.map(()=>null):me.cards,'private-cards'));
  if(!v.publicCards)strip.append(button(concealed?'Show my cards':'Hide my cards',()=>{concealed=!concealed;render(v);},'peek-control'));
  else if(v.guidance)strip.append(button(concealed?'Show hand details':'Hide hand details',()=>{concealed=!concealed;render(v);},'peek-control'));own.append(strip);
  if(v.guidance&&!concealed&&!holeCardsDealing(v))own.append(guidance(v.guidance));
  if(focused){
    const actions=text('div','','action-row betting-actions');
    function action(label,kind,cls=''){const b=button(label,()=>bet(v,kind),cls);b.dataset.bet=kind;return b;}
    actions.append(action('Fold','fold'),v.legal.owed?action(callAction(v.legal,me.chips),'call',v.legal.call===me.chips?'confirm-all':'primary'):action('Check','check','primary'));own.append(actions);
    if(v.legal.canRaise){
      const group=text('div','','raise-slider'),label=text('label','Bet size','visually-hidden'),slider=document.createElement('input');slider.id='online-amount';label.htmlFor=slider.id;slider.type='range';slider.min=v.legal.min;slider.max=v.legal.max;slider.step=1;slider.value=raiseAmount??v.legal.min;slider.setAttribute('aria-label','Bet size');
      const raise=button('',()=>bet(v,'raise',Number(slider.value)));raise.id='raise-action';const selection=text('p','','raise-selection');selection.id='raise-selection';
      const update=()=>{raiseAmount=Number(slider.value);const all=raiseAmount===v.legal.max;raise.dataset.bet=all?'all':'raise';raise.textContent=(all?'All-in · ':v.currentBet===0?'Bet ':'Raise to ')+chipLabel(all?me.chips:raiseAmount);selection.replaceChildren(text('strong','Pay '+chipCount(raiseAmount-(me.paid||0))+' now'));slider.setAttribute('aria-valuetext',raiseAmount+' chips total');};
      const range=text('div','','chip-adjust'),track=text('div'),labels=text('div','','range-labels');
      const less=button('−'),more=button('+');
      less.setAttribute('aria-label','Decrease by one chip');more.setAttribute('aria-label','Increase by one chip');
      labels.append(text('span','Min · '+v.legal.min),text('span','Max · '+v.legal.max));
      slider.disabled=v.legal.min===v.legal.max;
      range.hidden=slider.disabled;track.append(label,slider,labels);range.append(less,track,more);group.append(range,raise,selection);
      wireWager(slider,less,more,v.legal,update);own.append(group);
    }
  }else if(v.phase==='turn'&&v.actor!==v.you)own.append(text('p','Waiting for '+v.players.find(p=>p.id===v.actor)?.name,'subtle'));
  if(v.phase==='vote'&&!me.folded){own.append(text('h3','How many times should we deal?','vote-title'),text('p','The lowest choice decides. A missed vote counts as one run.','subtle'));if(v.myVote)own.append(text('p','Your vote: '+v.myVote+' · Waiting for others'));else{const choices=text('div','','run-options');for(const n of [1,2,3])choices.append(button(n+' run'+(n>1?'s':''),()=>send({type:'vote',count:n})));own.append(choices);}if(voting){const hands=text('section','','vote-hands');hands.append(text('h3','Other hands'));for(const p of v.players.filter(p=>!p.folded&&p.id!==v.you)){const h=text('div');h.append(text('strong',p.name),cards(p.cards));hands.append(h);}own.append(hands);}}
  return own;
}
function tableView(v){
  const visible=v.players.filter(p=>p.seated!==false),table=text('section','',`mp-oval seats-${visible.length} ${visible.length>6?'large-table':''}`);table.setAttribute('aria-label','Clockwise seats');
  const center=markup('div','<span id="mp-deck" class="card card-back" aria-label="Deck"></span>','mp-center');const burns=text('span',String(v.burns??0),'burn-holder');burns.id='mp-burn';burns.setAttribute('aria-label','Burn pile');center.append(burns,text('p',(v.remaining??52)+' in deck'));if(v.button!==undefined&&v.players[v.button]?.seated===false)center.append(text('p','Dealer button · empty seat'));table.append(center);
  v.players.forEach((p,i)=>{
    const row=text('div','',`mp-seat action-${p.actionColor||'neutral'}${p.folded?' folded':''}${p.id===v.actor?' acting':''}${v.phase==='result'?(p.award?' seat-winner':' seat-loser'):''}`);row.hidden=p.seated===false;row.style.cssText=seatStyle(visible.indexOf(p),visible.length);row.dataset.seatIndex=i;row.setAttribute('aria-label','Seat '+(i+1)+': '+p.name);
    row.innerHTML=actingSeatOutline();
    if(p.folded){const marker=markup('div',seatName(p.name,i),'fold-marker');marker.append(text('span',p.chips+' chips'),text('span','Folded'));row.append(marker);}
    row.append(text('span',p.id===v.actor?(p.id===v.you?'Your turn':'Acting'):'','seat-turn'),markup('div',seatName(p.name,i)),text('small',v.positions?.[i]||'','seat-position'),text('div',p.chips+' chips','chips'));
    if(i===v.button)row.append(text('span','D','dealer'));
    const hiddenDeal=holeCardsDealing(v);
    const visibleCards=!hiddenDeal&&((p.id===v.you&&!concealed)||v.publicCards&&!p.folded);
    row.append(cards(hiddenDeal||p.id===v.you&&concealed&&!v.publicCards?p.cards.map(()=>null):p.cards,'mini-holes'+(visibleCards?' public-holes':''),`mp-hole-${i}-`));
    p.ranks?.forEach((rank,j)=>{if(rank)row.append(text('small',(v.boards.length>1?'ABC'[j]+' · ':'')+rank,'seat-rank'));});
    row.append(text('small',v.phase==='result'?(p.award?'Won '+p.award+' chips':''):p.lastAction||(p.paid?p.paid+' in':''),'seat-note'));if(p.online===false)row.append(text('small','Offline'));
    row.append(equityBars(v,p,i));table.append(row);
  });return table;
}
function resultDetails(v){
  const section=text('section','','hand-summary');
  const review=handReview(v.players,v.pots||[],v.boards);
  section.append(markup('div',reviewHeader(review)));
  for(const i of review.order){
    const p=v.players[i],show=p.resultHands&&!p.folded;
    const details=text(show?'details':'div','',show?'player-result':'review-closed');
    details.open=review.leader===i;
    const summary=show?text('summary'):details;
    const outcome=text('span',p.folded?'Folded':p.award?'Won '+chipCount(p.award):'No pot won','result-outcome');
    outcome.append(markup('span',reviewNet(p)));
    summary.append(text('strong',p.name),outcome);
    section.append(details);
    if(!show)continue;
    details.append(summary,cards(p.cards));
    p.resultHands.forEach((g,j)=>{
      const hand=text(v.boards.length>1?'details':'div','','hand-summary review-board-detail');
      hand.open=review.firstWin(i)===j;
      hand.append(text(v.boards.length>1?'summary':'h3',(v.boards.length>1?'Board '+'ABC'[j]+' · ':'')+g.category));
      if(g.description)hand.append(text('p',g.description));
      const best=markup('div',(g.cards||[]).map(c=>card(c.card,c.defining?'defining':'')).join(''),'best-cards');
      if(review.won(i,j))best.dataset.winningHand=v.code+'-'+v.hand+'-'+p.id+'-'+j;
      hand.append(best);details.append(hand);
    });
  }
  return section;
}
function entry(v){
  if(v.status==='closed'){
    entryCode='';
    history.replaceState(history.state,'','/online');
  }
  content.append(header(v),text('h2',v.status==='closed'?'Room closed':v.status==='left'?'You left the room':'Play online'));
  if(v.status==='closed')content.append(text('p','The room has ended. Its code no longer works. Create or join another room.','subtle'));
  else content.append(text('p','Same-Wi-Fi multiplayer · Invite friends on your network.','subtle'));
  if(v.status==='left'){content.append(text('p','An explicit Casual departure finishes after the current hand. A disconnected player keeps their place.'),button('Return to room',()=>{location.href='/online';},'primary'));return;}
  const form=text('div','','entry-form'),nameLabel=text('label','Your name'),name=document.createElement('input');name.id='online-name';name.maxLength=20;name.autocomplete='nickname';name.value=entryName;name.oninput=()=>entryName=name.value;nameLabel.htmlFor=name.id;
  const codeLabel=text('label','Room code'),code=document.createElement('input');code.id='online-code';code.autocomplete='off';code.maxLength=8;codeLabel.htmlFor=code.id;code.value=entryCode;code.oninput=()=>entryCode=code.value;
  const joining=!!code.value;const create=button('Create room',()=>send({type:'create',name:name.value}),joining?'':'primary'),join=button('Join room',()=>send({type:'join',name:name.value,code:code.value.trim().toUpperCase()}),joining?'primary':'');
  form.append(nameLabel,name);if(joining)form.append(codeLabel,code,join,create);else form.append(create,codeLabel,code,join);
  form.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();(code.value?join:create).click();}};content.append(form);

}
function lobbyView(v){
  content.append(header(v),text('h2','Gather your friends'),text('p','Invite your friends, then ready up.','subtle'));
  const invite=text('div','','room-invite'),feedback=text('p','','subtle');feedback.setAttribute('role','status');invite.append(text('strong','Room '+v.code),copyInvitation(v,feedback));if(v.host===v.you)invite.append(requestButton(v));content.append(invite,feedback,text('p',v.players.filter(p=>p.ready&&p.online!==false).length+' of '+v.players.length+' ready','readiness-count'));
  if(rulesChanged)content.append(text('p','Rules changed—please ready up again.','rules-notice'));
  for(const p of v.players){const row=text('div','','lobby-player'),label=text('div');label.append(text('strong',p.name+(p.id===v.you?' (you)':'')),text('small',(p.id===v.host?'Host · ':'')+(p.online===false?'Offline':p.ready?'Ready':'Not ready')));row.append(label);if(v.host===v.you&&p.id!==v.you)row.append(button('Remove',()=>ask('Remove player?',p.name+' will leave this lobby. They can request to join again.','Remove player','danger',()=>send({type:'remove',guest:p.id}))));content.append(row);}
  const me=v.players.find(p=>p.id===v.you),actions=text('div','','lobby-actions');if(me)actions.append(button(me.ready?'Not ready':'Ready',()=>send({type:'ready',ready:!me.ready}),me.ready?'':'primary'));else content.append(text('p','You are the dealer-only host. Other players’ cards stay private.'));
  if(v.config){const summary=text('section','','rules-summary');summary.append(text('h3','Game rules'),text('p',`${v.config.format==='tournament'?'Tournament · '+v.config.levelMinutes+' min levels':'Casual · Fixed 1/2 blinds'} · ${v.config.startingStack} starting chips · ${v.config.clockSeconds}s called clock`));
    if(v.host===v.you){summary.append(button(rulesOpen?'Close rules':'Edit rules',()=>{rulesOpen=!rulesOpen;render(v);}));if(rulesOpen){const rules=markup('div',gameRulesHTML(v.config,'online-rules',true));summary.append(rules);content.append(summary);wireGameRules('online-rules',v.config,config=>send({type:'configure',config}),true);summary.append(button(v.dealerOnly?'Join as a player':'Host as dealer only',()=>send({type:'host-role',dealerOnly:!v.dealerOnly})));}else content.append(summary);}else content.append(summary);}
  if(v.host===v.you){const ready=v.players.length>=2&&v.players.every(p=>p.ready&&p.online!==false);
    const start=button('Start game',()=>send({type:'start'}),ready?'primary':'');start.disabled=!ready;actions.append(start);}
  const waiting=v.players.filter(p=>!p.ready||p.online===false).map(p=>p.name+(p.online===false?' (offline)':''));
  content.append(actions,text('p',v.players.length===1?'One more player needed to start.':!v.players.length?'Two players needed to start.':waiting.length?'Waiting for '+waiting.join(', '):'Everyone is ready. The host can start.','subtle'));
  if(v.saveError&&v.host===v.you)content.append(button('Retry saving',()=>send({type:'retry-save'}),'primary'));

}
function render(v){
  if(v.serverTime!==undefined)serverOffset=v.serverTime-Date.now();
  clearTimeout(holeRevealTimer);if(v.stage!=='dealing'&&holeCardsDealing(v))holeRevealTimer=setTimeout(()=>render({...lastView,serverTime:undefined}),Math.max(1,v.eventAt+Math.min(v.cardDelay*.7,600)-serverNow()+1));
  const resultOpen=[...content.querySelectorAll('details')].map(d=>d.open);
  const previous=lastView,scroll=document.getElementById('game-scroll')?.scrollTop||0,turnScroll=document.getElementById('online-turn')?.scrollTop||0;
  const currentFocus=document.activeElement?.id,guidanceOpen=document.getElementById('online-guidance')?.open;
  if(dialogCommand&&(dialogCommand.room!==v.code||dialogCommand.revision!==v.revision||dialogCommand.phase!==v.phase||dialogCommand.host!==v.host||dialogCommand.status!==v.status)){confirmation.close();dialogCommand=null;}
  if(v.code!==previous?.code||v.hand!==previous?.hand){if(v.status==='game'&&!catchingUp&&pageActive&&!document.hidden&&!settings.open&&!requests.open)concealed=false;collapsedBoards.reset();raiseAmount=null;clearEffects();winner.close();}
  if(['paused','save-error'].includes(v.phase)&&v.phase!==previous?.phase){concealed=true;clearEffects();}
  if(settings.open&&(v.code!==previous?.code||v.status!==previous?.status))closeDialog(settings,false);
  if(v.status==='lobby'&&v.code!==previous?.code){rulesOpen=false;rulesChanged=false;}
  else if(v.status==='lobby'&&previous?.status==='lobby'&&(JSON.stringify(v.config)!==JSON.stringify(previous.config)||v.dealerOnly!==previous.dealerOnly||v.guidance!==previous.guidance))rulesChanged=true;
  if(v.status!=='lobby'||v.players?.every(p=>p.ready&&p.online!==false))rulesChanged=false;
  lastView=v;updateEquity(v);clearInterval(clock);content.replaceChildren();app.className='pocket-app online-app';
  if(v.status==='elsewhere'){content.append(header(v),text('h2','Already playing elsewhere'),text('p','This browser has a seat in another tab.'),button('Use this tab',()=>send({type:'takeover'}),'primary'));return;}
  if(['home','closed','left'].includes(v.status)){closeRequests(false);timingFeedback(v);entry(v);return;}
  if(returnOffer&&['lobby','game'].includes(v.status)){content.append(header(v),text('h2','Your room is waiting'),text('p','Room '+v.code),button('Return to room',()=>{returnOffer=false;render(v);},'primary'));return;}
  if(v.status==='pending'){content.append(header(v),text('h2','Waiting for approval'),text('p','The host will let you into room '+v.code+'.','subtle'));return;}
  if(v.status==='lobby'){lobbyView(v);renderRequests(v);catchingUp=false;return;}
  const turn=v.hand+':'+v.actor+':'+v.phase;
  if(turn!==turnKey){viewingTable=false;raiseAmount=null;turnKey=turn;}
  const focused=v.phase==='turn'&&v.actor===v.you&&!viewingTable,voting=v.phase==='vote'&&v.players.some(p=>p.id===v.you&&!p.folded)&&!viewingTable;
  app.className='pocket-app online-app game-screen'+(v.phase!=='result'?' game-active':'')+(focused||voting?' turn-focused private-turn':'')+(v.phase==='dealing'?' game-dealing':'');
  const gameScroll=text('div','','game-scroll');gameScroll.id='game-scroll';gameScroll.append(header(v),boardView(v));content.append(gameScroll);
  if(focused||voting){const own=ownView(v,focused,voting);own.id='online-turn';content.append(own);own.scrollTop=turnScroll;}
  else{
    if(v.phase!=='result')gameScroll.append(progression(v));
    const returnButton=()=>button('Return to your turn',()=>{viewingTable=false;render(v);},'primary');
    const topReturn=v.phase==='turn'&&v.actor===v.you?returnButton():null;
    if(topReturn)gameScroll.append(topReturn);
    gameScroll.append(tableView(v));
    if(v.phase==='result')gameScroll.append(progression(v),resultDetails(v));else if(v.phase!=='dealing'&&v.players.find(p=>p.id===v.you)?.cards.length)gameScroll.append(ownView(v,false,false));
    if(v.publicCards){const progress=text('p',equityProgress,'equity-status');progress.id='online-equity-status';gameScroll.append(progress,text('p','Hand equity uses public cards only; it does not predict side-pot payouts. ≈ means estimated.','subtle'));if(equityKey){const actions=text('div','','equity-controls');actions.append(button('Cancel equity',()=>{equityGeneration++;equityWorkers.forEach(w=>w.terminate());equityResults=[];equityProgress='Cancelled';paintEquity(v);}),button('Calculate again',()=>{equityKey='';updateEquity(v);paintEquity(v);}));gameScroll.append(actions);}}
    const urgent=text('div');urgent.id='online-urgent';gameScroll.append(urgent);
    if(topReturn&&v.players.filter(p=>!p.vacant).length>4){
      const shortcut=returnButton();shortcut.hidden=true;gameScroll.append(shortcut);
      const board=gameScroll.querySelector('.mp-board');
      gameScroll.onscroll=()=>{shortcut.hidden=topReturn.getBoundingClientRect().bottom>board.getBoundingClientRect().bottom;};
    }
    gameScroll.append(roomAdministration(v));
    if(v.history?.length){const history=text('section','','online-history');history.append(text('h2','Betting history'));let group='';for(const entry of v.history){const next=entry.stage;if(next!==group){history.append(text('h3',next));group=next;}history.append(text('p',v.players[entry.player].name+' · '+entry.text));}gameScroll.append(history);if(v.phase==="result")wireHistoryJump(gameScroll,history);}
  }
  if(previous?.hand===v.hand&&previous?.phase===v.phase&&v.phase==='result')content.querySelectorAll('details').forEach((d,i)=>{if(resultOpen[i]!==undefined)d.open=resultOpen[i];});
  gameScroll.scrollTop=scroll;gameScroll.onscroll?.();
  const details=document.getElementById('online-guidance');if(details&&guidanceOpen!==undefined)details.open=guidanceOpen;
  if(currentFocus)document.getElementById(currentFocus)?.focus({preventScroll:true});
  if(settings.open)settingsFields();
  const next=document.getElementById('online-winner-action');
  if(next&&v.phase==='result'){
    const active=next.contains(document.activeElement);
    next.replaceChildren();
    if(v.you===v.host)next.append(resultAction(v));
    if(active)next.firstElementChild?.focus({preventScroll:true});
  }
  renderRequests(v);timingFeedback(v);applyMotion(previous,v);
}
function applyMotion(previous,v){
  if(typeof FX==='undefined')return;
  const live=!catchingUp&&pageActive&&!document.hidden;
  const fresh=live&&previous?.code===v.code&&previous?.hand===v.hand&&v.revision===previous.revision+1;
  catchingUp=false;
  if(v.phase!=='dealing'){unlockDeal?.();unlockDeal=null;}
  else if(pageActive&&!document.hidden&&socket.connected){
    if(previous?.phase!=='dealing'){document.getElementById('game-scroll').scrollTop=0;clearEffects();}
    if(!unlockDeal)unlockDeal=FX.lockDealing();
  }
  if(live&&['game','lobby'].includes(previous?.status)&&v.phase==='ready-to-deal'&&v.hand!==previous.hand){FX.shuffle();return;}
  if(!fresh)return;
  flight?.cancel();flight=null;
  if(previous.phase==='dealing'&&v.event&&Date.now()-v.eventAt<Math.max(1500,v.cardDelay*2)&&!Preferences.reduced()){
    const e=v.event,target=document.getElementById(e.kind==='hole'?`mp-hole-${e.player}-${e.index}`:e.kind==='burn'?'mp-burn':`mp-board-${e.board}-${e.index}`),source=document.getElementById('mp-deck');
    if(target&&source){
      const from=source.getBoundingClientRect(),to=target.getBoundingClientRect(),ghost=markup('span',e.kind==='board'&&e.card?card(e.card):'<span class="card card-back"></span>','ghost mp-flight');ghost.setAttribute('aria-hidden','true');Object.assign(ghost.style,{left:from.left+'px',top:from.top+'px'});document.body.append(ghost);
      const animation=ghost.animate([{transform:'translate(0,0) rotate(-12deg)'},{transform:`translate(${to.left-from.left}px,${to.top-from.top}px) rotate(0deg)`}],{duration:Math.min(v.cardDelay*.7,600),easing:FX.dealEase});flight=animation;animation.finished.catch(()=>{}).finally(()=>ghost.remove());
    }
  }
  const seats=view=>({seats:view.players.map(p=>({publicCards:view.publicCards&&!p.folded,folded:p.folded}))});
  const reveal=FX.reveal(seats(previous),seats(v));
  if(v.phase==='result'&&previous.phase!=='result'){
    closeRequests(false);closeDialog(settings,false);confirmation.close();
    const emblem=text('div','','winner-emblem');
    emblem.innerHTML=suitMark('s');
    const summary=winnerSummary({
      winners:v.players.flatMap((p,i)=>p.award>0?[i]:[]),awards:v.players.map(p=>p.award),contributions:v.players.map(p=>p.contribution),stacks:v.players.map(p=>p.chips),
      boards:v.boards.map((_,j)=>(v.pots||[]).flatMap(p=>p.shares[j]?.amount?p.shares[j].winners:[])),
      nameAt:i=>v.players[i].name,handAt:(i,j)=>v.players[i].resultHands?.[j],showdown:v.publicCards,gameOver:v.gameOver
    });
    const body=markup('div',summary.html);body.id='winner-summary';
    winner.className='winner-dialog'+(v.gameOver?' game-winner':'');
    winner.replaceChildren(emblem,text('h2',summary.title),body);
    const next=text('div');next.id='online-winner-action';
    if(v.host===v.you)next.append(resultAction(v));
    winner.append(next);
    winner.append(button('Review hand',()=>winner.close()));
    FX.winner(winner,{pots:v.pots||[],revealDelay:reveal,showdown:v.publicCards});
    if(!Preferences.reduced()){const confetti=markup('div',Array.from({length:v.gameOver?48:20},(_,i)=>`<i style="--x:${i*37%100}%;--drift:${(i%7-3)*30}px;--delay:${i%8*.06}s;--spin:${180+i*29}deg;--color:${['var(--gold)','var(--raise-fill)','var(--fold-fill)','var(--call-fill)'][i%4]}"></i>`).join(''),'hand-confetti');document.body.append(confetti);setTimeout(()=>confetti.remove(),3200);}
  }
}
history.pushState({onlineGuard:true},'',location.href);
requests.oncancel=event=>{event.preventDefault();closeRequests();};
settings.oncancel=()=>{document.documentElement.classList.remove('settings-open');document.getElementById('online-settings')?.focus();};
confirmation.oncancel=()=>{dialogCommand=null;};
addEventListener('popstate',()=>{
  if(confirmation.open){confirmation.close();dialogCommand=null;}
  else if(winner.open)winner.close();
  else if(requests.open)closeRequests();
  else if(settings.open)closeDialog(settings);
  else if(viewingTable){viewingTable=false;concealed=true;render(lastView);}
  else if(['game','lobby'].includes(lastView?.status))confirmLeave();
  else{location.href='/';return;}
  history.pushState({onlineGuard:true},'',location.href);
});
socket.on('welcome',message=>{
  catchingUp=true;returnOffer=['game','lobby'].includes(message.view.status);if(message.view.status==='game')concealed=true;
  socket.auth={token:message.token};try{localStorage.setItem(key,message.token);}catch{error.textContent='Identity could not be saved. Reloading may lose this seat.';}render(message.view);
});
socket.on('view',v=>{if(!socket.connected)return;render(v);});
socket.on('connect',()=>{leaving=false;catchingUp=true;status.textContent='Connected · Same Wi-Fi';});
socket.on('disconnect',reason=>{closeRequests(false);clearEffects();concealed=true;catchingUp=true;closeDialog(settings,false);confirmation.close();winner.close();if(lastView&&!leaving)render(lastView);status.textContent=leaving?'You left the room.':reason==='io server disconnect'?'Control moved to another tab. Reload to request it back.':'Disconnected — reconnecting…';for(const b of content.querySelectorAll('button'))b.disabled=true;});
socket.on('connect_error',()=>{status.textContent='Cannot reach the laptop. Check its server and Wi-Fi.';});
socket.on('server-error',message=>{error.textContent=message;});
function conceal(){closeRequests(false);pageActive=false;concealed=true;viewingTable=false;catchingUp=true;clearEffects();closeDialog(settings,false);confirmation.close();winner.close();if(lastView)render(lastView);clearEffects();}
addEventListener('blur',conceal);
addEventListener('focus',()=>{pageActive=true;catchingUp=true;});
document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal();else{pageActive=true;catchingUp=true;}});
document.documentElement.dataset.reducedMotion=String(Preferences.reduced());
socket.connect();
