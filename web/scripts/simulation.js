const $=id=>document.getElementById(id);
const completeDeck=prefix=>[...prefix.split(' '),...Poker.fullDeck().filter(c=>!prefix.split(' ').includes(c))];
const examples={
 normal:{players:4,deck:completeDeck('Kc 4d 8h As Kh 4c 9h Qs 2c Js Ts 2d 3c Ks 3d 5h')},
 twice:{players:2,deck:completeDeck('Ks As Kh Ah 2c Ad Kd 7c 3c 2d 3d 4h 5c Kc 5d 6h')},
 tie:{players:2,deck:completeDeck('2c Ac 3c Ah 4c Ts Js Qs 4d Ks 4h As')}
};
const names=Array.from({length:10},(_,i)=>'Player '+(i+1));
const name=i=>names[i]||('Player '+(i+1));

let state=Poker.create(Number($('player-count').value),shuffled(),true),playing=false,busy=false,guideBusy=false,playbackId=0;
let notice='All hands will be face up.';
let guideKey='normal',guideStep=0,simPending=null,simPendingCancel=null,simPaused=false,simCelebrated=false,simPrepared=false;
$('reduce').value=Preferences.get().motion;
$('speed').value=String(Preferences.get().speed);
const speed=()=>Preferences.get().speed;
const waiting=()=>state.betting?.actor!==null&&state.betting?.actor!==undefined;
const activeResult=board=>{
  if(![3,4,5].includes(board.length))return null;
  const r=Poker.results(state.hands,board);
  if(state.betting){const eligible=r.hands.flatMap((h,i)=>state.betting.folded[i]?[]:[i]);const max=Math.max(...eligible.map(i=>r.hands[i].score));r.winners=eligible.filter(i=>r.hands[i].score===max);}
  return r;
};
const simEquity={key:'',status:'incomplete',results:[],error:''};
let simWorker=null,simJob=0;
function simulationVisible(){return {hands:state.hands,boards:state.boards,folded:state.betting?.folded||state.hands.map(()=>false),burns:state.burns.map(b=>b.card)};}
function stopSimulationEquity(status){
  simJob++;simWorker?.terminate();simWorker=null;
  if(status||simEquity.status==='running'){simEquity.status=status||'cancelled';simEquity.results=[];}
}
function syncSimulationEquity(){
  if($('simulation').hidden)return;
  if(state.hands.some(h=>h.length!==2)||state.queue.length||busy){renderSimulationEquity();return;}
  const key=JSON.stringify(simulationVisible());
  if(key!==simEquity.key){simEquity.key=key;startSimulationEquity();}else renderSimulationEquity();
}
function startSimulationEquity(){
  stopSimulationEquity('running');simEquity.error='';
  const id=simJob,visible=simulationVisible();
  if(visible.folded.filter(f=>!f).length===1){simEquity.results=[...Equity.simulation(visible)];simEquity.status='complete';renderSimulationEquity();return;}
  renderSimulationEquity();
  try{
    simWorker=new Worker("/scripts/equity-worker.js");
    simWorker.onmessage=({data})=>{
      if(id!==simJob||data.id!==id||$('simulation').hidden||simEquity.status!=='running')return;
      if(data.error){fail(data.error);return;}
      simEquity.results[data.result.board]=data.result;
      if(simEquity.results.filter(r=>r?.done).length===visible.boards.length){simEquity.status='complete';simWorker.terminate();simWorker=null;}
      renderSimulationEquity();
    };
    simWorker.onerror=()=>fail('Hand equity could not finish. Try calculating again.');
    simWorker.postMessage({id,visible});
  }catch(e){fail('Hand equity is unavailable: '+e.message);}
  function fail(message){if(id!==simJob)return;stopSimulationEquity('error');simEquity.error=message;renderSimulationEquity();}
}
function simulationPercent(i,details=false){
  if(state.betting?.folded[i])return 'Folded';
  return state.boards.map((_,j)=>{
    const r=simEquity.results[j],p=r?.players?.[r.seats.indexOf(i)],estimated=r&&!r.exact;
    return EquityBars.html(p?.equity,estimated,state.twice?('ABC'[j]):'')+(details&&p?`<span class="equity-details">Win ${EquityBars.percent(p.win,estimated)} · Tie ${EquityBars.percent(p.tie,estimated)}</span>`:'');
  }).join('');
}
function wonByFold(){
  return state.betting?.settled&&state.betting.folded.filter(f=>!f).length===1;
}
function renderSimulationEquity(){
  const status=$('sim-equity-status');
  const text=simEquity.status==='incomplete'?'Hand equity appears after the hole cards are dealt.':simEquity.status==='dealing'?'Hand equity waits for the completed street.':simEquity.status==='cancelled'?'Calculation cancelled.':simEquity.status==='error'?simEquity.error:simEquity.results.map((r,j)=>r?`Board ${'ABC'[j]} · ${r.exact?(r.done?'Exact':'Enumerating'):'Estimated'} · ${r.done?'':r.completed.toLocaleString()+' / '}${r.total.toLocaleString()} ${r.total===1?'board':'boards'}`:'').join(' · ')||'Calculating hand equity…';
  const action=simEquity.status==='running'?'cancel':['cancelled','error'].includes(simEquity.status)?'retry':'';
  if(wonByFold()){
    status.innerHTML='<p>Everyone else folded. No showdown.</p>';
    status.dataset.action='fold';
  }else if(status.dataset.action===action&&$('sim-equity-progress'))$('sim-equity-progress').textContent=text;
  else {const aboutOpen=$('sim-equity-about')?.open;status.dataset.action=action;status.innerHTML=`<p id="sim-equity-progress">${safe(text)}</p>${action?`<button id="sim-equity-${action}">${action==='cancel'?'Cancel calculation':'Calculate again'}</button>`:''}<details id="sim-equity-about"${aboutOpen?' open':''}><summary>About hand equity</summary><p>Hand equity compares all non-folded hands in one equal pot, not actual chip payouts or side pots. Estimates may vary.</p></details>`;}
  state.hands.forEach((_,i)=>{if($('sim-equity-seat-'+i))EquityBars.update($('sim-equity-seat-'+i),simulationPercent(i));if($('sim-equity-detail-'+i))EquityBars.update($('sim-equity-detail-'+i),simulationPercent(i,true));});
  if(action==='cancel')$('sim-equity-cancel').onclick=()=>{stopSimulationEquity();renderSimulationEquity();};
  if(action==='retry')$('sim-equity-retry').onclick=startSimulationEquity;
}
function destination(e) {
  return e.kind==='hole'?name(e.player):e.kind==='burn'?`burn before ${e.stage} · Board ${'ABC'[e.board]}`:`${e.stage} · Board ${'ABC'[e.board]}`;
}
function replaceSimulation(action){
  if(state.stage==='complete'||(!state.cursor&&!(state.betting?.history.length>2)))return action();
  playing=false;playbackId++;
  return new Promise(resolve=>simConfirm(async()=>{await action();resolve(true);},'Replace this unfinished practice deal? Its cards and bets will be reset.',()=>resolve(false),'Replace deal'));
}
const simBoards=boardDisclosure();
function renderBoards(index=state.log.at(-1)?.board??0,opening=false){
  simBoards.follow(state.boards,index,opening);
  const pots=state.betting&&state.boards.some(b=>b.length===5)&&!waiting()?Poker.potResults(state):null;
  $('boards').innerHTML=state.boards.map((b,j)=>{
    let summary='';
    if(state.boards.length>1&&b.length===5){
      summary=boardSummary(pots?pots.map(p=>p.shares[j]):[activeResult(b)],name);
    }
    return boardLine('sim',j,b,state.shared,simBoards.has(j),summary,simBoardVerdict(j,pots),state.boards.length===1);
  }).join('');
  wireBoardLines($('boards'),'sim',simBoards);
}
function simBoardVerdict(j,pots){
  if(state.boards[j].length!==5||waiting())return '';
  if(pots)return '<div class="board-verdict" role="status">'+pots.map((p,k)=>{const share=p.shares[j];return share?`<div class="board-payout"><div>${pots.length>1?`<span class="payout-label">${k?'Side pot '+k:'Main pot'}</span>`:''}<strong>${share.winners.map(i=>safe(name(i))).join(' &amp; ')}</strong> ${share.winners.length>1?'tie':'wins'}</div><span class="payout-amount">${share.amount} chips</span></div>`:'';}).join('')+(state.stage!=='complete'?'<small>Paid after all boards finish.</small>':'')+'</div>';
  const r=activeResult(state.boards[j]);return '<div class="board-verdict" role="status">'+r.winners.map(i=>safe(name(i))).join(' &amp; ')+(r.winners.length>1?' tie':' wins')+'</div>';
}
function simulationOutcome(i){
  if(state.stage!=='complete')return null;
  if(state.betting)return {won:state.betting.awards[i]>0,label:state.betting.awards[i]?'Won '+state.betting.awards[i]+' chips':'No pot won'};
  const wins=state.boards.flatMap((board,j)=>{const r=activeResult(board);return r.winners.includes(i)?[state.twice?(r.winners.length>1?'Tied ':'Won ')+('ABC'[j]):r.winners.length>1?'Tied winner':'Winner']:[];});
  return {won:wins.length>0,label:wins.join(' · ')||'No win'};
}
function winningCards(hole,board,key,deciding=''){
 const guide=Poker.guide(hole,board);
 return `<div data-winning-hand="${key}"><small class="winning-caption">Winning five</small><div class="guide-cards">${guide.cards.map(c=>`<div class="guide-card">${card(c.card,deciding.includes(c.card[0])?'small-card deciding':c.defining?'small-card defining':'small-card')}<small>${safe(c.role)}</small></div>`).join('')}</div></div>`;
}
function winsBoard(s,i,j){return s.stage==='complete'&&!s.betting?.folded[i]&&(s.betting?Poker.potResults(s)?.some(p=>p.shares[j]?.winners.includes(i)):activeResult(s.boards[j])?.winners.includes(i));}
function resultsHTML(){
  const b=state.betting;
  const players=state.hands.map((h,i)=>({name:name(i),award:b?.awards[i],contribution:b?.total[i],returned:b?.returned[i],folded:b?.folded[i],
    rankings:b?.settled?state.boards.map(board=>activeResult(board)?.hands[i]):null}));
  const review=b?.settled?handReview(players,b.pots,state.boards):null;
  const order=review?.order??players.map((_,i)=>i);
  return (review?reviewHeader(review):'')+order.map(i=>{
    const h=state.hands[i];
    const outcome=simulationOutcome(i);
    const preview=h.length===2?`<span class="sim-pair">${h.map(c=>card(c)).join('')}</span>`:'';
    return `<details class="player-result"${review?.leader===i?' open':''}><summary><strong>${safe(name(i))}</strong>${preview}${outcome?`<span aria-label="${state.betting?.folded[i]?'Folded, '+outcome.label:outcome.label}" class="result-outcome ${outcome.won?'outcome-winner':''}">${state.betting?.folded[i]?'Folded':outcome.label}${review?reviewNet(players[i]):''}</span>`:state.betting?.folded[i]?'Folded':''}</summary><div class="sim-player-overview"><div class="hole-cards">${[0,1].map(j=>card(h[j])).join('')}</div><div id="sim-equity-detail-${i}" class="sim-equity-detail"></div></div>${state.boards.map((board,j)=>{const r=activeResult(board);
      if(!r)return j===0&&!wonByFold()?'<p class="minor">Best five cards appear on the flop.</p>':'';
      const body=!wonByFold()&&winsBoard(state,i,j)?winningCards(h,board,`sim-${i}-${j}`):'<small>Best five cards</small><div class="best-cards">'+r.hands[i].cards.map(c=>card(c,'small-card')).join('')+'</div>';
      return reviewBoard((state.twice?'Board '+'ABC'[j]+' · ':'')+r.hands[i].category,body,state.stage==='complete'&&state.boards.length>1,review?.firstWin(i)===j);
    }).join('')}</details>`;
  }).join('');
}
function celebrateSimulation(){
  if(state.stage!=='complete'||simCelebrated||$('simulation').hidden)return;
  simCelebrated=true;
  const winners=state.betting?state.betting.awards.flatMap((v,i)=>v?[i]:[]):[...new Set(state.boards.flatMap(b=>activeResult(b).winners))];
  const showdown=!state.betting||state.betting.folded.filter(f=>!f).length>1;
  const summary=winnerSummary({
    winners,awards:state.betting?.awards,contributions:state.betting?.total,stacks:state.betting?.stacks,nameAt:name,showdown,
    boards:state.boards.map((board,j)=>state.betting?state.betting.pots.flatMap(p=>p.shares[j]?.amount?p.shares[j].winners:[]):activeResult(board).winners),
    handAt:(i,j)=>Poker.rank([...state.hands[i],...state.boards[j]])
  });
  $('sim-winner-title').textContent=summary.title;
  $('sim-winner-summary').innerHTML=summary.html;
  $('sim-winner-summary').scrollTop=0;
  FX.winner($('sim-winner'),{mode:'sim',pots:state.betting?.pots||[],showdown});
  if(!Preferences.reduced())$('sim-celebration').innerHTML=`<div class="hand-confetti" aria-hidden="true">${Array.from({length:36},(_,i)=>`<i style="--x:${i*37%100}%;--drift:${(i%7-3)*30}px;--delay:${i%8*.06}s;--spin:${180+i*29}deg;--color:${['var(--gold)','var(--raise-fill)','var(--fold-fill)','var(--call-fill)'][i%4]}"></i>`).join('')}</div>`;
}
$('sim-winner-close').onclick=()=>{$('sim-winner').close();$('sim-celebration').innerHTML='';$('sim-repeat').focus({preventScroll:true});$('sim-table-start').scrollIntoView({block:'start'});};

