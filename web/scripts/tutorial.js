const Tutorial=(()=>{
  const key='pocket-poker-tutorial-dismissed';
  let dismissed=false;
  function offer(){
    try{return !dismissed&&localStorage.getItem(key)!=='1';}
    catch{return !dismissed;}
  }
  function dismiss(){
    dismissed=true;
    try{localStorage.setItem(key,'1');}catch{/* The choice still applies for this visit. */}
  }

  function practice(reveal){
    // Heads-up the opponent is dealt to first. Each street starts with a burn.
    const start=['9c','Qh','8c','Jh','Ac','Jc','7d','2s','Ad','9h','As','3c'];
    const deck=[...start,...Poker.fullDeck().filter(c=>!start.includes(c))];
    let state=Match.start(['Player 1','Practice opponent'],deck,0,reveal,false);
    const send=(type,fields)=>{state=Match.command(state,{type,...fields});};
    const deal=()=>{
      while(state.phase==='dealing')send('deal');
    };
    const street=()=>{send('continue');deal();};
    const nextActor=()=>{
      if(state.phase==='public')send('continue');
      send('ready');
    };
    deal();
    send('continue');
    return {
      get state(){return state;},
      view:()=>Match.view(state),
      ready:()=>send('ready'),
      peek:show=>send('peek',{show}),
      call(){send('bet',{action:'call'});nextActor();send('bet',{action:'check'});street();},
      check(){nextActor();send('bet',{action:'check'});nextActor();},
      turn(){send('bet',{action:'check'});street();},
      river(){
        nextActor();send('bet',{action:'check'});nextActor();send('bet',{action:'check'});street();
      },
      finishRiver(){
        nextActor();send('bet',{action:'check'});nextActor();send('bet',{action:'check'});
      },
      showdown:()=>send('showdown')
    };
  }

  // Each short lesson starts at its first decision. Commands use an isolated match.
  function scenario(id,reveal='hold'){
    let state,index=0;
    const send=(type,fields)=>{state=Match.command(state,{type,...fields});};
    const view=()=>Match.view(state);
    function deal(){
      if(state.phase==='public')send('continue');
      while(state.phase==='dealing')send('deal');
    }
    function start(prefix,stacks){
      const first=prefix.split(' '),deck=[...first,...Poker.fullDeck().filter(c=>!first.includes(c))];
      state=Match.start(stacks?['You','Lee','Sam']:['You','Lee'],deck,0,reveal,false);
      if(stacks){
        // A later hand with the original 60 chips redistributed between players.
        state.game=Poker.create(3,deck,{stacks,button:0,manualShowdown:true});
      }
      deal();
    }
    function ready(){
      if(state.phase==='public')send('continue');
      if(state.phase==='handoff')send('ready');
    }
    function bet(action,amount){
      ready();
      send('bet',{action,amount});
    }
    function flop(){bet('call');bet('check');deal();}
    function compare(prefix){
      start(prefix);
      flop();
      for(let street=0;street<3;street++){
        bet('check');bet('check');
        if(street<2)deal();
      }
    }
    function runOut(){
      while(state.phase==='public')deal();
    }
    const kicker='Kh Ah Jd Js 4s Jc 8d 6s 3c 5h 7s 2d';
    let actions;
    switch(id){
      case 'call':
        start(kicker);flop();bet('check');ready();
        actions=[()=>{bet('check');deal();bet('raise',2);ready();},()=>bet('call')];
        break;
      case 'raise':
        start(kicker);flop();bet('check');ready();
        actions=[()=>{bet('raise',2);bet('raise',4);ready();},()=>{bet('raise',6);bet('call');}];
        break;
      case 'fold':
        start(kicker);ready();
        actions=[()=>bet('fold')];
        break;
      case 'ties':
        compare('Kh Ah Jd Js 4s 5c 6d 7s 3c 8h 2s 9d');
        actions=[()=>send('showdown'),()=>compare(kicker),()=>send('showdown')];
        break;
      case 'pots':
        start('Kc Qc As Kh Qh Ah 4s Jc 8d 6s 3c 5h 7s 2d',[10,25,25]);ready();
        actions=[()=>{bet('raise',10);bet('raise',25);bet('call');ready();},
          ()=>{send('vote',{count:1});runOut();}];
        break;
      case 'runs':
        start('Kc As Kh Ah 3s Jc 8d 6s 3c 5h 7s 2d 4d Kd 7c 2h 9h 7h 2c Td');
        flop();bet('raise',18);bet('call');ready();send('vote',{count:3});ready();
        actions=[count=>send('vote',{count}),runOut];
        break;
      default:throw Error('Unknown practice lesson');
    }
    return {get state(){return state;},view,advance(count){actions[index](count);index++;}};
  }

  // Each step has one active control (or a single reading prompt).
  const lessons=[
    {id:'first',group:'Basics',title:'Your first hand',intro:'From passing the phone to winning the pot.',steps:[
      ['Pass the phone','Give the phone to the player on screen. In this practice hand, you’re Player 1. Tap “I’m ready” to take your turn.','ready'],
      ['Peek at your cards','Use Peek to see your two private cards. Hide them before you pass the phone.','peek'],
      ['Match the bet','You posted 1 chip. The other player posted 2. Call for 1 more to match them. The pot holds everyone’s chips.','call'],
      ['Check on the flop','Your jack pairs with a jack on the flop. Your opponent checked, so you can check for free.','check'],
      ['The turn','The fourth shared card is a nine. Both players check, so the pot stays at 4 chips.','board'],
      ['The river','The fifth and final shared card is a three. Both players check again. Now it’s time to compare hands.','board'],
      ['Compare the hands','Tap Showdown to reveal both hands. Each player uses the best five cards from their two cards and the board.','showdown'],
      ['You gained 2 chips','You put in 2 and collected 4. Your pair of jacks beats the other player’s pair of nines. The other three cards would matter if both pairs were equal.','best']
    ]},
    {id:'call',group:'Betting',title:'Check or call',intro:'When does staying in cost chips?',steps:[
      ['Check for free','Lee checked the flop. There’s no bet to match, so tap Check to see the turn without adding chips.','check'],
      ['Call a bet','Lee bet 2 chips on the turn. Checking is no longer an option. Call to put in the same amount.','call'],
      ['The pot grew to 8','Checking left 4 chips in the pot. Lee added 2 and you added 2. Calling keeps you in the hand.','pot']
    ]},
    {id:'raise',group:'Betting',title:'Bet or raise',intro:'Open the betting and raise an existing bet.',steps:[
      ['Open with a bet','Lee checked. Be the first to put chips in on the flop. The bet is set to 2 for this example.','raise',2],
      ['Raise to 6','Lee raised your bet to 4. Raise to 6 chips in total. You already put in 2, so you’ll pay 4 more.','raise',6],
      ['Lee called your raise','You each put in 6 chips on the flop. Add the 4 already in the pot and you have 16 chips.','pot']
    ]},
    {id:'fold',group:'Betting',title:'Folding',intro:'See what happens to chips you already put in.',steps:[
      ['Leave this hand','You posted the small blind of 1 chip. Fold to leave this hand without paying more. You can still play the next hand.','fold'],
      ['Lee wins without showing','Your 1 chip stays in the pot. Lee gets the unmatched chip back and wins the 2 matched chips. Both hands stay hidden.','receipt']
    ]},
    {id:'ties',group:'Showdown',title:'Ties and kickers',intro:'Find out when an extra card breaks a tie.',steps:[
      ['Can anyone beat the board?','The board has a straight from five to nine. Reveal both hands to see whether either player can improve it.','showdown'],
      ['The pot splits evenly','Both players use the same five cards on the board. Neither can make a better hand. Each gets 2 chips.','compare'],
      ['What if both pairs match?','In this second hand, you and Lee both have a jack. Reveal the cards and look for the highest other card in each hand.','showdown'],
      ['Your ace breaks the tie','You both have a pair of jacks. Your ace beats Lee’s king. An extra card that decides the winner like this is called a kicker.','compare']
    ]},
    {id:'pots',group:'Showdown',title:'All-in and side pots',intro:'See how two players can win different pots.',steps:[
      ['Put in your last 10 chips','You have 10 chips. Lee and Sam started with 25 each. Go all-in to see what happens when they both put in more.','raise',10],
      ['One hand, two pots','All three players put in 10 each. That makes the main pot. Only Lee and Sam put in another 15 each, so only they can win the side pot.','split'],
      ['Two different winners','Your aces win the main pot. Lee’s kings beat Sam’s queens for the side pot. Your hand was strongest, but you didn’t pay into that pot.','payout']
    ]},
    {id:'runs',group:'Showdown',title:'Running it twice or three times',intro:'Vote on how many boards to deal.',steps:[
      ['Choose the number of runs','Both players are all-in after the flop. Lee chose 3. The lowest vote wins, so try 1, 2 or 3 runs.','vote'],
      ['Deal the remaining cards','', 'board'],
      ['Follow the chips','', 'boards']
    ]}
  ];
  const progressKey='pocket-poker-lessons';
  const completed=new Set();
  function readProgress(){
    try{
      const ids=JSON.parse(localStorage.getItem(progressKey));
      if(Array.isArray(ids))for(const lesson of lessons)if(ids.includes(lesson.id))completed.add(lesson.id);
    }catch{/* Storage is optional for practice. */}
  }
  function complete(id){
    readProgress();
    completed.add(id);
    try{localStorage.setItem(progressKey,JSON.stringify([...completed]));}catch{/* Remember for this visit. */}
  }
  function menuHTML(){
    const item=(lesson,i)=>{
      const done=completed.has(lesson.id);
      const mark=done?'<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>':i+1;
      return `<button data-lesson="${lesson.id}"><span class="lesson-number">${mark}</span>
        <span><strong>${lesson.title}</strong><small>${lesson.intro}</small>${done?'<span class="visually-hidden">Completed</span>':''}</span>
        ${i===0?'<span class="lesson-cards" aria-hidden="true">'+card('Qh')+card('Jh')+'</span>':uiIcon('next')}</button>`;
    };
    return `<div class="lesson-menu"><div class="lesson-title"><h1>Learn to play</h1><span>${completed.size} of ${lessons.length} complete</span></div>`+
      [...new Set(lessons.map(l=>l.group))].map(group=>`<section class="study-group"><h3>${group}</h3><div class="mode-list">${lessons.map((l,i)=>l.group===group?item(l,i):'').join('')}</div></section>`).join('')+'</div>';
  }

  function boardHTML(v,showPayouts){
    return `<section id="tutorial-board" class="mp-board" aria-label="Community cards and pot">
      <div class="pot-strip"><strong>${potLabel(v.pot,v.settled?v.seats.map(s=>s.award):null)}</strong>${communityMeta(v.boards,v.shared,v.stage,null,true)}</div>
      ${showPayouts?`<div class="lesson-hands">${v.seats.map(p=>`<span>${p.name}${p.cards.map(c=>card(c)).join('')}</span>`).join('')}</div>`:''}
      <div id="lesson-boards">${v.boards.map((board,j)=>{
        const share=showPayouts&&v.boardResults[j]?.[0];
        const cards=Array.from({length:5},(_,i)=>card(board[i],i<v.shared?'shared':'')).join('');
        return `<div class="board-line">${v.boards.length>1?'<b>'+'ABC'[j]+'</b>':''}<div class="board-cards">${cards}</div></div>
          ${share?`<div class="lesson-pay"><span>${share.winners.map(i=>v.seats[i].name+' · '+Poker.guide(v.seats[i].cards,board).description.replace(/\.$/,'')).join(' & ')}</span><strong>${chipCount(share.amount)}</strong></div>`:''}`;
      }).join('')}</div></section>`;
  }
  function resultHTML(v,kind){
    const cards=xs=>xs.map(c=>card(c,'small-card')).join('');
    const row=(left,right)=>`<div class="lesson-pay"><span>${left}</span><strong>${right}</strong></div>`;
    switch(kind){
      case 'best':return '<div id="tutorial-best">'+winningCards(v.seats[0].cards,v.boards[0],'tutorial')+row('Opponent · One pair',cards(v.seats[1].cards))+'</div>';
      case 'compare':return v.seats.map(p=>`<div class="lesson-comparison">${row(p.name,chipCount(p.award))}<div class="lesson-five">${p.rankings[0].cards.map(c=>card(c,'small-card'+(['Ah','Kh'].includes(c)?' defining':''))).join('')}</div></div>`).join('');
      case 'pot':return row('Before the bet','4 chips')+v.seats.map(p=>row(p.name,'+ '+chipCount(p.paid))).join('')+row('Pot',chipCount(v.pot));
      case 'receipt':return row('You folded',chipCount(v.seats[0].stack)+' left')+row('Lee wins',chipCount(v.seats[1].award));
      case 'split':return row('Main pot · Everyone','3 × 10 = 30')+row('Side pot · Lee and Sam','2 × 15 = 30');
      case 'payout':return v.pots.map((p,i)=>{
        const seat=v.seats[p.shares[0].winners[0]];
        return row((i?'Side':'Main')+' pot · '+seat.name+'<br>'+chipCount(p.amount),cards(seat.cards));
      }).join('')+row('Sam',cards(v.seats[2].cards));

      default:return '';
    }
  }

  let lastLesson;
  function open(app,{brand,back,turnHTML,wirePeek,confirmBet,exit,finish,select,lesson:initial}){
    dismiss();
    readProgress();
    const events=new AbortController(),options={signal:events.signal};
    let lesson,hand,step,target,spot,flight,peeked,keyboard=false;
    const header=label=>`<header class="game-top tutorial-top" id="tutorial-top"><div class="brand-small brand-home">${brand()}</div><button id="tutorial-exit" class="back-control">${uiIcon('back')}${label}</button></header>`;
    function menu(){
      const previous=lastLesson;
      app.className='pocket-app tutorial tutorial-menu';
      app.innerHTML=header('Back')+menuHTML();
      $('tutorial-exit').onclick=exit;
      app.querySelectorAll('[data-lesson]').forEach(button=>button.onclick=()=>select(button.dataset.lesson));
      if(previous){
        const row=app.querySelector(`[data-lesson="${previous.id}"]`);
        // Let Back finish restoring its scroll position before revealing the selected row.
        requestAnimationFrame(()=>{
          if(!row.isConnected)return;
          row.focus({preventScroll:true});
          row.scrollIntoView({block:'center',behavior:'instant'});
        });
      }else window.scrollTo(0,0);
    }
    function start(id){
      lesson=lessons.find(l=>l.id===id);
      lastLesson=lesson;
      const reveal=Preferences.get().reveal;
      hand=id==='first'?practice(reveal):scenario(id,reveal);
      step=0;peeked=false;target=null;
      app.className='pocket-app tutorial tutorial-active';
      app.innerHTML=header('Lessons')+'<div class="tutorial-layout"></div><div id="tutorial-spotlight" aria-hidden="true"></div>';
      $('tutorial-exit').onclick=()=>window.history.back();
      spot=$('tutorial-spotlight');
      window.scrollTo(0,0);
      render();
    }
    function position(){
      if(!target)return;
      const box=target.getBoundingClientRect();
      Object.assign(spot.style,{left:box.left-4+'px',top:box.top-4+'px',width:box.width+8+'px',height:box.height+8+'px'});
    }
    function move(from){
      flight?.cancel();
      position();
      if(!from||keyboard||Preferences.reduced())return;
      // Start from the visible rectangle, even when a previous glide is unfinished.
      const to=spot.getBoundingClientRect();
      if(!to.width||!to.height)return;
      const transform=`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width},${from.height/to.height})`;
      flight=spot.animate([{transform},{transform:'none'}],{duration:250,easing:'cubic-bezier(.65,0,.25,1)'});
    }
    function peek(show){
      if(!lesson||lesson.id!=='first'||step!==1||(!show&&!hand.state.peeking))return;
      hand.peek(show);
      const v=hand.view(),button=$('peek-button');
      $('private-cards').innerHTML=v.seats[0].cards.map(c=>c?card(c):back()).join('');
      button.setAttribute('aria-pressed',String(show));
      if(v.reveal==='tap')button.textContent=show?'Hide cards':'Reveal cards';
      $('tutorial-next').textContent=show&&v.reveal==='tap'?'Hide cards and continue':'Next';
      if(show&&!peeked){
        peeked=true;
        $('tutorial-next').hidden=false;
        position();
      }
    }
    function advance(count){
      if(lesson.id!=='first')hand.advance(count);
      else switch(step){
        case 0:hand.ready();break;
        case 1:peek(false);break;
        case 2:hand.call();hand.check();break;
        case 3:hand.turn();break;
        case 4:hand.river();break;
        case 5:hand.finishRiver();break;
        case 6:hand.showdown();break;
      }
      step++;
      render();
    }
    function render(){
      const from=target&&spot.getBoundingClientRect();
      const oldText=from&&!keyboard?$('lesson-copy')?.cloneNode(true):null;
      const v=hand.view(),last=step===lesson.steps.length-1,next=lessons[lessons.indexOf(lesson)+1];
      const [title,copy,kind,amount]=lesson.steps[step];
      const betting=['check','call','raise','fold'].includes(kind);
      const interactive=betting||['ready','peek','showdown','vote'].includes(kind);
      const focus=betting?`[data-bet="${kind}"]`:({
        ready:'.handoff',peek:'.private-strip',showdown:'.handoff',vote:'.run-options',
        board:'#tutorial-board',boards:'#tutorial-board'
      }[kind]||'#tutorial-turn');
      const runs=v.boards.length;
      const text=kind==='peek'&&v.reveal==='tap'?'Tap Reveal cards to see your two private cards. Hide them before you pass the phone.':copy||(last?
        (runs===1?'One board gets all 40 chips. Replay to try splitting the pot across more boards.':
          'You receive '+chipCount(v.seats[0].award)+' and Lee receives '+chipCount(v.seats[1].award)+'. '+(runs===3?'The extra chip goes to Board A.':'Each board gets 20 chips.')):
        (runs===1?'You chose one run. Deal one turn and river for the whole pot.':
          'Each board keeps the same flop. Deal a separate turn and river for each of the '+runs+' boards.'));
      const nextLabel=kind==='split'?'Show results':lesson.id==='runs'?'Deal remaining cards':kind==='compare'?'Compare another hand':'Next';
      const actions=last?`<button class="primary" id="tutorial-play">${next?'Next lesson':'Play together'}</button>
        <div class="action-row"><button id="tutorial-replay">Replay</button><button id="tutorial-all">All lessons</button></div>`:
        !interactive||kind==='peek'?`<button class="primary" id="tutorial-next" ${kind==='peek'?'hidden':''}>${nextLabel}</button>`:'';
      const layout=app.querySelector('.tutorial-layout');
      layout.innerHTML=`${boardHTML(v,kind==='boards')}
        <section id="tutorial-turn" class="turn-box ${kind==='ready'?'turn-handoff':''}" data-kind="${kind}" aria-label="${interactive?'Practice controls':'Practice example'}">${interactive?turnHTML(v):resultHTML(v,kind)}</section>
        <section class="tutorial-coach" id="tutorial-coach" aria-labelledby="tutorial-title">
          <p class="tutorial-step"><span>${lesson.title}</span><span>${step+1} / ${lesson.steps.length}</span></p>
          <div class="lesson-track" aria-hidden="true"><div style="width:${100*(step+1)/lesson.steps.length}%"></div></div>
          <div class="lesson-swap"><div id="lesson-copy"><h2 id="tutorial-title" tabindex="-1" aria-describedby="tutorial-instruction">${title}</h2>
          <p id="tutorial-instruction">${text}</p>
          ${lesson.id==='first'&&step===3?`<div class="lesson-pair">Your card ${card('Jh')}<span>+</span>${card('Jc')} Flop</div>`:''}</div></div>${actions}
        </section>`;
      target=layout.querySelector(focus);
      const turn=$('tutorial-turn'),coach=$('tutorial-coach');
      // The real turn controls are present for context. Only the lesson action is enabled.
      for(const el of turn.querySelectorAll('button,input')){
        if(el!==target&&!target.contains(el))el.inert=true;
        else el.setAttribute('aria-describedby','tutorial-instruction');
      }
      if(betting){
        const size=amount??v.legal.min;
        const all=size===v.legal.max;
        const raise=$('raise-action');
        raise.textContent=(all?'All-in ':v.legal.owed?'Raise to ':'Bet ')+chipLabel(size);
        if(all)raise.dataset.bet='all';
        $('mp-amount').value=size;
        $('raise-selection').textContent='Pay '+chipCount(size-v.seats[v.actor].paid)+' now';
        target.onclick=()=>confirmBet({type:'bet',action:kind,...(amount?{amount}:{})},
          kind==='raise'&&all?'all':kind,hand.state,()=>advance());
      }
      if(kind==='ready'||kind==='showdown')target.querySelector('button').onclick=()=>advance();
      if(kind==='peek')wirePeek(hand.view,peek);
      if(kind==='vote')turn.querySelectorAll('[data-vote]').forEach(btn=>btn.onclick=()=>advance(Number(btn.dataset.vote)));
      if($('tutorial-next'))$('tutorial-next').onclick=()=>advance();
      if(last){
        complete(lesson.id);
        $('tutorial-play').onclick=()=>next?select(next.id,true):finish('setup');
        $('tutorial-replay').onclick=()=>start(lesson.id);
        $('tutorial-all').onclick=()=>window.history.back();
      }
      // Put the explanation near the action without moving a held Peek button.
      if(interactive)turn.before(coach);
      if(kind==='peek'){
        const nextButton=$('tutorial-next');
        target.after(nextButton);
        nextButton.classList.add('peek-next');
      }
      const control=kind==='peek'?$('peek-button'):$('tutorial-title');
      control.focus({preventScroll:true});
      const box=target.getBoundingClientRect(),tip=coach.getBoundingClientRect();
      const top=Math.min(box.top,tip.top),edge=$('tutorial-top').getBoundingClientRect().bottom+12;
      if(top<edge||Math.max(box.bottom,tip.bottom)>window.innerHeight-12)window.scrollBy({top:top-edge,behavior:'instant'});
      move(from);
      if(oldText){
        oldText.removeAttribute('id');
        oldText.inert=true;
        oldText.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
        oldText.setAttribute('aria-hidden','true');
        oldText.className='lesson-old';
        const current=$('lesson-copy');
        current.before(oldText);
        const timing={duration:Preferences.reduced()?80:150,easing:'ease-out'};
        oldText.animate([{opacity:1},{opacity:0}],timing).onfinish=()=>oldText.remove();
        current.animate([{opacity:0},{opacity:1}],timing);
      }
    }
    window.addEventListener('resize',()=>{flight?.cancel();position();},options);
    document.fonts?.ready.then(()=>{if(!events.signal.aborted)position();});
    window.addEventListener('scroll',position,{...options,passive:true});
    window.addEventListener('blur',()=>peek(false),options);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)peek(false);},options);
    app.addEventListener('pointerdown',()=>{keyboard=false;},options);
    app.addEventListener('keydown',event=>{
      keyboard=true;
      if(event.key==='Escape'){event.preventDefault();if(lesson)window.history.back();else exit();}
    },options);
    if(lessons.some(l=>l.id===initial))start(initial);else menu();
    return {close(){peek(false);flight?.cancel();events.abort();}};
  }
  return {offer,dismiss,open,practice,scenario};
})();
