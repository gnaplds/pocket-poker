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

  const steps=[
    ['Pass the phone','In Pass & Play, give the phone to the named player while their cards are hidden.','[data-command="ready"]','.handoff'],
    ['Peek at your cards','These two private cards are yours. In a shared game, only you should see them.','#peek-button','.private-strip'],
    ['Match the bet','The pot holds the chips players have put in. Call adds 1 chip to match the bet. Fold leaves the hand. Raise increases the bet.','[data-bet="call"]','[data-bet="call"]'],
    ['The flop','The first three shared cards are on the board. Your jack matches the jack on the board. Your opponent checked. You can check to stay in without adding chips.','[data-bet="check"]','#tutorial-board'],
    ['The turn','The fourth shared card is a nine. In this practice hand, both players check on the turn.',null,'#tutorial-board'],
    ['The river','The fifth shared card completes the board. Both players check again.',null,'#tutorial-board'],
    ['Compare the hands','At showdown, the players still in the hand reveal their cards. Each uses the best five cards they can make.','[data-command="showdown"]','.handoff'],
    ['You won the practice hand','Your pair of jacks beats your opponent’s pair of nines.',null,'#tutorial-best']
  ];
  const newCards={3:0,4:3,5:4};

  function open(app,{brand,back,turnHTML,wirePeek,confirmBet,exit,finish}){
    dismiss();
    const hand=practice(Preferences.get().reveal),listeners=new AbortController();
    let step=0,peeked=false,target,closed=false;
    function placeSpotlight(){
      if(!target)return;
      const box=target.getBoundingClientRect(),edge=$('tutorial-top').getBoundingClientRect().bottom;
      const top=Math.max(edge,box.top-4);
      app.style.setProperty('--tutorial-coach-top',Math.max(70,box.top-app.getBoundingClientRect().top)+'px');
      Object.assign($('tutorial-spotlight').style,{
        left:box.left-4+'px',top:top+'px',width:box.width+8+'px',height:Math.max(0,box.bottom+4-top)+'px'
      });
    }
    function go(next){
      if(closed)return;
      step=next;
      render();
    }
    function peek(show){
      if(!show&&!hand.state.peeking)return;
      hand.peek(show);
      const v=hand.view(),button=$('peek-button');
      $('private-cards').innerHTML=v.seats[0].cards.map(c=>c?card(c):back()).join('');
      button.setAttribute('aria-pressed',String(show));
      if(v.reveal==='tap')button.textContent=show?'Hide cards':'Reveal cards';
      if(show&&step===1&&!peeked){
        peeked=true;
        $('tutorial-next').hidden=false;
      }
    }
    function render(){
      const v=hand.view(),board=v.boards[0],result=v.phase==='result';
      const [title,copy,action,focus]=steps[step];
      const cards=Array.from({length:5},(_,i)=>card(board[i],newCards[step]!==undefined&&i>=newCards[step]&&board[i]?'tutorial-land':'')).join('');
      const controls=result?`<div id="tutorial-best">${winningCards(v.seats[0].cards,board,'tutorial')}<div class="tutorial-opponent"><strong>Practice opponent · One pair</strong><div class="hole-cards">${v.seats[1].cards.map(c=>card(c,'small-card')).join('')}</div></div></div>`:action?turnHTML(v):'';
      app.innerHTML=`<header class="game-top tutorial-top" id="tutorial-top"><div class="brand-small brand-home">${brand()}</div><button id="tutorial-exit">Exit tutorial</button></header>
        <div class="tutorial-layout">
          <section id="tutorial-board" class="mp-board" aria-label="Community cards and pot"><div class="pot-strip"><strong>Pot ${chipLabel(v.pot)}</strong>${communityMeta(v.boards,0,result?'complete':v.stage,null,true)}</div><div class="board-line"><div class="board-cards">${cards}</div></div></section>
          <section id="tutorial-turn" class="turn-box" aria-label="${result?'Hand result':'Practice controls'}">${controls}</section>
        </div>
        <section class="tutorial-coach" id="tutorial-coach" aria-labelledby="tutorial-title"><p class="tutorial-step">Practice hand · Step ${step+1} of ${steps.length}</p>
          <h2 id="tutorial-title" tabindex="-1">${title}</h2><p id="tutorial-instruction">${copy}</p>
          ${result?`<p class="tutorial-award">You won ${v.seats[0].award} chips.</p><div class="action-row"><button class="primary" id="tutorial-play">Play together</button><button id="tutorial-study">Back to Study</button></div>`:!action||step===1?`<button class="primary" id="tutorial-next" ${step===1&&!peeked?'hidden':''}>Next</button>`:''}
        </section><div id="tutorial-spotlight" aria-hidden="true"></div>`;
      target=app.querySelector(focus);
      const coach=$('tutorial-coach'),control=action?app.querySelector(action):null;
      if(step===3){
        coach.append(control);
        $('tutorial-turn').hidden=true;
        target.after(coach);
      }else if(step===2)control.closest('.betting-actions').before(coach);
      else if(control&&step!==1)target.before(coach);
      else target.after(coach);
      if(control)control.setAttribute('aria-describedby','tutorial-instruction');
      const turn=$('tutorial-turn');
      for(const el of turn.querySelectorAll('button,input'))if(el!==control&&!coach.contains(el))el.inert=true;
      if(step===0)control.onclick=()=>{hand.ready();go(1);};
      if(step===1)wirePeek(hand.view,peek);
      if(step===2||step===3){
        const choice=step===2?'call':'check';
        control.onclick=()=>{
          confirmBet({type:'bet',action:choice},choice,hand.state,()=>{
            if(choice==='call'){hand.call();hand.check();go(3);}
            else{hand.turn();go(4);}
          });
        };
      }
      if(step===6)control.onclick=()=>{hand.showdown();go(7);};
      if($('tutorial-next'))$('tutorial-next').onclick=()=>{
        if(step===1){peek(false);go(2);}
        else if(step===4){hand.river();go(5);}
        else if(step===5){hand.finishRiver();go(6);}
      };
      if(result){
        $('tutorial-play').onclick=()=>finish('setup');
        $('tutorial-study').onclick=()=>finish('modes');
      }
      $('tutorial-exit').onclick=exit;
      // Focus announces the new instruction. On short screens, keep the action reachable by scrolling.
      placeSpotlight();
      (step===1?control:$('tutorial-title')).focus({preventScroll:true});
      if(step===0)window.scrollTo(0,0);
      else {
        const box=target.getBoundingClientRect(),tip=coach.getBoundingClientRect();
        const top=Math.min(box.top,tip.top),bottom=Math.max(box.bottom,tip.bottom);
        const edge=$('tutorial-top').getBoundingClientRect().bottom+12;
        if(top<edge||bottom>window.innerHeight-12)window.scrollBy({top:top-edge,behavior:'instant'});
      }
      placeSpotlight();
    }
    const options={signal:listeners.signal};
    window.addEventListener('resize',placeSpotlight,options);
    window.addEventListener('scroll',placeSpotlight,{...options,passive:true});
    window.addEventListener('blur',()=>{if(step===1)peek(false);},options);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&step===1)peek(false);},options);
    app.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();exit();}
    },options);
    render();
    return {close(){closed=true;listeners.abort();}};
  }
  return {offer,dismiss,open,practice};
})();