function render() {
  document.querySelectorAll('[data-name]').forEach(input=>{input.parentElement.hidden=Number(input.dataset.name)>=state.players;});
  $('sim-again').hidden=state.stage!=='complete';
  $('sim-mode-hint').textContent=state.betting?'20 chips per player · 1/2 blinds':'Compare hands without betting.';
  $('deal-only').checked=!state.betting;
  $('players').dataset.count=String(state.players);
  $('simulation').dataset.reduced=String(Preferences.reduced());$('sim-winner').style.animation=Preferences.reduced()?'none':'';
  const status=$('notice');
  if(typeof notice==='string')status.textContent=notice;
  else{
    // Keep names and destinations as text. Only the known card supplies markup.
    status.textContent=' → '+destination(notice.event)+'.'+notice.detail;
    status.insertAdjacentHTML('afterbegin',`Card ${notice.event.position}: ${inlineCard(notice.event.card)}`);
  }
  $('sim-pot').textContent=state.betting?potLabel(state.betting.pot,state.betting.settled?state.betting.awards:null):'Deal only';
  $('stage').innerHTML=communityMeta(state.boards,state.shared,state.stage,null,!!state.betting,'1/2',state.log.at(-1)?.board??0);
  renderBoards();
  const allResults=state.boards.map(activeResult);
  $('players').innerHTML=`<div class="mp-center"><div id="deck-source" class="deck-stack card-back" aria-label="Deck"></div><span id="burn-target" class="burn-slot">${state.burns.length}</span><p><strong id="remaining">${52-state.cursor}</strong> in deck</p></div>`+state.hands.map((h,i)=>{
    const outcome=simulationOutcome(i),winner=outcome?.won;
    const action=state.betting?.actions[i],color=action?.kind==='all'?'gold':action?.kind==='fold'?'red':action?.kind==='raise'?'blue':action?.kind==='call'&&state.betting.paid[i]===state.betting.currentBet?'green':'neutral';
    const labels=allResults.map((r,b)=>r?`${state.twice?('ABC'[b]+': '):''}${r.hands[i].category}`:'').filter(Boolean);
    return `<div class="seat mp-seat action-${color} ${winner?'seat-winner':outcome?'seat-loser':''} ${state.betting?.actor===i?'acting':''} ${state.betting?.folded[i]?'folded':''}" style="${seatStyle(i,state.players)}">${state.betting?.folded[i]?`<div class="fold-marker">${seatName(name(i),i)}<span>${state.betting.stacks[i]} chips</span><span>Folded</span></div>`:''}${actingSeatOutline()}<span class="seat-turn">${state.betting?.actor===i&&!outcome?'Acting':''}</span><div class="seat-name">${seatName(name(i),i)}${i===0?'<span class="dealer" title="Dealer button">D</span>':''}</div><div class="seat-position">${Poker.positions(state.players)[i]}</div><div class="hole-cards">${[0,1].map(j=>card(h[j],'',`hole-${i}-${j}`)).join('')}</div><div class="seat-stack">${state.betting?state.betting.stacks[i]+' chips'+(action?'<span class="seat-action">'+safe(action.text)+'</span>':state.betting.paid[i]?' · '+state.betting.paid[i]+' in':''):''}</div><div class="seat-cat">${labels.join('<br>')}</div><div id="sim-equity-seat-${i}" class="sim-equity-seat"></div></div>`;
  }).join('');
  $('table-foot').textContent=state.twice?(state.shared?'Dotted cards are shared, not drawn twice. ':'')+'Finish boards in order: '+state.boards.map((_,i)=>'ABC'[i]).join(', ')+'.':'Two clockwise passes • burn before every new street';
  const settled=String(!!state.betting?.settled);
  const expanded=$('results').dataset.settled===settled?[...$('results').querySelectorAll('details')].map(el=>el.open):[];
  $('results').dataset.settled=settled;
  $('results').innerHTML=resultsHTML();
  $('results').querySelectorAll('details').forEach((el,i)=>{if(i<expanded.length)el.open=expanded[i];});
  $('stats').innerHTML=`<span><strong>${state.cursor}</strong> consumed</span><span><strong>${52-state.cursor}</strong> left</span><span><strong>${state.players}</strong> players</span>`;
  $('deck-grid').innerHTML=state.deck.map((c,i)=>`<div class="deck-item ${i<state.cursor?'used':i===state.cursor?'next':''}" title="${i+1}. ${cardName(c)}${i<state.cursor?' → '+safe(destination(state.log[i])):''}"><div>${i+1}${i===state.cursor?' ↓':''}</div>${card(c)}</div>`).join('');
  $('burn-list').innerHTML=state.burns.length?state.burns.map(b=>`<div class="result-row">${card(b.card,'small-card')}<span class="minor">Before ${b.stage} · Board ${'ABC'[b.board]}</span></div>`).join(''):'<p class="minor">No cards burned yet.</p>';
  $('log').innerHTML=state.log.map(e=>`<li><strong>${inlineCard(e.card)}</strong> → ${safe(destination(e))}</li>`).join('');
  renderBetting();controls();renderGuide();syncSimulationEquity();celebrateSimulation();
  $('remaining').textContent=52-state.cursor;
  $('sim-history').hidden=!state.betting;
  wireHistoryJump($('results'),$('sim-history'));
  $('sim-history').innerHTML='<h2>Betting history</h2>'+Match.historyRounds(state).map(round=>`<section class="history-round"><h3>${safe(round.label)}</h3>${round.actions.length?'<ol>'+round.actions.map(e=>`<li>${safe(name(e.player))}: ${safe(e.text)}</li>`).join('')+'</ol>':'<p>No betting</p>'}</section>`).join('');
}
function guiding(){return guideStep>0&&guideStep<guides[guideKey].steps.length;}
function controls() {
  const guided=guiding();
  $('guide-controls').hidden=!guided;
  $('guide-exit').disabled=guideBusy||busy;
  if(guided)$('guide-status').textContent='Step '+(guideStep+1)+' of '+guides[guideKey].steps.length;
  $('simulation').dataset.tableState=state.stage==='complete'?'result':busy||playing?'dealing':waiting()?'turn':'ready';
  $('sim-street-actions').hidden=waiting()||simPaused;
  $('simulation').dataset.paused=String(simPaused);
  $('notice').hidden=waiting()||simPaused;
  const board=state.boards[state.board],street=state.queue[0]?.stage||(board.length===0?'flop':board.length===3?'turn':'river');$('sim-deal').textContent=state.stage==='complete'?'Hand complete':state.stage==='dealing'?'Deal hole cards':(state.queue.length?'Finish ':'Deal ')+street+(state.twice?' · Board '+('ABC'[state.board]):'');
  if(guided)$('sim-deal').textContent=guides[guideKey].steps[guideStep][0];
  $('sim-deal').disabled=simPaused||busy||playing||guideBusy||waiting()||state.stage==='complete';
  $('next').disabled=guided||simPaused||busy||playing||guideBusy||waiting()||state.stage==='complete';
  for(const id of ['once','twice','thrice'])$(id).disabled=guided||simPaused||busy||playing||guideBusy||!Poker.canRunTwice(state);
  $('play').disabled=guided||simPaused||guideBusy||waiting()||state.stage==='complete'||(busy&&!playing);
  $('play').textContent=playing?'Pause':busy?'Finishing card…':'Play';
  $('shuffle').disabled=busy||guideBusy; $('replay').disabled=busy||guideBusy;
  $('betting-mode').disabled=busy||playing||guideBusy;
  $('deal-only').disabled=$('player-count').disabled=busy||playing||guideBusy;
  $('player-less').disabled=$('player-count').disabled||state.players<=2;
  $('player-more').disabled=$('player-count').disabled||state.players>=10;
  document.querySelectorAll('[data-guide]').forEach(b=>b.disabled=guided||simPaused||busy||playing||guideBusy);
}
function invalidateGuide(){guideStep=0;}
async function animateCard(event,nextState) {
  if(Preferences.reduced()) return;
  const origin=$('deck-source').getBoundingClientRect();
  const target=event.kind==='hole'?$('hole-'+event.player+'-'+(nextState.hands[event.player].length-1)):event.kind==='burn'?$('burn-target'):$('board-'+event.board+'-'+(nextState.boards[event.board].length-1));
  const dest=target.getBoundingClientRect();
  const temp=document.createElement('div');temp.innerHTML=event.kind==='burn'?'<span class="card card-back ghost"></span>':card(event.card,'ghost');
  const el=temp.firstElementChild;el.setAttribute('aria-hidden','true');document.body.append(el);
  Object.assign(el.style,{left:origin.left+'px',top:origin.top+'px',width:dest.width+'px',height:dest.height+'px'});
  const animation=el.animate([{transform:'translate(0,0) rotate(-10deg)',opacity:1},{transform:`translate(${dest.left-origin.left}px,${dest.top-origin.top}px) rotate(0deg)`,opacity:1}],{duration:850/speed(),easing:FX.dealEase,fill:'forwards'});
  try{await animation.finished;}catch(e){if(e.name!=='AbortError')throw e;}finally{el.remove();}
}
async function oneCard(wholeStreet=false) {
  if(simPaused||busy||waiting()||state.stage==='complete') return;
  busy=true;stopSimulationEquity('dealing');renderSimulationEquity();controls();
  const packet=wholeStreet&&FX.fullFlop(state);
  if(packet||!state.log.length||state.log.at(-1).end)$('sim-table-start').scrollIntoView({block:'start',behavior:'instant'});
  let next=Poker.next(state);
  if(packet)next=Poker.next(Poker.next(next));
  const event=next.log.at(-1),unlock=FX.lockDealing();
  const playback=playbackId;
  try {
    if(event.kind==='burn'||event.kind==='board'&&simBoards.has(event.board))renderBoards(event.board,true);
    if(packet)await FX.flop('sim',next.log.slice(-3));
    else{
      if(wholeStreet&&event.kind==='burn'&&event.stage==='flop')FX.stageFlop('sim',event.board);
      GameSound.deal(event,next.boards[event.board]?.length-1);
      await animateCard(event,next);
    }
    if(playback===playbackId&&!simPaused&&!$('simulation').hidden)
      GameSound.transition(state,next);
    state=next;
    notice={event,detail:''};
    if(event.end&&state.stage!=='complete') {
      playing=false;
      notice.detail+=waiting()?' Betting: '+name(state.betting.actor)+' to act.':' Stage complete.';
    }
    if(state.stage==='complete'){playing=false;notice.detail+=' Deal complete. See the winners for each board below.';}
  } finally {
    busy=false;render();unlock();
    // The action panel returns at street boundaries, resizing the scroll area.
    if(event.end && !$('simulation').hidden && !simPaused){
      $('sim-table-start').scrollIntoView({block:'start',behavior:'instant'});
      showActingSeat();
    }
  }
}
async function prepareSimulation(){
 if(!FX.enhanced||simPrepared)return true;
 simPrepared=true;busy=true;controls();const ok=await FX.shuffle();busy=false;
 if(!ok){GameSound.stop();simPaused=true;playing=false;playbackId++;notice='Preparation paused. The same deck is ready; resume when everyone is ready.';}
 render();return ok;
}
async function play(){
 if(!simPaused&&!busy&&!simPrepared&&state.cursor===0&&!await prepareSimulation())return;
  invalidateGuide();
  if(playing){GameSound.stop();playing=false;playbackId++;notice='Pausing after the moving card lands.';$('notice').textContent=notice;controls();return;}
  if(simPaused||busy)return;
  const id=++playbackId;playing=true;controls();
  const unlock=FX.lockDealing();try{while(playing&&id===playbackId&&!waiting()&&state.stage!=='complete') {await oneCard(true); if(playing&&id===playbackId&&!Preferences.reduced())await new Promise(r=>setTimeout(r,120/speed()));}
  }finally{unlock();controls();}
}
function reset(players,deck,message){
  GameSound.stop();
  invalidateGuide();simBoards.reset();
  FX.clear();FX.resetHighlights();simPrepared=false;stopSimulationEquity('incomplete');simEquity.key='';simCelebrated=false;$('sim-winner').close();$('sim-celebration').innerHTML='';playing=false;simPaused=false;playbackId++;state=Poker.create(players,deck,$('betting-mode').checked);$('player-count').value=String(players);
  notice=message;render();
}
async function shuffleNew(){
  if(FX.enhanced){if(busy||guideBusy)return;reset(Number($('player-count').value),shuffled(),'New deck prepared.');await prepareSimulation();return;}
  if(busy||guideBusy)return;
  playing=false;playbackId++;busy=true;invalidateGuide();controls();
  notice='Shuffling…';$('notice').textContent=notice;
  if(!Preferences.reduced()){
    const r=$('deck-source').getBoundingClientRect();
    await Promise.all([-1,1].map(async sign=>{
      const el=document.createElement('div');el.className='shuffle-ghost card-back';el.style.left=r.left+'px';el.style.top=r.top+'px';document.body.append(el);
      try{await el.animate([{transform:'translateX(0) rotate(0deg)'},{transform:`translateX(${sign*32}px) rotate(${sign*18}deg)`},{transform:'translateX(0) rotate(0deg)'}],{duration:700,iterations:2,easing:'ease-in-out'}).finished;}catch(e){if(e.name!=='AbortError')throw e;}finally{el.remove();}
    }));
  }
  busy=false;reset(Number($('player-count').value),shuffled(),'New shuffled deck. Its displayed order is the order we will deal.');
}
function selectRuns(count){state=Poker.runBoards(state,count);notice=count+' run'+(count===1?'':'s')+' selected. Keep the same hands and finish each board in order.';render();}
function twice(){selectRuns(2);}
async function stage(){if(simPaused||busy||waiting())return false;const id=playbackId,unlock=FX.lockDealing();try{do{await oneCard(true);}while(!simPaused&&id===playbackId&&!$('simulation').hidden&&!waiting()&&state.stage!=='complete'&&!state.log.at(-1).end);return !!state.log.at(-1)?.end;}finally{unlock();}}
async function firstFlopCard(){
  const id=playbackId;
  if(!state.burns.length)await oneCard();
  if(!simPaused&&id===playbackId&&!state.boards[0].length)await oneCard();
  return state.boards[0].length===1;
}
const guides={
 normal:{text:'Follow one fixed four-player deal. Watch the two passes, each burn, and Seat 1 making a royal flush at the turn.',steps:[['Load example',()=>load('normal')],['Deal hole cards',stage],['Burn + flop',stage],['Burn + turn',stage],['Burn + river',stage]]},
 twice:{text:'Both players flop three of a kind. Share that flop, finish A, then B. Seat 1 wins A; Seat 2 makes four kings and wins B.',steps:[['Load example',()=>load('twice')],['Deal hole cards',stage],['Burn + flop',stage],['Run it twice',twice],['Deal A turn',stage],['Deal A river',stage],['Deal B turn',stage],['Deal B river',stage]]},
 tie:{text:'The board becomes a royal flush. Both players use the board and tie, even though their hole cards differ.',steps:[['Load example',()=>load('tie')],['Deal hole cards',stage],['Burn + flop',stage],['Burn + turn',stage],['Burn + river: tie',stage]]},
 boundary:{text:'A partially dealt flop is not a decision point. Try starting two runs during it, then complete the flop and try again.',steps:[['Load example',()=>load('twice')],['Deal hole cards',stage],['Burn + first flop card',firstFlopCard],['Try two runs now',()=>{try{Poker.runTwice(state);}catch(e){notice='Correctly blocked: finish the flop before choosing two runs.';render();}}],['Finish the flop',stage],['Now run it twice',twice],['Deal A turn',stage],['Deal A river',stage],['Deal B turn',stage],['Deal B river',stage]]}
};
function load(key){return replaceSimulation(()=>{$('betting-mode').checked=false;const ex=examples[key];reset(ex.players,ex.deck,'Fixed walkthrough deck loaded. This order makes the example repeatable.');});}
function showActingSeat(){
  if(!waiting()||playing||busy||simPaused)return;
  const seat=$('players').querySelector('.mp-seat.acting');
  if(!seat)return;
  const scroll=$('sim-scroll'),box=seat.getBoundingClientRect();
  const top=$('sim-community').getBoundingClientRect().bottom+6;
  const bottom=scroll.getBoundingClientRect().bottom-6;
  // Keep the name and cards visible even if a very short viewport clips the stack.
  scroll.scrollTop+=Math.min(box.top-top,Math.max(0,box.bottom-bottom));
}

