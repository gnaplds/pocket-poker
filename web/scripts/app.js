(()=>{
  const app=$('pocket-app'),storageKey='pocket-table-prototype-v1';
  // shortcut: one active tab owns the local save; add conflict handling before supporting concurrent tabs.
  let screen='home',match=null,saved=null,saveError='',message='',pumpId=0,flight=null,setupCount=2,setupReveal=Preferences.get().reveal,setupGuidance=Preferences.get().guidance,celebratedHand=0,pendingBet=null,detailsOpen=false,viewingTable=false;
  let tutorial=null,tutorialFrom=null,practiceAction=null;
  const defaultNames=[...names],setupNames=[...defaultNames];
  const generatedNames=defaultNames.map(()=>true);
  let setupAssistance=Preferences.get().assistance;
  let setupRules=Poker.configuration(),lastTick=Date.now(),localActive=true;
  const draftKey='pocket-poker-setup-v1';
  let draftActive=false,draftRestored=false,shuffleSeats=false;
  function clearDraft(){
    draftActive=false;draftRestored=false;shuffleSeats=false;generatedNames.fill(true);
    try{sessionStorage.removeItem(draftKey);}catch{}
    setupCount=2;setupNames.splice(0,setupNames.length,...defaultNames);
    setupReveal=Preferences.get().reveal;setupGuidance=Preferences.get().guidance;
    setupAssistance=Preferences.get().assistance;setupRules=Poker.configuration();
  }
  function saveDraft(){
    draftActive=true;draftRestored=false;
    if($('draft-restored'))$('draft-restored').hidden=true;
    try{
      sessionStorage.setItem(draftKey,JSON.stringify({count:setupCount,names:setupNames,generatedNames,shuffleSeats,rules:setupRules,reveal:setupReveal,guidance:setupGuidance,assistance:setupAssistance}));
    }catch{
      if(screen==='setup'&&$('draft-status'))$('draft-status').textContent='Setup changes may be lost on refresh.';
    }
  }
  try{
    const d=JSON.parse(sessionStorage.getItem(draftKey));
    if(d&&Number.isInteger(d.count)&&d.count>=2&&d.count<=10&&Array.isArray(d.names)&&d.names.length===10&&
      d.names.every(n=>typeof n==='string'&&n.length<=20)&&['hold','tap'].includes(d.reveal)&&typeof d.guidance==='boolean'){
      setupRules=Poker.configuration(d.rules);setupCount=d.count;shuffleSeats=d.shuffleSeats===true;setupNames.splice(0,10,...d.names);
      d.names.forEach((name,i)=>generatedNames[i]=defaultNames.includes(name)&&d.generatedNames?.[i]!==false);
      setupReveal=d.reveal;setupGuidance=d.guidance;setupAssistance=d.assistance??Preferences.get().assistance;draftActive=true;
    }
  }catch{} // Storage can be blocked or contain an invalid draft.
  const boardsUI=boardDisclosure();
  const back=(id='')=>`<span ${id?`id="${id}"`:''} class="card card-back" aria-label="Face-down card"></span>`;
  const brand=pocketBrand;
  for(const emblem of document.querySelectorAll('.winner-emblem'))emblem.innerHTML=suitMark('s');
  const gear=()=>`<button id="settings-open" aria-label="Settings" class="settings-gear">${uiIcon('settings')}</button>`;
  const header=()=>`<div class="game-top screen-head"><div id="screen-home" class="brand-small brand-home">${brand()}</div><div class="header-actions"><button data-nav="${['equity','rankings'].includes(screen)?'modes':'home'}" class="back-control">${uiIcon('back')}Back</button>${gear()}</div></div>`;
  let releaseHome;
  try{saved=localStorage.getItem(storageKey);}catch{saveError='Storage is unavailable. Keep this tab open to avoid losing your game.';}
  function savedView(){
    if(!saved)return null;
    try{return Match.view(Match.restore(saved));}
    catch{saveError='The saved game could not be loaded. It will not be replaced unless you start a new game.';return null;}
  }
  function studyHTML(){
    const tool=(screen,icon,title,description)=>`<button data-nav="${screen}" ${screen==='tutorial'?'id="learn-poker"':''}>
      ${uiIcon(icon)}<span><strong>${title}</strong><small>${description}</small></span>${uiIcon('next')}</button>`;
    return `${header()}<h2>Study</h2>
      <section class="study-group"><h3>Learn the game</h3><div class="mode-list">
        ${tool('tutorial','book','Learn to play','Try a hand step by step.')}
        ${tool('rankings','cards','Hand rankings','From royal flush to high card.')}
      </div></section>
      <section class="study-group"><h3>Practice and compare</h3><div class="mode-list">
        ${tool('simulation','deal','Simulation','Play all seats or replay a deal.')}
        ${tool('equity','odds','Equity calculator','See each hand’s share of the pot.')}
      </div></section>
      <section class="study-guide" aria-labelledby="holdem-guide"><h3 id="holdem-guide">How Texas Hold’em works</h3>
        <p>Each player gets two private cards. The table shares five more. The flop brings three, the turn adds one and the river adds the last.</p>
        <p>Make the best five-card hand using any of the seven cards.</p>
        <p>You can bet before the flop and after each stage. Win with the best hand at showdown or when everyone else folds. Tied hands split the pot.</p>
      </section>`;
  }
  const nameKey=name=>name.trim().replace(/\s+/g,' ').toLowerCase();
  const sameEntry=i=>setupNames.slice(0,setupCount).some((name,j)=>j!==i&&nameKey(name)&&nameKey(name)===nameKey(setupNames[i]));
  function tableView(state){
    const view=Match.view(state);
    const keys=view.seats.map(p=>nameKey(p.name));
    view.seats.forEach((p,i)=>{
      if(keys.some((key,j)=>i!==j&&key===keys[i]&&(!view.vacant.includes(j)||view.seats[j].seated))){
        p.rawName=p.name;
        p.name+=' · Seat '+(i+1);
      }
    });
    return view;
  }
  function seatNote(p){
    if(!p.paid)return safe(p.lastAction);
    const stated=Number(p.lastAction.match(/(\d+)(?: total)?$/)?.[1]);
    return [safe(p.lastAction),stated===p.paid?'':p.paid+' in'].filter(Boolean).join(' · ');
  }
  function rankingsHTML(){
    const hands=[
      ['Royal flush','As Ks Qs Js Ts','Ten through ace, all the same suit. This is the highest straight flush.','All royal flushes are equal.'],
      ['Straight flush','9h 8h 7h 6h 5h','Five cards in a row, all the same suit.','Compare the highest card. A–2–3–4–5 counts as five high.'],
      ['Four of a kind','Qc Qd Qh Qs Ac','Four cards of the same rank and one extra card.','Compare the four matching cards first, then the extra card.'],
      ['Full house','Kh Kd Kc 8s 8h','Three of one rank plus two of another.','Compare the three matching cards first, then the pair.'],
      ['Flush','Ah Jh 8h 5h 2h','Five cards of one suit that aren’t all in a row.','Compare the highest cards first. Keep going until one is higher.'],
      ['Straight','9s 8d 7c 6h 5s','Five cards in a row with more than one suit.','The higher top card wins. An ace can start A–2–3–4–5 or end 10–J–Q–K–A.'],
      ['Three of a kind','7c 7d 7s Ah 4c','Three cards of the same rank and two different kickers.','Compare the three matching cards, then the higher kicker, then the lower one.'],
      ['Two pair','Jh Jc 4s 4h Ad','Two different pairs and one kicker.','Compare the higher pair, then the lower pair, then the kicker.'],
      ['One pair','Ts Td Ac 8h 3s','Two cards of the same rank and three different kickers.','Compare the pair first, then the kickers from highest to lowest.'],
      ['High card','As Jd 8c 5h 2s','No pair, straight or flush. The highest card names the hand.','Compare cards from highest to lowest until one is higher.']
    ];
    return `${header()}<h2>Hand rankings</h2>
      <p class="subtle">Strongest first. Tap for tie rules.</p>
      <div class="ranking-list">${hands.map(([name,cards,description,ties],i)=>`
        <details class="ranking-entry"><summary><span class="ranking-number">${i+1}</span>
          <span class="ranking-title">${name}</span>
          <span class="ranking-cards" aria-label="Example hand">${cards.split(' ').map(c=>card(c)).join('')}</span>
        </summary><div class="ranking-body"><p>${description}</p>
          <h3>How to compare</h3><p>${ties}</p>
        </div></details>`).join('')}</div>
      <section class="study-guide ranking-notes"><h3>When hands tie</h3>
        <p>Use the best five of your seven cards. You can use both, one or neither of your private cards.</p>
        <p>A kicker is an extra card that can break a tie. Suits have equal strength. If the best five ranks match, the players split the pot.</p>
      </section>`;
  }
  function persist(){
    if(!match)return;
    saved=Match.save(match);
    try{localStorage.setItem(storageKey,saved);saveError='';}catch(e){saveError='This game could not be saved on the device. Keep this page open to continue; closing it may lose progress.';}
  }
  function stop(){GameSound.stop();FX.unlockDealing();pumpId++;if(flight){flight.cancel();flight=null;}document.querySelectorAll('.mp-flight').forEach(el=>el.remove());}
  function conceal(){
    tickLocal();
    FX.clear();viewingTable=false;reviewedWager=null;
    $('table-help').close();$('winner-popup').close();cancelBet();detailsOpen=false;if(!match)return;stop();if(match.config?.format==='tournament'&&match.phase!=='seating'&&match.phase!=='paused'&&tableView(match).winner===null)match=Match.command(match,{type:'pause'});match=Match.restore(Match.save(match));persist();if(screen==='game')renderApp();
  }
  function tickLocal(){
    const now=Date.now(),delta=Math.max(0,now-lastTick);lastTick=now;
    if(match&&match.phase!=='seating'&&screen==='game'&&localActive&&!document.hidden&&match.config?.format==='tournament'){
      match=Match.command(match,{type:'tick',milliseconds:delta});persist();
      const label=$('local-level');if(label)label.textContent=tournamentTime(match.config,match.elapsed,match.chipSupply,match.game.bigBlind??2);
    }
  }
  setInterval(tickLocal,1000);
  function closeSettings(focus=true){
    if(!$('settings-panel').open)return;
    GameSound.stop();
    $('settings-panel').close();document.documentElement.classList.remove('settings-open');
    if(focus)(screen==='simulation'?$('simulation-settings'):$('settings-open'))?.focus({preventScroll:true});
  }
  function settingsStatus(){
    $('settings-status').textContent=[Preferences.error,screen==='game'?saveError:''].filter(Boolean).join(' ');
    $('sim-preferences-status').textContent=Preferences.error;
  }
  function settingsFields(){
    const prefs=Preferences.get(),inGame=screen==='game'&&match;
    const toggle=(name,title,checked,hint='')=>
      `<label class="theme-setting" for="setting-${name}"><span>${title}${hint?`<small>${hint}</small>`:''}</span><input id="setting-${name}" type="checkbox" role="switch" ${checked?'checked':''}></label>`;
    const choices=(id,label,value,options)=>`<fieldset id="${id}" class="setting-choices"><legend>${label}</legend><div class="choice-row">${options.map(([v,text])=>`<label><input type="radio" name="${id}" value="${v}" ${value===v?'checked':''}><span>${text}</span></label>`).join('')}</div></fieldset>`;
    const suits=mode=>`<span class="suit-sample ${mode}" aria-hidden="true">${[...'shdc'].map(suitMark).join('')}</span>`;
    const display=`
      ${toggle('dark','Dark mode',prefs.dark)}
      ${choices('setting-tens','Show tens as',prefs.tens,[['10','10'],['T','T']])}
      ${choices('setting-suitColors','Suit colors',prefs.suitColors,[['four',suits('four')+'Four colors'],['two',suits('two')+'Red and black']])}
      ${toggle('quoteChips','Quote chip amounts',prefs.quoteChips,"Pot ‘20’ · Call ‘2’")}
      ${toggle('positions','Show seat positions',prefs.positions,'BTN, SB, BB, UTG')}
    `;
    const play=`
      <h3>${inGame?'This game':'New-game defaults'}</h3>
      <p>${inGame?'Applies to everyone at this table.':'Saved games keep their own choices.'}</p>
      ${choices('setting-reveal','View your cards',inGame?match.reveal:prefs.reveal,[['hold','Hold to peek'],['tap','Tap to reveal']])}
      ${toggle('assistance','Beginner assistance',inGame?match.assistance:prefs.assistance,'Explain blinds, actions and table positions.')}
      ${toggle('guidance','Hand guidance',inGame?match.guidance:prefs.guidance,'Explain hands and draws.')}
      <h3>On this device</h3>
      ${toggle('motion','Reduce motion',prefs.motion==='reduced','Follows device settings when off.')}
      <label for="setting-speed" class="speed-heading">Dealing speed <output id="setting-speed-value">${prefs.speed}×</output></label>
      <input id="setting-speed" type="range" min="0" max="3" step="1" value="${[.5,1,2,4].indexOf(prefs.speed)}" aria-valuetext="${prefs.speed}×">
      <div class="range-labels"><span>0.5×</span><span>1×</span><span>2×</span><span>4×</span></div>
      ${toggle('sound','Game sounds',prefs.sound,'<span id="sound-level">Volume <output id="setting-volume-value" for="setting-volume"></output></span><span id="sound-muted">Muted</span>')}
      <div id="sound-options" class="sound-options">
        <div class="volume-control">
          <input id="setting-volume" type="range" aria-label="Volume" min="0" max="100" step="1" value="${prefs.volume}">
          <button type="button" id="sound-preview">Test deal</button>
        </div>
        ${choices('setting-buttonSound','Button sound',prefs.buttonSound,[['card','Card'],['chip','Chip'],['table','Table']])}
        <small id="sound-status" role="status"></small>
      </div>
    `;
    const atTable=inGame&&match.phase!=='seating';
    const tabs=atTable?['table','display','play']:['display','play'];
    const panels={table:atTable?tableSettings(tableView(match)):'',display,play};
    $('settings-content').innerHTML=`
      <div role="tablist" aria-label="Settings sections">${tabs.map((key,i)=>
        `<button type="button" role="tab" id="tab-${key}" aria-controls="settings-${key}" aria-selected="${!i}" tabindex="${i?-1:0}">${key[0].toUpperCase()+key.slice(1)}</button>`).join('')}</div>
      ${tabs.map((key,i)=>`<section id="settings-${key}" role="tabpanel" aria-labelledby="tab-${key}" ${i?'hidden':''}>${panels[key]}</section>`).join('')}`;
    function selectTab(selected){
      for(const key of tabs){
        const active=key===selected,tab=$('tab-'+key);
        tab.setAttribute('aria-selected',String(active));
        tab.tabIndex=active?0:-1;
        $('settings-'+key).hidden=!active;
      }
      $('tab-'+selected).focus({preventScroll:true});
    }
    tabs.forEach((key,i)=>{
      const tab=$('tab-'+key);
      tab.onclick=()=>selectTab(key);
      tab.onkeydown=e=>{
        const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tabs.length-1}[e.key];
        if(next===undefined)return;
        e.preventDefault();
        selectTab(tabs[(next+tabs.length)%tabs.length]);
      };
    });
    if(atTable)gameAdministration();
    $('save-leave').hidden=!inGame;
    const updateSound=()=>{
      const {sound,volume}=Preferences.get();
      $('sound-level').hidden=!sound;
      $('sound-muted').hidden=sound;
      $('sound-options').hidden=!sound;
      $('setting-volume').disabled=!sound;
      $('setting-volume').setAttribute('aria-valuetext',volume+'%');
      $('setting-volume-value').textContent=volume+'%';
      $('sound-preview').disabled=!sound||volume===0;
      $('sound-status').textContent='';
    };
    $('setting-sound').onchange=e=>{Preferences.set('sound',e.target.checked);updateSound();};
    $('setting-volume').oninput=e=>{Preferences.set('volume',Number(e.target.value));updateSound();};
    $('setting-buttonSound').onclick=e=>{
      if(e.target.type!=='radio')return;
      Preferences.set('buttonSound',e.target.value);
      GameSound.button();
    };
    $('sound-preview').onclick=GameSound.preview;
    updateSound();
    $('setting-dark').onchange=()=>Preferences.set('dark',$('setting-dark').checked);
    for(const name of ['tens','suitColors','positions','motion','speed','reveal','guidance','assistance','quoteChips'])$('setting-'+name).onchange=event=>{
      const raw=event.target.value,value=name==='speed'?[.5,1,2,4][Number(raw)]:name==='motion'?(event.target.checked?'reduced':'device'):['assistance','guidance','positions','quoteChips'].includes(name)?event.target.checked:raw;
      if(name==='speed'){$('setting-speed-value').textContent=value+'×';$('setting-speed').setAttribute('aria-valuetext',value+'×');}
      if(inGame&&['reveal','guidance','assistance'].includes(name)){match[name]=value;persist();renderApp();}
      else Preferences.set(name,value);
      settingsStatus();
    };
    $('setting-speed').oninput=$('setting-speed').onchange;
    settingsStatus();
  }
  function tableSettings(v){
    const casual=v.config.format==='casual',buyIn=v.config.startingStack;
    const players=v.seats.map((p,i)=>{
      if(v.vacant.includes(i))return '';
      const leaving=v.departures.includes(i),queued=v.additions.includes(i);
      const info=leaving?'Leaving after hand':queued?'+'+buyIn+' queued':chipCount(p.stack);
      return `<details class="local-player-management">
        <summary><strong>${safe(p.name)}</strong><span>${info}</span></summary>
        <div><button data-add-chips="${i}" ${queued||leaving?'disabled':''}>Add ${buyIn} chips</button>
        <button data-remove-player="${i}" ${leaving?'disabled':''}>Remove player</button></div>
      </details>`;
    }).join('');
    const full=v.seats.length-v.vacant.length+v.entrants.length>=10;
    const add=full?'':`<details class="add-seat"><summary>Add player</summary>
      <label for="local-new-name">Player name</label>
      <input id="local-new-name" maxlength="20" autocomplete="off" placeholder="Enter a name">
      <button id="local-add-player" disabled>Add next hand · ${buyIn} chips</button></details>`;
    const history=v.ledger.map(e=>`<li>${safe(e.player)}${e.seat?' · Seat '+e.seat:''} · ${safe(e.kind)} · ${chipCount(Math.abs(e.amount))}</li>`).join('');
    return `<div class="table-info"><div><h3>${casual?'Casual':'Tournament'}</h3><p>Hand ${v.hand} · Blinds ${v.smallBlind}/${v.bigBlind}</p></div>
      ${v.winner!==null?'':`<button id="local-pause">${v.phase==='paused'?'Resume game':'Pause game'}</button>`}</div>
      ${casual?`<h3>Players · ${v.seats.length-v.vacant.length+v.entrants.length}/10</h3><p>Tap a name to manage their seat.</p>
        ${add}${v.entrants.length?`<p>Joining next hand · ${v.entrants.map(safe).join(', ')}</p>`:''}
        ${players}<details class="table-log"><summary>Table activity</summary>
        ${history?`<ul>${history}</ul>`:'<p>No chip changes or departures yet.</p>'}</details>`
        :`<p>Blinds double every ${v.config.levelMinutes} minutes. Players and starting chips are fixed.</p>
        <h3>Chip stacks</h3>${v.seats.map(p=>`<div class="standing"><strong>${safe(p.name)}</strong><span>${chipCount(p.stack)}</span></div>`).join('')}`}`;
  }
  function gameAdministration(){
    const panel=$('settings-content'),v=tableView(match);
    const confirm=(command,title,description)=>{if(command.type!=='removePlayer')closeSettings(false);pendingBet=command;$('action-title').textContent=title;$('action-description').textContent=description;$('action-confirm').textContent=command.type==='removePlayer'?'Remove player':command.type==='addPlayer'?'Add player':'Add '+v.config.startingStack+' chips';$('action-confirm').className=command.type==='removePlayer'?'danger':'primary';$('confirm-action').showModal();};
    if($('local-pause'))$('local-pause').onclick=()=>{closeSettings();stop();send({type:v.phase==='paused'?'resume':'pause'});};
    panel.querySelectorAll('[data-add-chips]').forEach(b=>b.onclick=()=>confirm({type:'addChips',player:Number(b.dataset.addChips)},'Add chips?',`Add ${v.config.startingStack} chips to ${v.seats[Number(b.dataset.addChips)].name} before the next hand.`));
    panel.querySelectorAll('[data-remove-player]').forEach(b=>b.onclick=()=>{
      const player=Number(b.dataset.removePlayer),p=v.seats[player];
      const effect=v.settled?'Their chips leave the table now.':
        p.folded?'They already folded. Their chips leave after this hand.':
        !p.stack?'Their all-in hand stays live. Any winnings leave with them.':
        'They fold on their turn. Their remaining chips leave after this hand.';
      confirm({type:'removePlayer',player},`Remove ${p.rawName??p.name}?`,`Seat ${player+1} · ${chipCount(p.stack)} remaining. ${effect}`);
    });
    const input=$('local-new-name'),add=$('local-add-player');
    if(add){
      input.oninput=()=>{add.disabled=!input.value.trim();};
      add.onclick=()=>{
        const name=input.value.trim();
        if(name)confirm({type:'addPlayer',name},'Add player?',`Seat ${name} with ${v.config.startingStack} chips next hand.`);
      };
    }
  }
  function openSettings(){
    if(document.querySelector('dialog[open]')||screen==='game'&&tableView(match).phase==='dealing'||screen==='simulation'&&(busy||playing||guideBusy))return;
    peek(false);FX.clear();GameSound.stop();
    settingsFields();document.documentElement.classList.add('settings-open');$('settings-panel').showModal();
  }
  function syncPreferences(name){
    if(['sound','volume','buttonSound'].includes(name)){settingsStatus();return;}
    const prefs=Preferences.get();
    document.documentElement.dataset.reducedMotion=String(Preferences.reduced());
    $('speed').value=String(prefs.speed);$('reduce').value=prefs.motion;
    if(name==='reveal')setupReveal=prefs.reveal;
    if(name==='guidance')setupGuidance=prefs.guidance;
    if(name==='assistance')setupAssistance=prefs.assistance;
    if(draftActive&&['guidance','reveal','assistance'].includes(name))saveDraft();
    if(screen==='setup'&&$('mp-reveal')){
      $('mp-reveal').value=setupReveal;
      $('mp-assistance').value=setupAssistance?'on':'off';
      $('mp-guidance').value=setupGuidance?'on':'off';
      $('setup-privacy').textContent=setupPrivacy();
    }else if(name&&!['dark','suitColors'].includes(name)){
      FX.clear();
      const openRanks=[...app.querySelectorAll('.ranking-entry')].map(el=>el.open);
      if(screen==='simulation')render();else renderApp();
      app.querySelectorAll('.ranking-entry').forEach((el,i)=>el.open=!!openRanks[i]);
    }
    settingsStatus();
  }
  const homeTitle=document.title;
  const screenTitles={setup:'New game',game:'Pass & Play',modes:'Study',simulation:'Simulation',equity:'Equity calculator',rankings:'Hand rankings',tutorial:'Learn to play',notfound:'Page not found'};
  function showScreen(next,lesson){
    GameSound.stop();
    if(screen==='home'){releaseHome?.();releaseHome=null;}
    const leftTutorial=screen==='tutorial';
    if(leftTutorial){tutorial.close();tutorial=null;cancelBet();}
    if(next==='tutorial'&&!leftTutorial)tutorialFrom=['home','modes'].includes(screen)&&router?screen:null;
    if(screen==='equity'){stopEquity();$('equity-picker').close();$('equity-confirm').close();eqSlot=null;eqPending=null;}
    if(screen==='game'){conceal();stopPublicEquity();}
    if(screen==='simulation'){FX.clear();stopSimulationEquity();cancelSimConfirm();$('sim-winner').close();$('sim-celebration').innerHTML='';}
    playing=false;playbackId++;document.querySelectorAll('.ghost,.shuffle-ghost').forEach(el=>{el.getAnimations().forEach(a=>a.cancel());el.remove();});
    message='';
    if(next==='game'&&!match){try{if(!saved)throw Error('No saved game');match=Match.restore(saved);celebratedHand=match.phase==='result'?match.hand:0;}catch(e){next='setup';message='No valid saved game is available. Set up a new game to play.';window.history.replaceState(window.history.state,'','/new-game');}}
    if(next==='setup')draftRestored=draftActive&&screen!=='game';
    document.title=next==='home'?homeTitle:screenTitles[next]+' · Pocket Poker';
    screen=next;$('simulation').hidden=next!=='simulation';$('simulation-dock').hidden=next!=='simulation';app.hidden=next==='simulation';
    if(next==='tutorial'){
      app.className='pocket-app tutorial';
      tutorial=Tutorial.open(app,{brand,back,turnHTML,wirePeek,confirmBet,lesson,
        select:(id,replace=false)=>router.go('tutorial',replace,id),
        exit:()=>tutorialFrom?window.history.back():router.go('modes',true),
        finish:next=>router.go(next,true)});
    }else{
      if(next!=='simulation')renderApp();else render();
      window.scrollTo(0,0);
    }
    if(leftTutorial&&next!=='tutorial')($('learn-poker')||app.querySelector('button'))?.focus({preventScroll:true});
  }
  function playerCount(prefix,count){
    return `<div class="player-count">
      <button type="button" id="${prefix}-less" aria-label="Remove one seat" ${count<=2?'disabled':''}>−</button>
      <select id="${prefix}-count">${[2,3,4,5,6,7,8,9,10].map(n=>`<option ${n===count?'selected':''}>${n}</option>`).join('')}</select>
      <button type="button" id="${prefix}-more" aria-label="Add one seat" ${count>=10?'disabled':''}>+</button>
    </div>`;
  }
  function wireCount(prefix,count,resize){
    const select=$(prefix+'-count'),less=$(prefix+'-less'),more=$(prefix+'-more');
    select.value=String(count);
    const change=(size,trigger)=>{
      if(size<2||size>10||size===count)return;
      select.value=String(count);
      if(resize(size)===false)return; // The user may cancel removing a populated hand.
      if($(prefix+'-count')!==select){
        const next=$(trigger?.id||prefix+'-count');
        (next.disabled?$(prefix+'-count'):next).focus({preventScroll:true});
        return;
      }
      count=size;
      select.value=String(size);
      less.disabled=size===2;
      more.disabled=size===10;
      if(trigger?.disabled)select.focus({preventScroll:true});
    };
    less.onclick=()=>change(count-1,less);
    more.onclick=()=>change(count+1,more);
    select.onchange=()=>change(Number(select.value));
  }
  function setupSeatMap(count=setupCount){
    // Match the table's clockwise order, including side-by-side heads-up play.
    const seats=Array.from({length:count},(_,i)=>{
      const angle=count===2?Math.PI*(i+1):Math.PI/2+i*2*Math.PI/count;
      const x=72+60*Math.cos(angle),y=44+32*Math.sin(angle);
      return `<g data-map-seat="${i}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><circle r="10" /><text y="4.5">${i+1}</text></g>`;
    });
    return `<svg viewBox="0 0 144 88" aria-hidden="true" focusable="false">
      <ellipse cx="72" cy="44" rx="60" ry="32" fill="var(--forest)" stroke="var(--rim)" stroke-width="5"/>
      <ellipse cx="72" cy="44" rx="53" ry="25" fill="none" stroke="var(--action-gold)" stroke-opacity=".7"/>
      ${['s','h'].map((s,i)=>`<g transform="rotate(${i?14:-14} 72 52) translate(${i?69:55} 31)">
        <rect width="19" height="26" rx="3" fill="var(--cream)" stroke="var(--rim)"/>
        <path transform="translate(2 5) scale(.63)" d="${suitShapes[s]}" fill="var(--suit-${i?'red':'black'})"/>
      </g>`).join('')}
      ${seats.join('')}</svg>`;
  }
  function setupSeats(){
    return setupNames.slice(0,setupCount).map((name,i)=>`
      <div class="setup-row">
        ${shuffleSeats?`<small id="entry-${i}" class="entry-number" ${sameEntry(i)?'':'hidden'}>Player ${i+1}</small>`:`<span class="seat-number">${i+1}${i===0?'<strong id="first-dealer" class="first-dealer">Dealer</strong>':''}</span>`}
        <div class="seat-player">
        <label for="mp-name-${i}">
        <input id="mp-name-${i}" name="player${i}" aria-label="${shuffleSeats?'Player':'Seat'} ${i+1}" aria-describedby="name-error${!shuffleSeats&&!i?' first-dealer':''}" maxlength="20" required value="${safe(name)}" autocomplete="off" autocapitalize="words" enterkeyhint="${i+1===setupCount?'done':'next'}">
        </label>
        ${shuffleSeats?'':`<span class="seat-handle" data-drag-seat="${i}" tabindex="0" role="slider"
          aria-label="Move player at seat ${i+1}" aria-orientation="vertical" aria-valuemin="1" aria-valuemax="${setupCount}" aria-valuenow="${i+1}"
          title="Drag or use the up and down arrows to move">
          <svg width="18" height="22" viewBox="0 0 18 22" fill="currentColor"><circle cx="5" cy="4" r="2"/><circle cx="13" cy="4" r="2"/><circle cx="5" cy="11" r="2"/><circle cx="13" cy="11" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="13" cy="18" r="2"/></svg>
        </span>`}
        </div>
      </div>`).join('');
  }
  const seatHint=()=>shuffleSeats?'Seats are assigned at random. Seat 1 starts as dealer.':(setupCount===2?'Seat 1 sits on the left.':'Start at the bottom and go clockwise.')+' Drag the dots to move a player.';
  const setupPrivacy=()=>`${setupReveal==='tap'?'Tap to reveal':'Hold to peek'} · Guidance ${setupGuidance?'on':'off'}`;
  function setupHTML(){
    return `${header()}
      <form id="match-setup" class="setup-form" novalidate>
        <div class="setup-heading">
          <div><h2>Your table</h2>${draftRestored?'<p id="draft-restored" role="status">Setup restored</p>':''}</div>
          <div id="seat-map" aria-hidden="true">${setupSeatMap()}</div>
        </div>
        ${message?`<p role="alert">${safe(message)}</p>`:''}
        ${gameRulesHTML(setupRules,'local-rules')}
        <div class="setup-players">
          <label class="players-label" for="mp-count">Players</label>
          ${playerCount('mp',setupCount)}
        </div>
        <label class="shuffle-choice"><input type="checkbox" id="shuffle-seats" ${shuffleSeats?'checked':''}>Shuffle seats</label>
        <p id="seat-hint">${seatHint()}</p>
        <div class="setup-names" id="setup-names">${setupSeats()}</div>
        <div id="seat-update" role="status"></div>
        <small id="name-error" role="alert"></small>
        <details id="setup-options" class="setup-options">
          <summary><span>Private cards &amp; help<small id="setup-privacy">${setupPrivacy()}</small></span></summary>
          <label for="mp-reveal">View your cards</label>
          <select id="mp-reveal"><option value="hold" ${setupReveal==='hold'?'selected':''}>Hold to peek</option><option value="tap" ${setupReveal==='tap'?'selected':''}>Tap to reveal, then hide</option></select>
          <label for="mp-guidance">Hand guidance for everyone</label>
          <select id="mp-guidance"><option value="on" ${setupGuidance?'selected':''}>On — hands and draws</option><option value="off" ${setupGuidance?'':'selected'}>Off — cards only</option></select>
          <label for="mp-assistance">Beginner assistance</label>
          <select id="mp-assistance"><option value="on" ${setupAssistance?'selected':''}>On — explain turns and positions</option><option value="off" ${setupAssistance?'':'selected'}>Off — fewer hints</option></select>
          <p>Hide your cards before passing the phone.</p>
        </details>
        <span id="draft-status" role="status"></span><div class="setup-start"><button class="primary" type="submit">Start game</button></div><button type="button" id="reset-setup" class="reset-setup">Reset setup</button>
      </form>`;
  }
  function resetSetup(){
    clearDraft();renderApp();
    $('mp-name-0').focus();
  }
  $('reset-confirm').onclick=()=>{$('reset-draft').close();resetSetup();};
  $('reset-cancel').onclick=()=>$('reset-draft').close();
  function wireSetup(){
    $('reset-setup').onclick=()=>draftActive?$('reset-draft').showModal():resetSetup();
    wireGameRules('local-rules',setupRules,value=>{setupRules=value;saveDraft();});
    const form=$('match-setup');
    const seat=i=>$('mp-name-'+i);
    const capture=()=>{
      for(let i=0;i<setupCount;i++)setupNames[i]=seat(i).value;
      setupReveal=$('mp-reveal').value;
      setupAssistance=$('mp-assistance').value!=='off';
      setupGuidance=$('mp-guidance').value==='on';
      $('setup-privacy').textContent=setupPrivacy();saveDraft();
    };
    const clearError=()=>{
      $('name-error').textContent='';
      for(let i=0;i<setupCount;i++)seat(i).removeAttribute?.('aria-invalid');
    };
    const moveSeat=(from,to)=>{
      if(shuffleSeats||from===to||to<0||to>=setupCount)return;
      capture();
      const [name]=setupNames.splice(from,1);
      setupNames.splice(to,0,name);
      generatedNames.splice(to,0,generatedNames.splice(from,1)[0]);
      for(let i=0;i<setupCount;i++)seat(i).value=setupNames[i];
      clearError();saveDraft();
      $('seat-update').textContent=`${name||'Player'} moved to Seat ${to+1}.`;
      return true;
    };
    const refreshSeats=()=>{
      saveDraft();
      $('seat-map').innerHTML=setupSeatMap();
      $('seat-hint').textContent=seatHint();
      $('setup-names').after?.($('name-error'));
      $('setup-names').innerHTML=setupSeats();
      clearError();
    };
    $('shuffle-seats').onchange=e=>{
      cancelDrag();capture();shuffleSeats=e.target.checked;refreshSeats();
    };
    wireCount('mp',setupCount,size=>{
      cancelDrag();capture();setupCount=size;refreshSeats();
    });
    $('setup-options').addEventListener('focusin',({target})=>{
      if(target.getBoundingClientRect().bottom>form.querySelector('.setup-start').getBoundingClientRect().top)
        target.scrollIntoView({block:'center',behavior:'instant'});
    });
    $('mp-reveal').onchange=$('mp-guidance').onchange=$('mp-assistance').onchange=capture;
    $('setup-names').oninput=event=>{
      if(event?.target)generatedNames[Number(event.target.id.slice('mp-name-'.length))]=false;
      capture();clearError();
      if(shuffleSeats)for(let i=0;i<setupCount;i++)$('entry-'+i).hidden=!sameEntry(i);
    };
    const highlightSeat=index=>{
      $('seat-map').querySelectorAll('[data-map-seat]').forEach(node=>{
        node.classList.toggle('editing',Number(node.dataset.mapSeat)===index);
      });
    };
    // Keep the numbered slots fixed. Only the player fields move until drop.
    const list=$('setup-names');
    let drag=null;
    function finishDrag(commit){
      if(!drag)return;
      const {from,to,rows,players,pointer,frame}=drag;
      if(frame)cancelAnimationFrame(frame);
      const offset=players[from].getBoundingClientRect().top-rows[to].getBoundingClientRect().top;
      drag=null;
      rows[to].classList.remove('drag-target');
      players[from].classList.remove('lifted');
      for(const player of players)player.style.removeProperty('transform');
      if(list.hasPointerCapture(pointer))list.releasePointerCapture(pointer);
      window.removeEventListener('keydown',cancelKey);
      window.removeEventListener('blur',cancelDrag);
      highlightSeat(-1);
      if(!commit)return;
      moveSeat(from,to);
      if(offset&&!Preferences.reduced()){
        players[to].animate([{transform:`translateY(${offset}px)`},{transform:'none'}],{duration:120,easing:'ease-out'});
      }
    }
    function cancelDrag(){finishDrag(false);}
    function cancelKey(e){if(e.key==='Escape')cancelDrag();}
    function previewMove(y){
      const {rows,players,from,grabOffset}=drag;
      const tops=rows.map(row=>row.getBoundingClientRect().top);
      const top=Math.max(tops[0],Math.min(tops.at(-1),y-grabOffset));
      players[from].style.transform=`translateY(${top-tops[from]}px)`;
      const to=tops.reduce((best,pos,i)=>Math.abs(pos-top)<Math.abs(tops[best]-top)?i:best,0);
      if(to===drag.to)return;
      rows[drag.to].classList.remove('drag-target');
      drag.to=to;rows[to].classList.add('drag-target');
      players.forEach((player,i)=>{
        if(i===from)return;
        const slot=i>from&&i<=to?i-1:i<from&&i>=to?i+1:i;
        player.style.transform=`translateY(${tops[slot]-tops[i]}px)`;
      });
      highlightSeat(to);
    }
    list.onpointerdown=e=>{
      const handle=e.target.closest('[data-drag-seat]');
      if(!handle||shuffleSeats||drag||!e.isPrimary||e.button!==0)return;
      e.preventDefault();document.activeElement?.blur();
      const from=Number(handle.dataset.dragSeat),rows=[...list.querySelectorAll('.setup-row')];
      const players=rows.map(row=>row.querySelector('.seat-player'));
      const grabOffset=e.clientY-rows[from].getBoundingClientRect().top;
      drag={from,to:from,rows,players,grabOffset,pointer:e.pointerId};
      for(const player of players)for(const animation of player.getAnimations())animation.cancel();
      players[from].classList.add('lifted');
      list.setPointerCapture(e.pointerId);rows[from].classList.add('drag-target');highlightSeat(from);
      window.addEventListener('keydown',cancelKey);
      window.addEventListener('blur',cancelDrag);
    };
    function scrollDrag(){
      if(!list.isConnected){cancelDrag();return;}
      const {y,to,rows}=drag;
      const bottom=Math.min(innerHeight,form.querySelector('.setup-start').getBoundingClientRect().top);
      const step=y<48&&to>0?-10:y>bottom-44&&to<rows.length-1?10:0;
      drag.frame=null;
      if(!step)return;
      const previous=window.scrollY;
      window.scrollBy(0,step);
      if(previous===window.scrollY)return;
      previewMove(y);
      drag.frame=requestAnimationFrame(scrollDrag);
    }
    list.onpointermove=e=>{
      if(e.pointerId!==drag?.pointer)return;
      drag.y=e.clientY;
      previewMove(drag.y);
      if(!drag.frame)drag.frame=requestAnimationFrame(scrollDrag);
    };
    list.onpointerup=e=>{if(e.pointerId===drag?.pointer){previewMove(e.clientY);finishDrag(true);}};
    list.onpointercancel=list.onlostpointercapture=e=>{if(e.pointerId===drag?.pointer)cancelDrag();};
    list.addEventListener('focusin',event=>{
      const input=event.target,index=Number(input.id.slice('mp-name-'.length));
      if(input.tagName!=='INPUT'){highlightSeat(Number(input.dataset.dragSeat));return;}
      if(!shuffleSeats)highlightSeat(index);
      if(generatedNames[index])input.select();
    });
    list.addEventListener('focusout',()=>highlightSeat(-1));
    $('setup-names').onclick=event=>{
      const input=event.target;
      if(input.tagName==='INPUT'&&generatedNames[Number(input.id.slice('mp-name-'.length))])input.select();
    };
    list.onkeydown=event=>{
      if(event.target.dataset.dragSeat!==undefined){
        const from=Number(event.target.dataset.dragSeat);
        const to={ArrowUp:from-1,ArrowDown:from+1,Home:0,End:setupCount-1}[event.key];
        if(!drag&&Number.isInteger(to)){
          event.preventDefault();
          if(moveSeat(from,to)){
            const handle=list.querySelectorAll('[data-drag-seat]')[to];
            handle.focus({preventScroll:true});
            handle.scrollIntoView({block:'nearest'});
          }
        }
        return;
      }
      if(event.target.tagName!=='INPUT'||event.key!=='Enter'||event.isComposing)return;
      event.preventDefault();
      const next=Number(event.target.id.slice('mp-name-'.length))+1;
      if(next<setupCount)seat(next).focus();
      else event.target.blur();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      capture();
      const missing=setupNames.slice(0,setupCount).findIndex(name=>!name.trim());
      if(missing!==-1){
        seat(missing).parentElement?.append($('name-error'));
        $('name-error').textContent=`Enter a name for ${shuffleSeats?'player':'seat'} ${missing+1}.`;
        seat(missing).setAttribute('aria-invalid','true');
        seat(missing).focus();
        seat(missing).parentElement?.scrollIntoView({block:'center'});
        return;
      }
      let replace=!!saved;
      try{
        if(saved){
          const previous=Match.view(Match.restore(saved));
          replace=!previous.settled||previous.canDealNextHand;
        }
      }catch{} // Ask before replacing a damaged save too.
      if(replace)$('replace-game').showModal();
      else beginGame();
    };
  }
  function guidanceHTML(g,showDraws,drawHeading='You could make'){
    const cardsHTML=cards=>`<div class="guide-cards">${cards.map(c=>`<div class="guide-card">${card(c.card,c.defining?'defining':'')}<small class="guide-source">${safe(c.source)}</small><small>${safe(c.role)}</small></div>`).join('')}</div>`;
    let html=`<section class="hand-guidance" aria-label="Hand guidance"><h3>You have · ${safe(g.category)}</h3><p>${safe(g.description)}</p>${g.cards.length?'<small>Best five</small>'+cardsHTML(g.cards):''}${g.boardOnly?'<p>Your best hand is on the board; your hole cards do not improve it.</p>':''}`;
    if(showDraws){
      html+='<h4>'+safe(drawHeading)+'</h4>';
      if(!g.draws.length)html+='<p>No one-card straight or flush draw.</p>';
      for(const draw of g.draws){
        const paths=draw.title==='Open-ended straight draw'?draw.patterns.slice(0,1):draw.patterns;
        html+=`<div class="draw-guide"><strong>${safe(draw.title)}</strong><p>${safe(draw.description)}</p>${paths.map(p=>cardsHTML(p.cards)+(draw.title==='Double-gutshot straight draw'?`<span class="guide-missing">This pattern needs a ${safe(rankNames[p.missing]||p.missing)}.</span>`:'')).join('')}</div>`;
      }
      if(g.draws.length)html+='<p class="subtle">Missing cards may be taken. Completing a draw doesn’t guarantee a win.</p>';
    }
    return html+'</section>';
  }
  // Compare only the hands allowed to win this particular share.
  function closestOpponent(v,pot,j){
    const [winner]=pot.shares[j].winners;
    return pot.eligible.filter(i=>i!==winner).map(i=>v.seats[i])
      .sort((a,b)=>b.rankings[j].score-a.rankings[j].score)[0];
  }
  function decidingRank(v,j,winner){
    if(!v.showdown)return '';
    const ranks=new Set();
    for(const pot of v.pots){
      const share=pot.shares[j];
      if(!share.amount||share.winners.length!==1||share.winners[0]!==winner)continue;
      const best=v.seats[winner].rankings[j],other=closestOpponent(v,pot,j)?.rankings[j];
      if(other?.category!==best.category)continue;
      const value=best.tieBreak.find((rank,k)=>rank!==other.tieBreak[k]);
      if(value)ranks.add('23456789TJQKA'[value-2]);
    }
    return [...ranks].join('');
  }
  function winningReason(v,pot,j){
    const {winners,amount}=pot.shares[j];
    if(!amount)return 'No chips were assigned to this board.';
    const first=v.seats[winners[0]],best=first.rankings[j];
    if(winners.length>1){
      return Poker.rank(v.boards[j]).score===best.score?
        'Tie. The best five cards are on the board.':'Tie. The winning hands have the same five ranks, including any kickers.';
    }
    const other=closestOpponent(v,pot,j);
    if(!other)return first.name+' was the only player eligible for this pot.';
    const second=other.rankings[j];
    if(best.category!==second.category)return `${first.name}’s ${best.category.toLowerCase()} beat ${other.name}’s ${second.category.toLowerCase()}.`;
    const index=best.tieBreak.findIndex((n,i)=>n!==second.tieBreak[i]);
    const rank=n=>['two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace'][n-2];
    const high=rank(best.tieBreak[index]),low=rank(second.tieBreak[index]);
    const group={'One pair':['pair'],'Two pair':['pair','pair'],'Three of a kind':['three'],'Four of a kind':['four'],'Full house':['three','pair']}[best.category];
    const plural=word=>word+(word==='six'?'es':'s');
    if(group?.[index])return `${first.name}’s ${group[index]==='pair'?'pair of':group[index]} ${plural(high)} beat ${other.name}’s ${plural(low)}.`;
    if(best.category.includes('Straight'))return `${first.name}’s ${high}-high ${best.category.toLowerCase()} beat ${other.name}’s ${low}-high hand.`;
    return `${first.name}’s ${high}${group?' kicker':''} beat ${other.name}’s ${low}.`;
  }
  const simpleShowdown=v=>v.showdown&&v.pots.length===1&&v.boards.length===1;
  const reasonLine=v=>simpleShowdown(v)?`<p class="win-reason">${safe(winningReason(v,v.pots[0],0))}</p>`:'';
  function compactRuns(v){
    if(!v.showdown||simpleShowdown(v))return '';
    if(v.boards.length===1)return `<p>${v.pots.length} pots · See Review hand for each result.</p>`;
    return v.boardResults.map((pots,j)=>{
      const winners=[...new Set(pots.flatMap(p=>p.amount?p.winners:[]))];
      const names=winners.map(i=>safe(v.seats[i].name)).join(' &amp; ');
      return `<div class="run-summary"><b>Board ${'ABC'[j]}</b><span>${names||'No chips'}</span></div>`;
    }).join('');
  }
  function handRecap(v){
    const rows=v.seats.map((p,i)=>{
      if(!p.seated)return '';
      const stack=p.stack+(v.withdrawals.find(e=>e.player===i)?.amount??0);
      const change=p.award-p.contribution;
      return `<tr><th scope="row">${i+1} · ${safe(p.rawName??p.name)}</th><td>${stack}</td><td>${change>0?'+':change<0?'−':''}${Math.abs(change)}</td></tr>`;
    }).join('');
    const dealer=v.nextDealer;
    const changes=[
      ...v.withdrawals.map(e=>v.seats[e.player].name+' left with '+chipCount(e.amount)),
      ...v.additions.map(i=>v.seats[i].name+' · +'+chipCount(v.config.startingStack)+' next hand'),
      ...v.entrants.map(name=>name+' joins with '+chipCount(v.config.startingStack)+' next hand')
    ];
    return `<section class="hand-recap"><h3>Hand recap</h3>
      <table><thead><tr><th>Seat</th><th>Chips</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table>
      ${dealer?`<p>Next dealer · ${dealer.name?safe(dealer.name)+' · ':''}Seat ${dealer.seat}${dealer.name?'':' (empty)'}</p>`:''}
      ${changes.length?'<h4>Table changes</h4>'+changes.map(line=>'<p>'+safe(line)+'</p>').join(''):''}</section>`;
  }
  function resultsView(v){
    let html=`<div class="result-heading"><h2 id="hand-result-title" tabindex="-1">${v.winner===null?'Hand complete':safe(v.seats[v.winner].name)+' wins the game'}</h2>${v.canDealNextHand?'<button class="primary" data-command="nextHand">Next hand</button>':v.waitingForPlayers?'<button class="primary" id="manage-table">Manage table</button>':'<button class="primary" id="restart-game">Restart</button>'}</div>`;
    if(!v.showdown)html+=`<p>${safe(v.seats.find(p=>!p.folded).name)} wins. Everyone else folded; hole cards stay private.</p>`;
    const review=handReview(v.seats,v.pots,v.boards);
    if(v.showdown&&!simpleShowdown(v)){
      review.breakdown.forEach((item,k)=>{
        item.reasons=v.pots[k].shares.map((_,j)=>winningReason(v,v.pots[k],j));
      });
    }
    html+=reasonLine(v)+handRecap(v)+reviewHeader(review);
    for(const i of review.order){
      const p=v.seats[i];
      const outcome=p.folded?'Folded':p.award?'Won '+chipCount(p.award):'No pot won';
      const label=`<strong>${safe(p.name)}</strong><span class="result-outcome">${outcome}${reviewNet(p)}</span>`;
      if(!p.rankings||p.folded){
        html+='<div class="review-closed">'+label+'</div>';
        continue;
      }
      const hands=p.rankings.map((rank,j)=>{
        const body=review.won(i,j)?winningCards(p.cards,v.boards[j],`mp-${v.hand}-${i}-${j}`,decidingRank(v,j,i)):
          p.guidance?guidanceHTML(p.guidance[j],false):'<div class="best-cards">'+rank.cards.map(c=>card(c,'small-card')).join('')+'</div>';
        return reviewBoard((v.boards.length>1?'Board '+'ABC'[j]+' · ':'')+rank.category,body,v.boards.length>1,review.firstWin(i)===j);
      }).join('');
      html+=`<details class="player-result"${review.leader===i?' open':''}><summary>${label}</summary><div class="hole-cards">${p.cards.map(c=>card(c,'small-card')).join('')}</div><div class="hand-summary">${simpleShowdown(v)?'':`<p class="subtle">Received ${chipLabel(p.award)} · Contributed ${chipLabel(p.contribution)}</p>`}${hands}</div></details>`;
    }
    if(v.waitingForPlayers)html+='<p class="subtle">Add chips or a player to deal again.</p><button id="restart-game">Restart</button>';
    return html;
  }
  function explain(title,terms){
    peek(false);
    $('help-title').textContent=title;
    $('help-terms').innerHTML=terms.map(([term,meaning])=>
      `<dt>${safe(term)}</dt><dd>${safe(meaning)}</dd>`).join('');
    $('table-help').showModal();
  }
  function positionLabel(p,v){
    const label=safe(p.position);
    const interactive=v.assistance&&p.seated&&!p.folded&&v.phase!=='dealing';
    return `<small class="seat-position">${interactive?`<button class="position-help" data-position="${label}" aria-label="Explain ${label}" aria-haspopup="dialog">${label}</button>`:label}</small>`;
  }
  function explainPosition(position,v){
    const terms={
      BTN:['Dealer button','This marker sets the order of play. After the flop, action starts to its left.'],
      SB:['Small blind',`An automatic opening bet of ${chipCount(v.smallBlind)}, or whatever this player has left.`],
      BB:['Big blind',`An automatic opening bet of ${chipCount(v.bigBlind)}, or whatever this player has left. Action starts to its left before the flop.`],
      UTG:['Under the gun','First to act before the flop.'],
      CO:['Cutoff','The seat immediately before the dealer button.'],
      HJ:['Hijack','Two seats before the dealer button.'],
      LJ:['Lojack','Three seats before the dealer button.']
    };
    explain(position,position.split(' / ').map(key=>terms[key]||
      ['Under the gun + '+key.slice(4),'The '+['','second','third','fourth'][Number(key.slice(4))]+' position to act before the flop.']));
  }
  function explainActions(v){
    const p=v.seats[v.actor],l=v.legal;
    const terms=[['Fold','Give up this hand. Your chips already in the pot stay there.']];
    if(!l.owed)terms.push(['Check','Stay in the hand without adding chips.']);
    else if(l.call===p.stack)terms.push(['Call all-in','Put in your last '+chipCount(p.stack)+'. You can still win the pots you paid into.']);
    else terms.push(['Call '+chipLabel(l.call),`Add ${chipCount(l.call)} to match the bet of ${p.paid+l.call}.`]);
    if(l.canRaise){
      const target=Number($('mp-amount').value);
      const title=(p.paid+l.owed?'Raise to ':'Bet ')+chipLabel(target);
      if(target===l.max)terms.push(['All-in',`Add your last ${chipCount(p.stack)}. You stay in but can’t bet again this hand.`]);
      else terms.push([title,`Add ${chipCount(target-p.paid)} for a total of ${target} this round. Move the slider to change the amount.`]);
    }
    explain('Your choices',terms);
  }
  function runOption(amounts){
    const count=amounts.length;
    const split=count===1?chipCount(amounts[0]):amounts.every(n=>n===amounts[0])?
      amounts[0]+' each':amounts.join(' · ');
    return `<button data-vote="${count}">${count} run${count===1?'':'s'}<small>${split}</small></button>`;
  }
  function turnHTML(v){
    if(v.phase==='paused')return '<div class="handoff"><h2>Game paused</h2><p>Cards are concealed. Tournament time is stopped.</p><button class="primary" data-command="resume">Resume game</button></div>';
    if(v.phase==='handoff')return `<div class="handoff"><div class="private-symbol" aria-hidden="true">${[...'chsd'].map(s=>`<span data-suit="${s}">${suitMark(s)}</span>`).join('')}</div><h2>Pass to ${safe(v.seats[v.actor].name)}</h2><p class="subtle">${v.voting?'Choose 1, 2, or 3 runs.<br>':''}${v.publicCards?'Hole cards are public. Guidance stays private.':v.reveal==='hold'?'Cards stay hidden until you peek.':'Tap Reveal cards on your turn.'}</p><button class="primary" data-command="ready">I'm ready</button></div>`;
    if(v.phase==='result')return resultsView(v);
    if(v.phase==='showdown')return '<div class="handoff"><h2>Ready for showdown</h2><p class="subtle">Reveal the remaining hands. The best five cards win.</p><button class="primary" data-command="showdown">Showdown</button></div>';
    if(v.phase==='dealing')return `<div id="deal-progress" role="status">${v.remaining===52?'Shuffling…':v.stage==='dealing'?'Dealing hole cards…':'Dealing the board…'}</div>`;
    if(v.phase==='public'){
      if(!v.nextStreet&&v.actor!==null)return `<div class="handoff named-ready"><h2>Pass to ${safe(v.seats[v.actor].name)}</h2>${v.assistance&&v.stage==='preflop'&&v.hand===1?'<p class="subtle">Everyone has two private cards. Only peek on your turn.</p>':''}<button class="primary" data-command="ready">I’m ${safe(v.seats[v.actor].name)} · Ready</button></div>`;
      const board=v.boards.length>1?' · Board '+'ABC'[match.game.board]:'';
      const street={flop:'The flop adds three shared cards.',turn:'The turn adds one shared card.',river:'The river adds the last shared card.'}[v.nextStreet];
      const prompt=street&&!v.assistance?(v.publicCards?'No more betting.':'Betting round complete.'):street?street+' '+(v.publicCards?'No more betting.':v.nextStreet==='river'?'One betting round remains.':'Then betting starts again.'):'Continue when everyone is ready.';
      return `<div class="handoff"><h2>${v.nextStreet?'Ready for the '+v.nextStreet+'?':'Ready to deal'}</h2><p class="subtle">${prompt}</p><button class="primary" data-command="continue">${v.nextStreet?'Deal '+v.nextStreet+board:'Continue deal'}</button></div>`;
    }
    const p=v.seats[v.actor],l=v.legal;
    const detailsButton=v.guidance?`<button id="details-toggle" class="details-toggle" aria-expanded="${detailsOpen}" aria-controls="hand-details">Hand details</button>`:'';
    const postflop=v.boards[0].length>=3;
    const details=v.guidance?`<div id="hand-details" class="${postflop?'postflop':'preflop'}" hidden>
      <div id="guidance-hint" class="subtle"></div>
      <div id="private-guidance" hidden></div>
    </div>`:'';
    const turnTools=`<div class="turn-details">
      <div class="turn-tools">${detailsButton}<button data-command="hide">Hide turn</button></div>
      ${details}
    </div>`;
    let html=`<div class="private-heading"><h2 id="turn-title" tabindex="-1"><span class="turn-label">${v.voting?'Runout vote':'Your turn'}</span>${safe(p.name)}</h2><div class="turn-links">${v.assistance&&!v.voting&&screen==='game'?`<button id="action-help" aria-label="Explain actions" aria-haspopup="dialog">${uiIcon('help')}</button>`:''}<button id="view-table">View table</button></div></div>${!v.voting?`<p class="turn-context">${safe(turnContext(v.history,v.stage,i=>v.seats[i].name,l,v.assistance,v.actor))}</p><p class="turn-amount"><strong>${!l.owed?'Check to stay in for free':l.call===p.stack?callCost(l):p.paid?`You’ve put in ${chipLabel(p.paid)}. Add ${chipLabel(l.call)} to match ${chipLabel(p.paid+l.call)}.`:'Call '+chipLabel(l.call)+' to match the bet'}</strong><span>${chipCount(p.stack)} left${l.owed&&l.call===p.stack?' · Calling uses all your chips':''}</span></p>`:''}<div class="private-strip"><div id="private-cards" class="private-cards">${p.cards.map(c=>c?card(c):back()).join('')}</div><button id="peek-button" class="peek-control" aria-pressed="false" ${v.publicCards&&!v.guidance?'disabled':''}>${v.publicCards?(v.guidance?(v.reveal==='tap'?'Show guidance':'Hold for guidance'):'Cards are public'):(v.reveal==='tap'?'Reveal cards':'Hold to peek')}</button></div>`;
    html+=turnTools;
    if(v.voting){
      const others=v.seats.filter((p,i)=>i!==v.actor&&p.publicCards&&!p.folded);
      return html+`<div class="vote-heading"><h3>How many runs?</h3><button id="view-hands">View hands (${others.length})</button></div>
      <p class="subtle vote-hint">Each run finishes the board again for a share of the pot. Lowest vote wins. One vote for 1 ends voting.</p>
      <div class="run-options">${v.runAmounts.map(runOption).join('')}</div>
      <section id="vote-hands" tabindex="-1" class="vote-hands" aria-label="Public hands"><h3>Other hands</h3>${others.map(p=>`<div><strong>${safe(p.name)}</strong><div class="hole-cards">${p.cards.map(c=>card(c)).join('')}</div></div>`).join('')}</section>`;
    }
    return html+`<div class="action-row betting-actions"><button data-bet="fold">Fold</button><button class="${l.owed&&l.call===p.stack?'confirm-all':'primary'}" data-bet="${l.owed?'call':'check'}">${callAction(l,p.stack)}</button></div><div class="raise-slider" ${l.canRaise?'':'hidden'}>${wagerRange('mp-amount',l,'raise-selection')}<button id="raise-action" data-bet="raise" ${l.canRaise?'':'disabled'}>Raise</button><p id="raise-selection" class="subtle"></p></div>`;
  }

  function boardVerdict(v,j){
    const pots=v.boardResults[j];if(!pots)return '';
    return `<div id="board-verdict-${j}" class="board-verdict" role="status">${pots.map(p=>`<div class="board-payout"><div>${pots.length>1?`<span class="payout-label">${p.pot?'Side pot '+p.pot:'Main pot'}</span>`:''}<strong>${p.winners.map(i=>safe(v.seats[i].name)).join(' &amp; ')}</strong> ${p.winners.length>1?'tie':'wins'}</div><span class="payout-amount">${p.amount} chips</span></div>`).join('')}${!v.settled?'<small>Paid after all boards finish.</small>':''}</div>`;
  }
  function drawHTML(v){
    const roles={'BTN':'Dealer','BTN / SB':'Dealer · Small blind','SB':'Small blind','BB':'Big blind'};
    const rows=v.seats.map((p,i)=>`<li>
      <span class="draw-number" aria-label="Seat ${i+1}">${i+1}</span>
      <span class="draw-name"><strong>${safe(p.rawName??p.name)}</strong>${p.rawName&&v.entryNumbers?`<small> · Player ${v.entryNumbers[i]}</small>`:''}</span>
      ${roles[p.position]?`<span class="draw-role">${roles[p.position]}</span>`:''}
    </li>`).join('');
    return `<div class="game-top screen-head">
      <button id="game-home" type="button" class="brand-small brand-home" aria-label="Pocket Poker · Save and leave">${brand()}</button>${gear()}
    </div>
    <div class="setup-heading"><h2>Your seats</h2><div id="seat-map" aria-hidden="true">${setupSeatMap(v.seats.length)}</div></div>
    <p class="subtle">${v.seats.length>5?'Scroll to see all '+v.seats.length+' seats. ':''}${v.seats.length===2?'Seat 1 is on the left.':'Seat 1 is at the bottom. Follow the numbers clockwise.'}${v.config.format==='tournament'?' The clock starts when you deal.':''}</p>
    <ol class="seat-draw" aria-label="Assigned seats">${rows}</ol>
    <div class="setup-start"><button class="primary" data-command="dealFirst">Deal first hand</button></div>`;
  }
  function gameHTML(v){
    if(v.phase==='seating')return drawHTML(v);
    if(v.remaining===52)boardsUI.reset();
    const boardIndex=v.phase==='dealing'?match.game.board:v.event?.board??0;
    boardsUI.follow(v.boards,boardIndex,v.phase==='dealing');
    const focused=['handoff','turn'].includes(v.phase)&&!viewingTable;
    const controls=`<section id="turn-surface" tabindex="-1" class="turn-box" aria-label="${v.phase==='result'?'Hand result':'Turn controls'}"><p id="turn-error" role="alert" ${message?'':'hidden'}>${safe(message)}</p>${viewingTable?'<button class="primary" id="return-turn">Return to your turn</button>':turnHTML(v)}</section>`;
    const visibleSeats=v.seats.map((p,i)=>p.seated?i:-1).filter(i=>i>=0);
    const history=`<section class="public-history" aria-label="Betting history"><h2>Betting history</h2>${v.historyRounds.map(round=>`<section class="history-round"><h3>${safe(round.label)}</h3>${round.actions.length?`<ol>${round.actions.map(e=>`<li>${safe(v.seats[e.player].name)}: ${safe(e.text)}</li>`).join('')}</ol>`:'<p>No betting</p>'}</section>`).join('')}</section>`;
    return `<div class="game-scroll" id="game-scroll" tabindex="0" aria-label="Table and betting history"><div class="game-top"><div><button id="game-home" type="button" class="brand-small brand-home" aria-label="Pocket Poker · Save and leave" ${v.phase==='dealing'?'disabled':''}>${brand()}</button></div>${gear()}</div><section id="mp-community" class="mp-board" aria-label="Community cards"><div class="pot-strip"><strong>${potLabel(v.pot,v.settled?v.seats.map(p=>p.award):null)}</strong>${communityMeta(v.boards,v.shared,v.settled?'complete':v.stage,v.hand,true,v.smallBlind+'/'+v.bigBlind,boardIndex)}</div><div class="community-runs"><p id="local-level" class="subtle" ${v.config.format==='tournament'?'':'hidden'}>${safe(tournamentTime(v.config,v.elapsed,match.chipSupply,v.bigBlind))}</p>${v.boards.map((board,j)=>boardLine('mp',j,board,v.shared,boardsUI.has(j),
        v.boards.length>1?boardSummary(v.boardResults[j],i=>v.seats[i].name):'',boardVerdict(v,j),v.boards.length===1)).join('')}</div></section>${!focused&&v.phase!=='result'?controls:''}<div id="shared-table" ${focused?'hidden':''}><section class="mp-oval seats-${visibleSeats.length} ${visibleSeats.length>6?'large-table':''}" aria-label="Clockwise seats"><div class="mp-center">${back('mp-deck')}<span id="mp-burn" class="burn-holder" aria-label="Burn pile">${v.burns}</span><p><span id="mp-remaining">${v.remaining}</span> in deck</p>${!v.seats[v.button].seated?'<p>Dealer button · empty seat</p>':''}</div>${v.seats.map((p,i)=>`<div ${p.seated?'':'hidden'} data-seat-index="${i}" class="mp-seat${v.settled?(p.award>0?' seat-winner':' seat-loser'):''} action-${p.actionColor} ${i===v.actor?'acting':''} ${p.folded&&p.seated?'folded':''} ${p.seated?'':'out'}" style="${p.seated?seatStyle(visibleSeats.indexOf(i),visibleSeats.length):''}" aria-label="Seat ${i+1}: ${safe(p.name)}">${p.folded&&p.seated?`<div class="fold-marker">${seatName(p.rawName??p.name,i,!!p.rawName)}<span>${p.stack} chips</span><span>Folded</span></div>`:''}${actingSeatOutline()}<span class="seat-turn">${i===v.actor&&!v.settled?(v.phase==='turn'?'Your turn':'Up next'):''}</span>${seatName(p.rawName??p.name,i,!!p.rawName)}${positionLabel(p,v)}${i===v.button?'<span class="dealer" aria-label="Dealer button">D</span>':''}<div class="chips">${p.stack} chips</div><div class="mini-holes ${p.publicCards?'public-holes':''}">${[0,1].map(j=>p.publicCards?card(p.cards[j],'',`mp-hole-${i}-${j}`):p.cards.length>j?back(`mp-hole-${i}-${j}`):card(null,'',`mp-hole-${i}-${j}`)).join('')}</div>${p.categories.map((category,j)=>category?`<small class="seat-rank">${v.boards.length>1?('ABC'[j]+': '):''}${safe(category)}</small>`:'').join('')}<small class="seat-note">${v.settled&&p.award>0?'Won '+p.award+' chips':p.folded?'Folded':p.seated&&!v.settled?seatNote(p):''}</small><span id="mp-equity-${i}" class="mp-equity"></span></div>`).join('')}</section><div class="game-status" role="status">${safe(message|| (v.publicCards?(v.settled?'Shared showdown results':'Hole cards are public. The hand finishes after the final river.'):v.phase==='turn'?'Your cards hide as soon as you finish your action.':v.phase==='handoff'?'Pass the phone with all cards hidden.':''))}</div>${v.publicCards?'<p class="subtle">Hand equity uses public cards only and compares one equal pot, not side-pot payouts. ≈ means estimated.</p>':''}${v.phase==='result'?controls:''}${history}</div></div>${focused?controls:''}`;
  }
  const boardSize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
    for(const {target} of entries){
      const board=target.parentElement;
      if(board?.isConnected)board.classList.toggle('scroll-runs',target.offsetHeight>window.innerHeight*.42);
    }
  });
  function renderApp(previous=null){
    if(screen==='tutorial')return;
    const openResults=[...app.querySelectorAll('#turn-surface details')].map(el=>el.open);
    const v=screen==='game'?tableView(match):null;
    app.className='pocket-app'+(v?.phase==='seating'?' seat-preview':v?' game-screen'+(v.phase!=='result'?' game-active':'')+(v.phase==='dealing'?' game-dealing':'')+(v.phase==='turn'?' private-turn':'')+(['handoff','turn'].includes(v.phase)&&!viewingTable?' turn-focused':'')+(v.phase==='handoff'?' turn-handoff':''):'');
    if(screen==='home'){
      releaseHome?.();
      const game=savedView();
      releaseHome=PocketHome.render(app,{game,warning:saveError,tutorial:Tutorial.offer(),gear:gear()});
    }
    else if(screen==='modes')app.innerHTML=studyHTML();
    else if(screen==='rankings')app.innerHTML=rankingsHTML();
    else if(screen==='notfound')app.innerHTML=`${header()}<h2>Page not found</h2><p>This address does not match a Pocket Poker screen.</p><button data-nav="home">Home</button>`;
    else if(screen==='setup')app.innerHTML=setupHTML();
    else if(screen==='equity')app.innerHTML=equityHTML();
    else if(screen==='game'){
      const v=tableView(match),celebrate=v.phase==='result'&&celebratedHand!==v.hand;
      if(v.phase==='result')celebratedHand=v.hand;
      app.innerHTML=gameHTML(v)+(celebrate?`<div class="hand-confetti" aria-hidden="true">${Array.from({length:v.winner===null?20:48},(_,i)=>`<i style="--x:${(i*37)%100}%;--drift:${(i%7-3)*30}px;--delay:${i%8*.06}s;--spin:${180+i*29}deg;--color:${['var(--gold)','var(--raise-fill)','var(--fold-fill)','var(--call-fill)'][i%4]}"></i>`).join('')}</div>`:'');
      const revealDelay=FX.reveal(previous,v);
      if(celebrate){
        const summary=winnerSummary({
          winners:v.seats.flatMap((p,i)=>p.award>0?[i]:[]),awards:v.seats.map(p=>p.award),contributions:v.seats.map(p=>p.contribution),stacks:v.seats.map(p=>p.stack),
          boards:v.boards.map((_,j)=>v.pots.flatMap(p=>p.shares[j]?.amount?p.shares[j].winners:[])),
          nameAt:i=>v.seats[i].name,handAt:(i,j)=>v.seats[i].rankings?.[j],deciding:simpleShowdown(v)?decidingRank(v,0,v.pots[0].shares[0].winners[0]):'',showdown:v.showdown,gameOver:v.winner!==null,summaryOnly:v.showdown&&!simpleShowdown(v)
        });
        $('winner-popup').className='winner-dialog'+(v.winner!==null?' game-winner':'');
        $('winner-continue').textContent=v.canDealNextHand?'Next hand':v.waitingForPlayers?'Manage table':'Restart';
        $('winner-title').textContent=summary.title;
        $('winner-summary').innerHTML=compactRuns(v)+summary.html+reasonLine(v);
        $('winner-summary').scrollTop=0;
        FX.winner($('winner-popup'),{mode:'mp',pots:v.pots,revealDelay,showdown:v.showdown});
      }
    }
    app.querySelectorAll('#turn-surface details').forEach((el,i)=>{if(i<openResults.length)el.open=openResults[i];});
    wireHistoryJump(app,app.querySelector('.public-history'));
    if(screen==='game'){
      $('game-home').onclick=saveAndLeave;
      if($('manage-table'))$('manage-table').onclick=openSettings;
      if($('restart-game'))$('restart-game').onclick=restartGame;
    }
    if(saveError&&screen!=='home')app.insertAdjacentHTML('afterbegin',`<div class="save-warning" role="alert">${safe(saveError)}</div>`);
    if(message&&screen!=='game'&&screen!=='setup')app.insertAdjacentHTML('beforeend',`<p role="alert">${safe(message)}</p>`);
    if($('settings-open'))$('settings-open').onclick=openSettings;
    app.querySelectorAll('[data-nav]').forEach(el=>el.onclick=()=>navigate(el.dataset.nav));
    if($('resume-game'))$('resume-game').onclick=()=>{try{match=Match.restore(saved);celebratedHand=match.phase==='result'?match.hand:0;navigate('game');}catch(e){message='This saved game is unreadable. You can start a new one to replace it.';renderApp();}};
    if(screen==='setup')wireSetup();
    if(screen==='equity')wireEquity();
    if(screen==='game'){
      wireBoardLines(app,'mp',boardsUI);
      app.querySelectorAll('[data-position]').forEach(el=>el.onclick=()=>explainPosition(el.dataset.position,tableView(match)));
      boardSize?.disconnect();
      const runs=app.querySelector('.community-runs');
      if(runs&&v.phase!=='dealing'&&!app.classList.contains('turn-focused'))boardSize?.observe(runs);
      if($('view-hands'))$('view-hands').onclick=()=>{
        peek(false);
        $('vote-hands').focus({preventScroll:true});
        $('vote-hands').scrollIntoView({block:'start'});
      };
      if($('action-help'))$('action-help').onclick=()=>explainActions(tableView(match));
      if($('view-table'))$('view-table').onclick=()=>{reviewedWager=$('mp-amount')?{actor:v.actor,amount:Number($('mp-amount').value)}:null;peek(false);viewingTable=true;renderApp();$('return-turn')?.focus({preventScroll:true});};
      if($('return-turn'))$('return-turn').onclick=returnToTurn;
      syncPublicEquity(tableView(match));
      app.querySelectorAll('[data-command]').forEach(el=>el.onclick=()=>{if(el.disabled)return;el.disabled=true;send({type:el.dataset.command,...(el.dataset.command==='nextHand'?{deck:shuffled()}:{})});});
      app.querySelectorAll('[data-vote]').forEach(el=>el.onclick=()=>send({type:'vote',count:Number(el.dataset.vote)}));
      app.querySelectorAll('[data-bet]').forEach(el=>el.onclick=()=>{
        if(el.disabled)return;
        const v=tableView(match),l=v.legal;let action=el.dataset.bet,amount;
        if(action==='raise')amount=Number($('mp-amount').value);
        if(action==='all'){action=l.max>v.seats[v.actor].paid+l.owed?'raise':'call';amount=l.max;}
        confirmBet({type:'bet',action,amount},el.dataset.bet);
      });
      if($('details-toggle'))$('details-toggle').onclick=()=>{
        detailsOpen=!detailsOpen;
        $('details-toggle').setAttribute('aria-expanded',String(detailsOpen));
        updateGuidance(tableView(match));
        // Move only on explicit expansion, never under a finger holding Peek.
        const surface=$('turn-surface'),actions=surface.querySelector('.betting-actions, .run-options');
        if(detailsOpen&&actions){
          const bounds=surface.getBoundingClientRect();
          const room=$('peek-button').getBoundingClientRect().top-bounds.top-4;
          const raise=$('raise-action');
          const full=raise&&!raise.disabled?raise.getBoundingClientRect().bottom-bounds.bottom+8:Infinity;
          const needed=full<=room?full:actions.getBoundingClientRect().bottom-bounds.bottom+8;
          const heading=$('turn-title').getBoundingClientRect().bottom-bounds.top;
          if(needed>0)surface.scrollTop+=Math.max(0,Math.min(room,Math.max(needed,heading)));
        }
      };
      wirePeek();
      if(detailsOpen&&$('private-guidance'))updateGuidance(v);
      if($('mp-amount')&&tableView(match).phase==='turn'&&!tableView(match).voting){wireWager($('mp-amount'),$('mp-amount-less'),$('mp-amount-more'),v.legal,updateRaise);}
    }
  }
  let publicWorker=null,publicJob=0,publicKey='',publicResults=[],publicSeats=[],publicError='';
  function stopPublicEquity(){publicJob++;publicWorker?.terminate();publicWorker=null;publicKey='';publicResults=[];publicError='';}
  function renderPublicEquity(v,error=''){
    publicSeats.forEach((seat,k)=>{
      const el=$('mp-equity-'+seat);if(!el)return;
      EquityBars.update(el,v.boards.map((_,j)=>{
        const r=publicResults[j],p=r?.players?.[k];
        return EquityBars.html(error||publicError?undefined:p?.equity,r&&!r.exact,v.boards.length>1?('ABC'[j]):'');
      }).join('')+(error||publicError?'<span>Equity unavailable</span>':''));
    });
  }
  function syncPublicEquity(v){
    if(!v.publicCards||v.phase==='dealing'||v.boards.some(b=>![0,3,4,5].includes(b.length))){stopPublicEquity();return;}
    const seats=v.seats.flatMap((p,i)=>p.publicCards&&!p.folded&&p.cards.length===2?[i]:[]);
    if(seats.length<2){stopPublicEquity();return;}
    // Hidden folded cards and burns are not public information in multiplayer.
    const visible={hands:seats.map(i=>v.seats[i].cards),boards:v.boards,folded:seats.map(()=>false),burns:[]};
    const key=JSON.stringify([seats,visible]);
    if(key===publicKey){renderPublicEquity(v);return;}
    stopPublicEquity();publicKey=key;publicSeats=seats;renderPublicEquity(v);
    const id=publicJob;
    const fail=()=>{if(id!==publicJob)return;publicWorker?.terminate();publicWorker=null;publicError='Equity unavailable';renderPublicEquity(v);};
    try{
    publicWorker=new Worker("/scripts/equity-worker.js");
      publicWorker.onmessage=({data})=>{
        if(id!==publicJob||data.id!==id||screen!=='game')return;
        if(data.error){fail();return;}
        publicResults[data.result.board]=data.result;renderPublicEquity(v);
        if(publicResults.filter(r=>r?.done).length===v.boards.length){publicWorker?.terminate();publicWorker=null;}
      };
      publicWorker.onerror=fail;publicWorker.postMessage({id,visible});
    }catch(e){fail();}
  }
  let leaveAction=null;
  let reviewedWager=null;
  function returnToTurn(){
    viewingTable=false;renderApp();
    const slider=$('mp-amount'),v=tableView(match);
    if(slider&&reviewedWager?.actor===v.actor&&v.legal?.canRaise){
      slider.value=String(Math.max(v.legal.min,Math.min(v.legal.max,reviewedWager.amount)));
      slider.oninput();
    }
    reviewedWager=null;
    $('turn-title')?.focus({preventScroll:true});
  }
  function guardNavigation(commit){
    if($('table-help').open){$('table-help').close();return;}
    // Follow the same dismissal paths as the dialogs' own safe buttons.
    if($('confirm-action').open){cancelBet();return;}
    if($('home-confirm').open){cancelLeave();return;}
    if($('settings-panel').open){closeSettings();return;}
    if($('equity-confirm').open){$('eq-remove-cancel').onclick();return;}
    if($('equity-picker').open){closeEquityPicker();return;}
    if($('sim-confirm').open){cancelSimConfirm();return;}
    if($('replace-game').open){$('replace-cancel').onclick();return;}
    if($('reset-draft').open){$('reset-cancel').onclick();return;}
    if($('winner-popup').open){$('winner-review').onclick();return;}
    if($('sim-winner').open){$('sim-winner-close').onclick();return;}
    if(screen==='game'&&viewingTable){returnToTurn();return;}
    if(screen==='game'&&match){conceal();leaveAction=commit;updateLeaveDialog();$('home-confirm').showModal();}
    else commit();
  }
  function saveAndLeave(){
    if(screen!=='game'||!match||match.phase==='dealing')return;
    closeSettings();
    viewingTable=false;
    navigate('home');
  }
  function updateLeaveDialog(){
    $('home-title').textContent=saveError?'Save failed':'Leave game?';
    $('home-description').textContent=saveError||'Your progress is saved on this device. Choose Continue game on Home to return.';
    $('home-save').textContent=saveError?'Retry save & leave':'Save & leave';
  }
  function cancelLeave(){leaveAction=null;$('home-confirm').close();}
  $('simulation-home').innerHTML=brand();
  $('simulation-settings').innerHTML=uiIcon('settings');
  $('simulation-menu').innerHTML=uiIcon('back')+'Back';
  $('home-cancel').onclick=cancelLeave;
  $('home-confirm').oncancel=cancelLeave;
  $('home-save').onclick=()=>{
    if(match){conceal();if(saveError){updateLeaveDialog();return;}}
    const commit=leaveAction;cancelLeave();if(commit)commit();
  };
  const eq={hands:[[null,null],[null,null]],names:Array.from({length:10},(_,i)=>'Player '+(i+1)),board:[],stage:0,status:'incomplete',result:null,progress:null,error:''};
  let eqWorker=null,eqJob=0,eqSlot=null,eqPending=null,eqLastPick=null;
  const eqDetails=new Set();
  const eqInput=()=>({hands:eq.hands.map(h=>[...h]),board:[...eq.board]});
  const eqValid=()=>{try{Equity.validate(eqInput());return true;}catch(e){return false;}};
  function stopEquity(){eqJob++;if(eqWorker){eqWorker.terminate();eqWorker=null;}if(eq.status==='running'){eq.status='cancelled';eq.result=null;eq.progress=null;}}
  function equityChanged(pick=null){eqLastPick=pick;stopEquity();eq.result=null;eq.progress=null;eq.error='';eq.status=eqValid()?'ready':'incomplete';renderApp();if(eq.status==='ready')calculateEquity();}
  function calculateEquity(){
    stopEquity();if(!eqValid())return;eq.status='running';eq.result=null;eq.progress=null;eq.error='';const id=eqJob;
      try{
    eqWorker=new Worker("/scripts/equity-worker.js");
      eqWorker.onmessage=({data})=>{
        if(id!==eqJob||data.id!==id||screen!=='equity'||eq.status!=='running')return;
        if(data.error){stopEquity();eq.status='error';eq.error=data.error;}
        else {eq.progress=data.result;eq.result=data.result.players?data.result:null;if(data.result.done){eq.status='complete';eqWorker.terminate();eqWorker=null;}}
        renderEquityResults();
      };
      eqWorker.onerror=()=>{if(id!==eqJob)return;stopEquity();eq.status='error';eq.error='Calculation could not finish. Please retry.';renderEquityResults();};
      eqWorker.postMessage({id,input:eqInput()});
    }catch(e){stopEquity();eq.status='error';eq.error='This browser could not start the calculator. Please retry or use a current browser.';}
    renderEquityResults();
  }
  function equityGuidance(h,i){
    const ready=h.every(Boolean)&&eq.board.every(Boolean);
    if(!ready)return '';
    const category=eq.stage>=3?Poker.rank([...h,...eq.board]).category:'';
    return `<details class="eq-guidance" data-eq-guidance="${i}" ${eqDetails.has(i)?'open':''}>
      <summary>Hand details<span class="eq-category">${safe(category)}</span></summary>
      ${guidanceHTML(Poker.guide(h,eq.board),eq.stage>0&&eq.stage<5)}
    </details>`;
  }
  function equityHTML(){
    const slot=(c,key)=>{
      const [group,i,j]=key.split(':');
      const label=group==='b'?'Board card '+(Number(i)+1):eq.names[i]+' card '+(Number(j)+1);
      return `<button class="eq-slot" data-eq-slot="${key}" aria-label="${safe(label)}: ${c?cardName(c):'Choose card'}">${c?card(c):'<span class="card empty" aria-hidden="true">+</span>'}</button>`;
    };
    const stages=[[0,'Preflop'],[3,'Flop'],[4,'Turn'],[5,'River']];
    return `${header()}<h2>Equity calculator</h2>
      <p class="subtle">Compare each hand’s share of the pot.</p>
      <div class="eq-controls">
        <label for="eq-count">Players</label>${playerCount('eq',eq.hands.length)}
        <button id="eq-reset" ${[...eq.hands.flat(),...eq.board].some(Boolean)?'':'disabled'}>Reset cards</button>
      </div>
      <section class="eq-board" aria-label="Equity community cards">
        <div class="eq-stages">${stages.map(([n,t])=>`<button data-eq-stage="${n}" aria-pressed="${eq.stage===n}">${t}</button>`).join('')}</div>
        ${eq.stage?`<div class="eq-board-cards">${eq.board.map((c,i)=>slot(c,'b:'+i)).join('')}</div>`:''}
        ${eqLastPick?`<div class="eq-last-pick" role="status">Last pick · ${eqLastPick}</div>`:''}
        <div id="eq-status" class="eq-status"></div>
      </section>
      <div class="eq-players">${eq.hands.map((h,i)=>`
        <section class="eq-player">
          <div class="eq-identity"><label for="eq-name-${i}" aria-label="Player ${i+1} name">P${i+1}</label>
            <input id="eq-name-${i}" data-eq-name="${i}" maxlength="20" autocomplete="off" value="${safe(eq.names[i])}">
          </div>
          <div class="eq-player-main">
            <div class="eq-hole-cards">${h.map((c,j)=>slot(c,'p:'+i+':'+j)).join('')}</div>
            <div id="eq-result-${i}" class="eq-percentages"></div>
          </div>${equityGuidance(h,i)}
        </section>`).join('')}
      </div>
      <section class="study-guide equity-notes"><h3>Reading the odds</h3><p>Equity includes your share of ties. Win counts hands you win alone. Tie counts hands you share.</p><p>Estimates can vary. Rounding can make the total slightly above or below 100%.</p></section>`;
  }
  function showMissingCards(){
    const slots=[...eq.board,...eq.hands.flat()];
    const missing=slots.filter(c=>!c).length;
    const status=$('eq-status');
    if(missing===slots.length){
      status.innerHTML='<p>Choose two cards per player'+(eq.stage?' and fill the board':'')+'.</p>';
      return;
    }
    const index=slots.indexOf(null)-eq.board.length;
    const seat=Math.floor(index/2),card=index%2;
    const key=index<0?'b:'+slots.indexOf(null):'p:'+seat+':'+card;
    const label=index<0?'Board, card '+(slots.indexOf(null)+1):'P'+(seat+1)+', card '+(card+1);
    status.innerHTML=`<button id="eq-missing">${missing} card${missing===1?'':'s'} left · ${label} →</button>`;
    $('eq-missing').onclick=()=>openEquityPicker(key);
  }
  function renderEquityResults(){
    if(screen!=='equity')return;
    const r=eq.progress;
    if(eq.status==='incomplete')showMissingCards();
    else if(eq.status==='running'&&$('eq-status').querySelector('#eq-cancel')){
      $('eq-progress-label').textContent=(eq.stage===0?'Sampling':'Calculating')+' '+(r?r.completed:0)+' / '+(r?r.total:eq.stage===0?20000:'…')+' boards';
      if(r){$('eq-progress-track').max=r.total;$('eq-progress-track').value=r.completed;}
    }else $('eq-status').innerHTML=eq.status==='running'?`<p id="eq-progress-label">${eq.stage===0?'Sampling':'Calculating'} ${r?r.completed:0} / ${r?r.total:eq.stage===0?20000:'…'} boards</p><progress id="eq-progress-track" aria-label="Calculation progress" ${r?`value="${r.completed}" max="${r.total}"`:''}></progress><button id="eq-cancel">Cancel</button>`:eq.status==='complete'?`<p role="status">${eq.result.exact?'Exact':'Estimated'} · ${eq.result.completed.toLocaleString()} ${eq.result.completed===1?'board':'boards'}</p>`:`<p role="status">${eq.status==='error'?safe(eq.error):'Calculation cancelled. Cards are kept.'}</p><button id="eq-retry">Calculate again</button>`;
    eq.hands.forEach((_,i)=>{
      const r=eq.result,p=r?.players[i],pct=n=>EquityBars.percent(n,r&&!r.exact);
      EquityBars.update($('eq-result-'+i),EquityBars.html(p?.equity,r&&!r.exact)+(p?`<span>Win ${pct(p.win)}</span><span>Tie ${pct(p.tie)}</span>${eq.stage===5&&p.equity>0?`<b class="eq-winner">${p.tie?'Tied winner':'Winner'}</b>`:''}`:'<span>Win —</span><span>Tie —</span>'));

    });
    if($('eq-cancel'))$('eq-cancel').onclick=()=>{stopEquity();renderEquityResults();};
    if($('eq-retry'))$('eq-retry').onclick=calculateEquity;
  }
  function openEquityPicker(key,lastCard){
    const picker=$('equity-picker'),advancing=picker.open;
    const scroll=advancing?picker.querySelector('.picker-cards')?.scrollTop:0;
    eqSlot=key;
    drawEquityPicker(lastCard);
    if(!advancing)picker.showModal();
    // Keep the same suit in reach while filling the next slot on a short phone.
    if(advancing){
      const list=picker.querySelector('.picker-cards');
      if(list)list.scrollTop=scroll;
      $('eq-picker-title').focus({preventScroll:true});
    }else{
      const chosen=picker.querySelector('[data-eq-card][aria-pressed=true]');
      (chosen||picker.querySelector('[data-eq-card]:not([disabled])'))?.focus();
    }
  }
  function closeEquityPicker(){
    const key=eqSlot;
    $('equity-picker').close();eqSlot=null;
    const slot=app.querySelector(`[data-eq-slot="${key}"]`);
    slot?.focus({preventScroll:true});
    revealEquityRow(slot);
  }
  function revealEquityRow(field){
    const row=field?.closest('.eq-player');
    if(!row)return;
    const top=row.getBoundingClientRect().top;
    const bottom=Math.max(field.getBoundingClientRect().bottom,row.querySelector('.eq-player-main').getBoundingClientRect().bottom);
    const board=app.querySelector('.eq-board').getBoundingClientRect();
    if(top<board.bottom+8||bottom>innerHeight-8)
      window.scrollBy({top:top-board.height-16,behavior:'instant'});
  }
  $('equity-picker').oncancel=e=>{e.preventDefault();closeEquityPicker();};
  function equityGroup(){const bits=eqSlot.split(':');return {cards:bits[0]==='b'?eq.board:eq.hands[Number(bits[1])],index:Number(bits.at(-1)),prefix:bits.slice(0,-1).join(':')};}
  function pickerCardName(c){
    const rank=({A:'Ace',K:'King',Q:'Queen',J:'Jack',T:'Ten',9:'Nine',8:'Eight',7:'Seven',6:'Six',5:'Five',4:'Four',3:'Three',2:'Two'})[c[0]];
    return rank+' of '+suitNames[c[1]];
  }
  function drawEquityPicker(lastCard){
    const g=equityGroup(),current=g.cards[g.index],board=eqSlot[0]==='b';
    const seat=Number(g.prefix.split(':')[1]);
    const ownerTag=board?'Board':'P'+(seat+1);
    const title=board?'Board':eq.names[seat]==='Player '+(seat+1)?eq.names[seat]:ownerTag+' · '+eq.names[seat];
    const owners=new Map();
    eq.hands.forEach((hand,i)=>hand.forEach(c=>{
      if(c)owners.set(c,{tag:'P'+(i+1),name:eq.names[i],kind:'hand'});
    }));
    eq.board.forEach(c=>{
      if(c)owners.set(c,{tag:'Board',name:'Community board',kind:'board'});
    });
    function choice(rank,suit){
      const c=rank+suit,owner=owners.get(c),selected=current===c;
      const label=pickerCardName(c)+(owner?', '+owner.name:'');
      const badge=owner?`<span class="picker-owner" data-owner="${owner.kind}">${owner.tag}</span>`:'';
      return `<button data-eq-card="${c}" ${owner&&!selected?'disabled':''} aria-label="${safe(label)}" aria-pressed="${selected}" data-suit="${suit}" title="${safe(label)}">
        <span>${rankNames[rank]||rank}${suitMark(suit)}</span>${badge}</button>`;
    }
    const preview=current||lastCard;
    const selection=preview?`<span class="picker-prefix">${current?'Selected':'Last pick'} · </span>${pickerCardName(preview)}`:'';
    $('equity-picker').innerHTML=`<div class="picker-heading"><span class="picker-preview" aria-hidden="true">${card(preview)}</span><div><h2 id="eq-picker-title" tabindex="-1" aria-describedby="eq-picked"><span>${safe(title)}</span>${current?'Change':'Choose'} card ${g.index+1}</h2><div id="eq-picked">${selection}</div></div><button id="eq-picker-close">Close</button></div>
      <div class="picker-cards">${[...'chsd'].map(s=>`<section>
        <h3><span data-suit="${s}" aria-hidden="true">${suitMark(s)}</span> ${suitNames[s]}</h3>
        <div class="eq-picker-suit">${[...'23456789TJQKA'].map(r=>choice(r,s)).join('')}</div>
      </section>`).join('')}</div>
      <div class="picker-footer"><div class="picker-key"><span data-owner="${board?'board':'hand'}">${ownerTag}</span> ${board?'Community cards':safe(eq.names[seat])}</div><button id="eq-picker-clear" ${current?'':'disabled'}>Clear card</button></div>`;
    $('equity-picker').querySelectorAll('[data-eq-card]').forEach(el=>el.onclick=()=>{
      const c=el.dataset.eqCard;
      if(owners.has(c)&&current!==c)return;
      g.cards[g.index]=c;
      equityChanged(ownerTag+' · '+pickerCardName(c));
      const next=g.cards.indexOf(null);
      if(next<0)closeEquityPicker();
      else openEquityPicker(g.prefix+':'+next,c);
    });
    $('eq-picker-clear').onclick=()=>{g.cards[g.index]=null;equityChanged();closeEquityPicker();};
    $('eq-picker-close').onclick=closeEquityPicker;
  }
  function requestEquityChange(change,hasCards,text){
    if(!hasCards){change();equityChanged();return true;}
    eqPending=change;$('eq-remove-text').textContent=text;$('equity-confirm').showModal();
    return false;
  }
  function wireEquity(){
    app.querySelector('.eq-players')?.addEventListener('focusin',({target})=>{
      if(target.matches(':focus-visible'))revealEquityRow(target);
    });
    app.querySelectorAll('[data-eq-guidance]').forEach(el=>el.ontoggle=()=>{const i=Number(el.dataset.eqGuidance);if(el.open)eqDetails.add(i);else eqDetails.delete(i);});
    app.querySelectorAll('[data-eq-slot]').forEach(el=>el.onclick=()=>openEquityPicker(el.dataset.eqSlot));
    app.querySelectorAll('[data-eq-name]').forEach(el=>{
      const i=Number(el.dataset.eqName),fallback='Player '+(i+1);
      el.onfocus=el.onclick=()=>{if(el.value===fallback)el.select();};
      el.onchange=()=>{
        eq.names[i]=el.value.trim().slice(0,20)||fallback;
        el.value=eq.names[i];
        eq.hands[i].forEach((c,j)=>app.querySelector(`[data-eq-slot="p:${i}:${j}"]`)?.setAttribute('aria-label',`${eq.names[i]} card ${j+1}: ${c?cardName(c):'Choose card'}`));
      };
    });
    app.querySelectorAll('[data-eq-stage]').forEach(el=>el.onclick=()=>{
      const stage=Number(el.dataset.eqStage);if(stage===eq.stage)return;
      requestEquityChange(()=>{eq.board=Array.from({length:stage},(_,i)=>eq.board[i]||null);eq.stage=stage;},eq.board.slice(stage).some(Boolean),'Cards after this stage will be cleared. Earlier board cards and player hands stay.');
    });
    wireCount('eq',eq.hands.length,n=>{
      return requestEquityChange(()=>{eq.hands=Array.from({length:n},(_,i)=>eq.hands[i]||[null,null]);},eq.hands.slice(n).flat().some(Boolean),'The last seats and their cards will be removed. The remaining hands and board stay.');
    });
    $('eq-reset').onclick=()=>requestEquityChange(()=>{eq.hands=eq.hands.map(()=>[null,null]);eq.board=eq.board.map(()=>null);},[...eq.hands.flat(),...eq.board].some(Boolean),'All hole and board cards will be cleared. Names, player count, and stage stay.');
    renderEquityResults();
  }
  $('eq-remove-confirm').onclick=()=>{const change=eqPending;eqPending=null;$('equity-confirm').close();if(change){change();equityChanged();}};
  $('eq-remove-cancel').onclick=()=>{eqPending=null;$('equity-confirm').close();};
  $('equity-confirm').oncancel=()=>{eqPending=null;};
  function updateRaise(){
    const v=tableView(match),l=v.legal,p=v.seats[v.actor],slider=$('mp-amount'),button=$('raise-action');
    if(!l.canRaise){$('raise-selection').textContent='Raising is unavailable. Use Call or Check above.';button.textContent='Raise unavailable';return;}
    const amount=Number(slider.value),all=amount===l.max;
    const text=all?`All-in ${chipLabel(p.stack)}`:`${p.paid+l.owed>0?'Raise to':'Bet'} ${chipLabel(amount)}`;
    button.dataset.bet=all?'all':'raise';button.textContent=text;
    const detail=`Pay ${chipCount(amount-p.paid)} now · ${amount} total this round${l.min===l.max?' · Only legal raise: All-in':''}`;
    $('raise-selection').innerHTML=`<strong>Add ${chipCount(amount-p.paid)}</strong>`;slider.setAttribute('aria-valuetext',detail);
  }
  function beginGame(){
    mpPrepared=false;FX.clear();
    try{
      const names=setupNames.slice(0,setupCount);
      const entryNumbers=shuffleSeats?shuffled(names.map((_,i)=>i+1)):undefined;
      match=Match.start(entryNumbers?entryNumbers.map(n=>names[n-1]):names,shuffled(),0,setupReveal,setupGuidance,setupRules,{previewSeats:shuffleSeats,entryNumbers,assistance:setupAssistance});
      celebratedHand=0;persist();
      if(!saveError)clearDraft();
      navigate('game');pump();
    }
    catch(err){message=err.message;renderApp();}
  }
  $('winner-review').onclick=()=>{
    $('winner-popup').close();
    $('game-scroll')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  };
  $('winner-continue').onclick=()=>{
    if(!match||!$('winner-popup').open||tableView(match).phase!=='result')return;
    const v=tableView(match);
    if(v.waitingForPlayers){$('winner-popup').close();openSettings();return;}
    if(!v.canDealNextHand){restartGame();return;}
    $('winner-popup').close();send({type:'nextHand',deck:shuffled()});
  };
  function restartGame(){
    if(screen!=='game'||!match)return;
    const v=tableView(match);
    if(v.phase!=='result'||v.canDealNextHand)return;
    const group=v.seats.filter((p,i)=>!v.vacant.includes(i)).map(p=>p.rawName??p.name).concat(v.entrants);
    shuffleSeats=false;
    setupCount=Math.max(2,group.length);
    setupNames.splice(0,setupNames.length,...group,...defaultNames.slice(group.length));
    setupNames.forEach((name,i)=>generatedNames[i]=defaultNames.includes(name));
    setupReveal=v.reveal;
    setupGuidance=v.guidance;setupAssistance=v.assistance;
    setupRules=Poker.configuration({...v.config,startingStack:Math.max(100,v.config.startingStack)});
    saveDraft();
    // The settled save remains available until Start game creates its replacement.
    $('winner-popup').close();
    match=null;
    router.go('setup',true);
  }
  $('replace-confirm').onclick=()=>{if(!$('replace-game').open)return;$('replace-game').close();beginGame();};
  $('replace-cancel').onclick=()=>$('replace-game').close();
  function cancelBet(){pendingBet=null;practiceAction=null;$('confirm-action').close();}
  function confirmBet(command,choice,state=match,accept=null){
    if(!accept)peek(false);
    try{
      const preview=Match.view(Match.command(state,command));
      const v=tableView(state),p=v.seats[v.actor],l=v.legal;
      const action=choice==='check'?'check without adding chips':choice==='all'?`go all-in with your remaining ${p.stack} ${p.stack===1?'chip':'chips'}`:choice==='fold'?'give up this hand':choice==='call'?`call ${l.call} ${l.call===1?'chip':'chips'}`:p.paid?`add ${chipCount(command.amount-p.paid)} for a total of ${command.amount} this round`:`${l.owed?'raise to':'bet'} ${chipCount(command.amount)}`;
      $('action-confirm').textContent=choice==='check'?'Check':choice==='fold'?'Fold hand':choice==='all'||choice==='call'&&l.call===p.stack?'Go all-in · '+chipLabel(p.stack)+' chips':choice==='call'?'Call '+chipLabel(l.call)+(l.call===1?' chip':' chips'):(l.owed||p.paid?'Raise to ':'Bet ')+chipLabel(command.amount)+' chips';
      $('action-title').textContent=choice==='check'?'Check turn?':choice==='fold'?'Fold hand?':choice==='all'||choice==='call'&&l.call===p.stack?'Commit all chips?':choice==='call'?'Call bet?':l.owed||p.paid?'Raise bet?':'Place bet?';
      const consequence=choice==='fold'?(!l.owed?'You can check for free. ':'')+(p.contribution?`${chipLabel(p.contribution)} ${p.contribution===1?'chip stays':'chips stay'} in the pot.`:'No chips added.'):
        preview.publicCards?'Betting ends. All remaining hands will be revealed.':
        preview.phase==='showdown'?'Cards stay hidden until Showdown.':'This ends your turn.';
      $('action-description').textContent=`${p.name} will ${action}. ${consequence}`;
      $('action-confirm').className=choice==='fold'?'danger':choice==='all'||choice==='call'&&l.call===p.stack?'confirm-all':choice==='call'?'confirm-call':choice==='check'?'primary':'confirm-raise';
      pendingBet=command;practiceAction=accept;$('confirm-action').showModal();
    }catch(e){if(accept)throw e;message=e.message;renderApp();}
  }
  $('action-cancel').onclick=cancelBet;
  $('confirm-action').oncancel=()=>{pendingBet=null;practiceAction=null;};
  $('action-confirm').onclick=()=>{const command=pendingBet,accept=practiceAction;cancelBet();if(command?.type==='removePlayer')closeSettings(false);if(command)(accept||send)(command);};
  function peek(show){
    if(screen!=='game'||tableView(match).phase!=='turn')return;
    match=Match.command(match,{type:'peek',show});const v=tableView(match);
    if(!$('private-cards')||viewingTable)return;
    $('private-cards').innerHTML=v.seats[v.actor].cards.map(c=>c?card(c):back()).join('');
    updateGuidance(v);
    $('peek-button').setAttribute('aria-pressed',String(show));
    if(v.reveal==='tap')$('peek-button').textContent=v.publicCards?(show?'Hide guidance':'Show guidance'):(show?'Hide cards':'Reveal cards');
  }
  function updateGuidance(v){
    const el=$('private-guidance');if(!el)return;
    const hint=$('guidance-hint');
    const guide=detailsOpen&&v.seats[v.actor]?.guidance?.[0];
    $('hand-details').hidden=!detailsOpen;
    hint.hidden=!detailsOpen||!!guide;
    const tap=v.reveal==='tap';
    hint.textContent=v.publicCards?(tap?'Tap Show guidance to see your hand details.':'Hold for guidance to see your hand details.'):
      tap?'Tap Reveal cards to see your hand.':'Hold Peek to see your hand.';
    if(!tap)hint.textContent+=' For more time, choose Tap to reveal in Settings.';
    el.hidden=!guide;
    const draws=tap?'Scroll for draws ↓':'Slide up on Peek for draws ↑';
    el.innerHTML=guide?guidanceHTML(guide,guide.draws.length>0,draws):'';
  }
  function wirePeek(view=()=>tableView(match),show=peek){
    const el=$('peek-button');if(!el)return;
    if(view().reveal==='tap'){
      el.onkeydown=e=>{if(e.repeat&&[' ','Enter'].includes(e.key))e.preventDefault();};
      el.onclick=()=>show(!view().peeking);return;}
    // Keep the pointer on Peek while the same finger reads a long hand.
    let held=null,lastY;
    function scrollGuide(delta){
      const panel=document.querySelector('#private-guidance .hand-guidance');
      if(panel)panel.scrollTop+=delta;
    }
    el.onpointerdown=e=>{
      if(e.button!==0||held!==null)return;
      e.preventDefault();held=e.pointerId;lastY=e.clientY;
      el.setPointerCapture(held);show(true);
    };
    el.onpointermove=e=>{
      if(e.pointerId!==held)return;
      scrollGuide((lastY-e.clientY)*2);lastY=e.clientY;
    };
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>{
      if(held===null)return;
      held=null;show(false);
    };
    el.onkeydown=e=>{
      if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)show(true);}
      if(['ArrowUp','ArrowDown'].includes(e.key)&&el.getAttribute('aria-pressed')==='true'){
        e.preventDefault();scrollGuide(e.key==='ArrowDown'?72:-72);
      }
    };
    el.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();show(false);}};
    el.onblur=()=>show(false);el.oncontextmenu=e=>e.preventDefault();
  }
  async function send(c){
    const before=tableView(match),from=viewingTable?FX.snapshot('mp',before.actor):null,total=before.actor===null?0:match.game.betting.total[before.actor];
    if(c.type==='nextHand'){mpPrepared=false;GameSound.stop();FX.clear();}
    try{
      tickLocal();
      const previousGame=match.game;
      match=Match.command(match,c);
      if(c.type==='bet'||c.type==='showdown'||c.type==='removePlayer')
        GameSound.transition(previousGame,match.game,{action:c.type==='bet'?c.action:null,tournament:match.config.format==='tournament'});
      viewingTable=false;detailsOpen=false;message='';persist();renderApp(before);$('turn-surface')?.focus({preventScroll:true});if(c.type==='bet'&&c.action==='fold')FX.fold('mp',before.actor);if(c.type==='bet'&&!tableView(match).settled)FX.contribution('mp',from,match.game.betting.total[before.actor]-total);if(c.type==='ready')$('turn-title')?.focus({preventScroll:true});if(c.type==='nextHand'){
      // Tournament ticks replace match state without interrupting the deal.
      const deal=pumpId;
      await FX.moveDealer(before.button,tableView(match).button);
      if(deal!==pumpId||document.hidden)return;
    }
    pump();}
    catch(e){peek(false);message=e.message;const status=$('turn-error');if(status){status.hidden=false;status.textContent=message;}}
  }
  let mpPrepared=false;
  const DEAL_TIMING={card:850,shuffle:600,shuffleCycles:2};
  // Storyboard: bring table into view, shuffle a new deck, then land one card before the next starts.
  async function animateMove(v){
    if(Preferences.reduced())return;
    const progress=$('deal-progress');
    if(progress&&v.event.kind==='hole'){
      const total=v.seats.filter(p=>p.seated).length*2;
      progress.textContent=`Dealing to ${v.seats[v.event.player].name} · ${52-v.remaining} of ${total}`;
    }
    const e=v.event,target=e.kind==='hole'?$(`mp-hole-${e.player}-${e.index}`):e.kind==='burn'?$('mp-burn'):$(`mp-board-${e.board}-${e.index}`),source=$('mp-deck');
    if(!target||!source)return;
    const a=source.getBoundingClientRect(),b=target.getBoundingClientRect(),box=document.createElement('div');box.innerHTML=e.card?card(e.card):back();
    const el=box.firstElementChild;el.classList.add('ghost','mp-flight');el.setAttribute('aria-hidden','true');
    Object.assign(el.style,{left:a.left+'px',top:a.top+'px',width:b.width+'px',height:b.height+'px'});document.body.append(el);
    flight=el.animate([{transform:'translate(0,0) rotate(-12deg)'},{transform:`translate(${b.left-a.left}px,${b.top-a.top}px) rotate(0deg)`}],{duration:DEAL_TIMING.card/Preferences.get().speed,easing:FX.dealEase,fill:'forwards'});
    try{await flight.finished;}catch(e){}finally{el.remove();flight=null;}
  }
  async function pump(){
    if(screen!=='game'||!match||tableView(match).phase!=='dealing')return;
    renderApp();
    const id=++pumpId;
    window.scrollTo({top:0,left:0,behavior:'instant'});
    if($('game-scroll'))$('game-scroll').scrollTop=0;
    if(tableView(match).remaining===52&&FX.enhanced&&!mpPrepared){mpPrepared=true;const ok=await FX.shuffle();if(!ok){conceal();return;}if(id!==pumpId||screen!=='game'||document.hidden)return;}
    if(tableView(match).remaining===52&&!FX.enhanced&&!Preferences.reduced()){
      flight=$('mp-deck').animate([{transform:'rotate(-12deg) translateX(-12px)'},{transform:'rotate(12deg) translateX(12px)'},{transform:'none'}],{duration:DEAL_TIMING.shuffle,iterations:DEAL_TIMING.shuffleCycles});
      try{await flight.finished;}catch(e){}finally{flight=null;}
    }
    const unlock=FX.lockDealing();try{while(id===pumpId&&screen==='game'&&!document.hidden&&tableView(match).phase==='dealing'){
      const previousGame=match.game;
      const packet=FX.fullFlop(previousGame);
      if(packet){
        for(let i=0;i<3;i++)match=Match.command(match,{type:'deal'});
        persist();
        await FX.flop('mp',match.game.log.slice(-3));
      }else{
        match=Match.command(match,{type:'deal'});persist();
        const event=match.game.log.at(-1);
        if(event.kind==='burn'&&event.stage==='flop')FX.stageFlop('mp',event.board);
        GameSound.deal(event,match.game.boards[event.board]?.length-1);
        await animateMove(tableView(match));
      }
      if(id!==pumpId)return;
      GameSound.transition(previousGame,match.game,{tournament:match.config.format==='tournament'});
      renderApp();
      if(packet){
        // The header returns above the board. Give short tables enough scroll
        // space to keep the cards where they landed, with the header reachable.
        const scroll=$('game-scroll'),board=$('mp-community');
        const space=scroll.clientHeight-(scroll.lastElementChild.getBoundingClientRect().bottom-board.getBoundingClientRect().top);
        if(space>0)scroll.style.paddingBottom=Math.ceil(space)+'px';
        board.scrollIntoView({block:'start',behavior:'instant'});
      }
    }}catch(e){message='Dealing paused: '+e.message;conceal();}finally{unlock();}
  }
  $('simulation-menu').onclick=()=>navigate('modes');
  window.addEventListener('focus',()=>{localActive=true;lastTick=Date.now();});
  window.addEventListener('blur',()=>{localActive=false;closeSettings(false);if(screen==='game')conceal();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){closeSettings(false);if(screen==='game')conceal();}});
  window.addEventListener('pagehide',()=>{closeSettings(false);if(screen==='game')conceal();});
  $('settings-close').onclick=()=>closeSettings();
  $('settings-panel').oncancel=e=>{e.preventDefault();closeSettings();};
  $('save-leave').onclick=saveAndLeave;
  $('simulation-settings').onclick=openSettings;
  $('speed').onchange=()=>Preferences.set('speed',Number($('speed').value));
  $('reduce').onchange=()=>Preferences.set('motion',$('reduce').value);
  Preferences.subscribe(syncPreferences);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>{syncPreferences();FX.clear();});
  syncPreferences();
  let router;
  function navigate(next){router.go(next);}
  router=Routes.start({enter:showScreen,guard:guardNavigation});
})();