let wagerDraft=null;
function renderBetting() {
  const b=state.betting;
  const pause=simPaused?'<button id="sim-pause">Resume simulation</button>':'<button id="sim-pause" aria-label="Pause simulation" title="Pause simulation"><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><rect x="3" y="2" width="4" height="14" rx="1"/><rect x="11" y="2" width="4" height="14" rx="1"/></svg></button>';
  let body='';
  if(b?.settled)body+=`<p>${b.awards.flatMap((v,i)=>v?[`${safe(name(i))} receives ${v} chips`]:[]).join(' · ')}.</p><p class="minor">New deal resets every stack to 20.</p>`;
  else if(b?.actor!==null&&b?.actor!==undefined){
    const i=b.actor,l=Poker.legal(state);
    const compact=window.innerWidth<=380||window.innerHeight<=670;
    const actionName=index=>compact&&name(index).length>10?'Seat '+(index+1):name(index);
    body+=`<div class="sim-turn-heading"><div class="sim-acting-cards">${state.hands[i].map(c=>card(c)).join('')}</div><div class="sim-actor"><h2 title="${safe(name(i))}">${compact&&name(i).length>10?'#'+(i+1)+' ':''}${safe(name(i))} <span class="seat-position">${Poker.positions(state.players)[i]}</span></h2><p>${b.stacks[i]} chips left · ${callCost(l)}</p></div>
      <button type="button" id="sim-toggle-bets" aria-expanded="true" aria-controls="sim-bets">View table</button>${pause}</div>
      <div id="sim-bets"><p class="turn-context">${safe(turnContext(b.history,state.stage,actionName,l))}</p><div class="action-row betting-actions"><button id="fold" data-bet="fold">Fold</button><button id="call-check" data-bet="${l.owed?'call':'check'}" class="${l.owed&&l.call===b.stacks[i]?'confirm-all':'primary'}">${callAction(l,b.stacks[i])}</button></div><div class="raise-slider" ${l.canRaise?'':'hidden'}>${wagerRange('raise-to',l,'sim-raise-selection')}<button id="raise" ${l.canRaise?'':'disabled'}>Raise</button><p id="sim-raise-selection" class="minor"></p></div>`;
  }
  if(!waiting())body+=pause;
  $('betting-panel').innerHTML=body+(waiting()?'</div>':'');
  $('sim-pause').onclick=()=>{
    GameSound.stop();
    simPaused=!simPaused;playing=false;playbackId++;render();
    $('sim-pause').focus({preventScroll:true});
  };
  if(b?.actor!==null&&b?.actor!==undefined){
    const l=Poker.legal(state),i=b.actor;
    const toggle=$('sim-toggle-bets'),bets=$('sim-bets');
    toggle.onclick=()=>{
      bets.hidden=!bets.hidden;
      toggle.setAttribute('aria-expanded',String(!bets.hidden));
      toggle.textContent=bets.hidden?'Show actions':'View table';
      if(bets.hidden)$('sim-table-start').scrollIntoView({block:'start',behavior:'instant'});
    };
    if(wagerDraft?.decision===state)$('raise-to').value=String(wagerDraft.value);
    const update=()=>{const value=Number($('raise-to').value),all=value===l.max;
      wagerDraft={decision:state,value};
      $('raise').textContent=all?'All-in '+chipLabel(b.stacks[i]):(b.currentBet?'Raise to ':'Bet ')+chipLabel(value);$('raise').dataset.bet=all?'all':'raise';$('sim-raise-selection').innerHTML='<strong>Pay '+chipCount(value-b.paid[i])+' now</strong>'; $('raise-to').setAttribute('aria-valuetext','Pay '+chipCount(value-b.paid[i])+' now; '+value+' total this round');};

    const callLabel='Call '+chipCount(l.call,chipLabel(l.call));
    const ask=(action,amount)=>simConfirm(()=>wager(action,amount),name(i)+': '+(action==='raise'?($('raise').textContent+'?'):action==='call'?callLabel+'?':action==='fold'?'Fold this hand?':'Check without adding chips?'),null,action==='fold'?'Fold hand':action==='call'&&l.call===b.stacks[i]||action==='raise'&&amount===l.max?'Go all-in · '+chipCount(b.stacks[i],chipLabel(b.stacks[i])):action==='call'?callLabel:action==='raise'?$('raise').textContent+' chips':'Check');
    $('fold').onclick=()=>ask('fold');$('call-check').onclick=()=>ask(l.owed?'call':'check');$('raise').onclick=()=>ask('raise',Number($('raise-to').value));
    for(const id of ['fold','call-check','raise','raise-to'])if(simPaused||busy||playing||guideBusy)$(id).disabled=true;
    $('raise').disabled=simPaused||busy||playing||guideBusy||!l.canRaise;
    wireWager($('raise-to'),$('raise-to-less'),$('raise-to-more'),l,update);
  }
}
function simConfirm(action,text,onCancel,label){simPending=action;simPendingCancel=onCancel;$('sim-confirm-yes').textContent=label;$('sim-confirm-yes').className=/^(Fold|Replace)/.test(label)?'danger':label.startsWith('Go all-in')?'confirm-all':/^(Raise|Bet)/.test(label)?'confirm-raise':label.startsWith('Call')?'confirm-call':'primary';$('sim-confirm-title').textContent=label==='Replace deal'?'Replace deal?':label==='Fold hand'?'Fold hand?':label==='Check'?'Check turn?':label.startsWith('Go all-in')?'Commit all chips?':label.startsWith('Call')?'Call bet?':label.startsWith('Raise')?'Raise bet?':'Place bet?';$('sim-confirm-text').textContent=text.replace(/\?$/,'.')+(label==='Fold hand'?' Committed chips stay in the pot; this player leaves the hand.':label==='Replace deal'?'':' This ends the player’s turn.');$('sim-confirm').showModal();}
function cancelSimConfirm(){const cancel=simPendingCancel;simPending=null;simPendingCancel=null;$('sim-confirm').close();cancel?.();}
$('sim-confirm-no').onclick=cancelSimConfirm;
$('sim-confirm').oncancel=cancelSimConfirm;
$('sim-confirm-yes').onclick=()=>{const action=simPending;simPendingCancel=null;cancelSimConfirm();return action?.();};

function wager(action,amount) {
  const actor=state.betting.actor,from=FX.snapshot('sim',actor),before=state.betting.total[actor];
  try {
    const previous=state;
    state=Poker.act(state,action,amount);
    GameSound.transition(previous,state,{action});
    const last=state.betting.history.at(-1);
    notice=name(last.player)+': '+last.text+'. '+(state.betting.settled?'Hand finished.':state.betting.actor===null?'Round complete; continue dealing.':name(state.betting.actor)+' to act.');
  } catch(e){notice=e.message;}
  render();showActingSeat();if(action==='fold'&&state.betting.folded[actor])FX.fold('sim',actor);FX.contribution('sim',from,state.betting.total[actor]-before);
}

function renderGuide(){
  const g=guides[guideKey];
  $('guide').innerHTML=`<p class="guide-desc">${g.text}</p><div class="guide-step" ${guiding()?'hidden':''}><span class="guide-progress">${guiding()?'':guideStep<g.steps.length?'Step '+(guideStep+1)+' of '+g.steps.length:'Walkthrough complete'}</span><button id="guide-next" ${simPaused||busy||playing||guideBusy?'disabled':''}>${guideStep<g.steps.length?g.steps[guideStep][0]:'Restart walkthrough'}</button></div>`;
  $('guide-next').onclick=advanceGuide;
}
async function advanceGuide(){
    if(simPaused||busy||playing||guideBusy)return;
    const g=guides[guideKey];
    if(guideStep>=g.steps.length)guideStep=0;
    guideBusy=true;controls();renderGuide();
    try{
      if(await g.steps[guideStep][1]()!==false){
        guideStep++;
        if(guideStep===1)$('sim-table-start').scrollIntoView({block:'start',behavior:'instant'});
      }
    }finally{guideBusy=false;render();}
}
$('name-editor').innerHTML=names.map((n,i)=>`<label>Seat ${i+1}<input data-name="${i}" value="${safe(n)}" maxlength="20" aria-label="Seat ${i+1} name"></label>`).join('');
document.querySelectorAll('[data-name]').forEach(el=>el.onchange=()=>{names[Number(el.dataset.name)]=el.value.trim().slice(0,20)||('Player '+(Number(el.dataset.name)+1));el.value=names[Number(el.dataset.name)];render();});
$('deal-only').onchange=$('betting-mode').onchange=()=>{
  const enabled=$('betting-mode').checked;
  $('betting-mode').checked=!!state.betting;
  $('deal-only').checked=!state.betting;
  return replaceSimulation(()=>{
    $('betting-mode').checked=enabled;
    invalidateGuide();
    reset(state.players,state.deck,'Same deck, ready to deal.');
  });
};
$('next').onclick=()=>{invalidateGuide();return oneCard();};
$('play').onclick=play;
$('sim-deal').onclick=()=>guiding()?advanceGuide():play();
$('guide-exit').onclick=()=>{invalidateGuide();render();};
for(const [id,count] of [['once',1],['twice',2],['thrice',3]])$(id).onclick=()=>{invalidateGuide();selectRuns(count);};
$('shuffle').onclick=()=>replaceSimulation(shuffleNew);
$('replay').onclick=()=>replaceSimulation(async()=>{invalidateGuide();reset(state.players,state.deck,'Same deck prepared. Choose Deal Hole Cards to replay.');await prepareSimulation();});
function setSimulationCount(count){
  $('player-count').value=String(state.players);
  return replaceSimulation(()=>{$('player-count').value=String(count);return shuffleNew();});
}
$('player-count').onchange=()=>setSimulationCount(Number($('player-count').value));
$('player-less').onclick=()=>setSimulationCount(state.players-1);
$('player-more').onclick=()=>setSimulationCount(state.players+1);
$('sim-fresh').onclick=$('shuffle').onclick;
$('sim-repeat').onclick=$('replay').onclick;
document.querySelectorAll('[data-guide]').forEach(b=>b.onclick=()=>{guideKey=b.dataset.guide;guideStep=0;document.querySelectorAll('[data-guide]').forEach(t=>t.setAttribute('aria-selected',String(t===b)));renderGuide();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSimConfirm();if(document.hidden&&playing){playing=false;playbackId++;notice='Playback paused while the page was hidden.';controls();}});
window.addEventListener('blur',()=>{if(busy||playing){simPaused=true;playing=false;playbackId++;renderBetting();controls();}});

render();
