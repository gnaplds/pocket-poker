var Match=(()=>{
  const copy=s=>JSON.parse(JSON.stringify(s));
  function start(names,deck,button=0,reveal='hold',guidance=true,settings,{previewSeats=false,entryNumbers,assistance=true}={}){
    if(!Array.isArray(names)||names.some(n=>typeof n!=='string'||!n.trim()||n.length>20)||!['hold','tap'].includes(reveal)||typeof guidance!=='boolean')throw Error('Enter valid names and game settings.');
    const config=Poker.configuration(settings||{startingStack:20},!settings||settings.startingStack===20);
    if(previewSeats&&button!==0)throw Error('Seat 1 must start with the button.');
    const game=Poker.create(names.length,deck,{button,manualShowdown:true,stacks:Array(names.length).fill(config.startingStack)});
    return {version:3,entryNumbers,assistance,config,elapsed:0,chipSupply:names.length*config.startingStack,initialPlayers:names.length,ledger:[],withdrawals:[],additions:[],entrants:[],departures:[],vacant:[],names:names.map(n=>n.trim()),reveal,guidance,hand:1,game,seed:seed(game),moves:[],phase:previewSeats?'seating':'dealing',peeking:false,voters:null,runChoice:null,voteMin:3};
  }
  const seed=g=>({deck:[...g.deck],stacks:g.betting.stacks.map((v,i)=>v+g.betting.paid[i]),button:g.button,sb:g.sb,bb:g.bb,smallBlind:g.smallBlind??1,bigBlind:g.bigBlind??2});
  function finishPublicRunout(s){
    if(s.game.stage==='showdown'&&s.game.betting.publicCards){s.game=Poker.showdown(s.game);s.moves.push({type:'showdown'});}
  }
  function releaseDepartures(s){
    if(!s.game.betting.settled)return;
    for(const i of s.departures){if(s.vacant.includes(i))continue;const amount=s.game.betting.stacks[i];s.withdrawals.push({player:i,amount});s.ledger.push({player:s.names[i],seat:i+1,amount:-amount,kind:'Left',hand:s.hand});s.chipSupply-=amount;s.game.betting.stacks[i]=0;s.vacant.push(i);}
  }
  function route(s,publicPause=false){
    s.peeking=false;
    while(s.game.betting.actor!==null&&s.departures.includes(s.game.betting.actor)){s.game=Poker.act(s.game,'fold');s.moves.push({type:'bet',action:'fold'});}
    finishPublicRunout(s);
    if(s.game.betting.settled){s.phase='result';releaseDepartures(s);}
    else if(s.game.stage==='showdown')s.phase='showdown';
    else if(s.runChoice===null&&Poker.canRunTwice(s.game)){
      s.voters=Array.from({length:s.names.length},(_,k)=>(s.game.button+1+k)%s.names.length).filter(i=>!s.game.betting.folded[i]);s.phase='handoff';
    }
    else if(publicPause)s.phase='public';
    else s.phase=s.game.betting.actor===null?'dealing':'handoff';
  }
  function nextTable(s){
    const stacks=s.game.betting.stacks.slice(),names=s.names.slice(),vacant=s.vacant.slice(),changes=[];
    const amount=s.config.startingStack;
    for(const i of s.additions){
      stacks[i]+=amount;
      changes.push({player:names[i],seat:i+1,amount,kind:'Added',hand:s.hand});
    }
    for(const player of s.entrants){
      const i=vacant.length?vacant.shift():stacks.length;
      names[i]=player;stacks[i]=amount;
      changes.push({player,seat:i+1,amount,kind:'Joined',hand:s.hand});
    }
    return {stacks,names,vacant,changes,casual:s.config.format==='casual'};
  }
  function command(state,c){
    const s=copy(state);
    if(c.type==='tick'){
      if(!Number.isSafeInteger(c.milliseconds)||c.milliseconds<0)throw Error('Invalid elapsed time.');
      if(s.phase!=='paused'&&s.phase!=='seating'&&s.config.format==='tournament'&&!(s.phase==='result'&&s.game.betting.stacks.filter(v=>v>0).length===1))s.elapsed+=c.milliseconds;
      return s;
    }else if(s.phase==='seating'){
      if(c.type!=='dealFirst')throw Error('Review the seating order before dealing.');
      delete s.entryNumbers;s.phase='dealing';
    }else if(c.type==='pause'){
      if(s.phase!=='paused'){s.resumePhase=s.phase;s.phase='paused';s.peeking=false;}return s;
    }else if(c.type==='resume'){
      if(s.phase!=='paused')throw Error('The game is not paused.');
      s.phase=s.resumePhase==='turn'?'handoff':s.resumePhase;s.peeking=false;delete s.resumePhase;if(s.departures.includes(s.game.betting.actor))route(s);return s;
    }else if(['addChips','addPlayer','removePlayer'].includes(c.type)){
      if(s.config.format!=='casual')throw Error('Tournament membership and chips are fixed.');
      if(c.type==='addPlayer'){
        if(typeof c.name!=='string'||!c.name.trim()||c.name.trim().length>20)throw Error('Enter a name of up to 20 characters.');
        if(s.names.length-s.vacant.length+s.entrants.length>=10)throw Error('The table is full.');
        s.entrants.push(c.name.trim());
      }else{
        if(!Number.isInteger(c.player)||c.player<0||c.player>=s.names.length||s.vacant.includes(c.player)||s.departures.includes(c.player))throw Error('Player is not available.');
        if(c.type==='addChips'){if(s.additions.includes(c.player))throw Error('An addition is already pending.');s.additions.push(c.player);}
        else {s.departures.push(c.player);s.additions=s.additions.filter(i=>i!==c.player);if(s.phase!=='paused')route(s,s.phase==='public');else releaseDepartures(s);}
      }
      return s;
    }else if(s.phase==='paused')throw Error('Resume the game first.');
    else if(c.type==='deal'){
      if(s.phase!=='dealing')throw Error('The table is not dealing.');
      s.game=Poker.next(s.game);s.moves.push({type:'deal'});if(s.game.log.at(-1).end)route(s,true);
    }else if(c.type==='continue'){
      if(s.phase!=='public')throw Error('Wait for the public pause.');route(s);
    }else if(c.type==='ready'){
      const afterDeal=s.phase==='public'&&s.game.betting.actor!==null&&!s.voters;
      if(s.phase!=='handoff'&&!afterDeal)throw Error('No handoff is waiting.');
      s.phase='turn';s.peeking=false;
    }else if(c.type==='peek'){
      if(s.phase!=='turn')throw Error('Acknowledge your turn before viewing cards.');s.peeking=!!c.show;
    }else if(c.type==='hide'){
      s.peeking=false;if(s.phase==='turn')s.phase='handoff';
    }else if(c.type==='bet'){
      if(s.phase!=='turn'||s.voters)throw Error('Acknowledge your betting turn first.');
      s.game=Poker.act(s.game,c.action,c.amount);s.moves.push({type:'bet',action:c.action,...(c.amount===undefined?{}:{amount:c.amount})});route(s,s.game.betting.actor===null);
    }else if(c.type==='vote'){
      const count=c.count??(typeof c.twice==='boolean'?(c.twice?2:1):null);
      if(s.phase!=='turn'||!s.voters||![1,2,3].includes(count))throw Error('Acknowledge your runout choice first.');
      s.peeking=false;s.voteMin=Math.min(s.voteMin??3,count);
      if(s.voteMin>1&&s.voters.length>1){s.voters.shift();s.phase='handoff';}
      else {s.runChoice=s.voteMin;if(s.runChoice>1){s.game=Poker.runBoards(s.game,s.runChoice);s.moves.push({type:'runs',count:s.runChoice});}s.voters=null;s.phase='public';}
    }else if(c.type==='showdown'){
      if(s.phase!=='showdown')throw Error('Wait for Showdown.');
      s.game=Poker.showdown(s.game);s.moves.push({type:'showdown'});route(s);
    }else if(c.type==='nextHand'){
      if(s.phase!=='result')throw Error('Finish this hand first.');
      const {stacks,names,vacant,changes}=nextTable(s);
      s.names=names;s.vacant=vacant;
      for(const change of changes){s.ledger.push(change);s.chipSupply+=change.amount;}
      s.game=Poker.nextHand(s.game,c.deck,{stacks,...Poker.blinds(s.config,s.elapsed,Math.max(1,s.chipSupply)),casual:s.config.format==='casual'});
      s.additions=[];s.entrants=[];s.departures=[];s.withdrawals=[];s.seed=seed(s.game);s.moves=[];s.hand++;s.phase='dealing';s.peeking=false;s.voters=null;s.runChoice=null;s.voteMin=3;
    }else throw Error('Unknown game action.');
    return s;
  }
  function historyRounds(g){
    const streets=[{stage:'preflop',board:0},...g.log.filter(e=>e.kind==='board'&&e.end)];
    return streets.map(({stage,board})=>{
      const size={preflop:0,flop:3,turn:4,river:5}[stage];
      return {label:stage[0].toUpperCase()+stage.slice(1)+(g.twice&&size>g.shared?' · '+('ABC'[board]):''),actions:copy((g.betting?.history||[]).filter(a=>a.stage===stage&&a.board===board))};
    });
  }
  function view(s){
    const g=s.game,b=g.betting,actor=s.voters?s.voters[0]:b.actor,showdown=b.settled&&b.folded.filter(f=>!f).length>1,labels=Poker.seatPositions(g);
    const publicPots=(showdown||b.publicCards)?(b.settled?b.pots:Poker.potResults(g)):null;
    const e=g.log.at(-1),event=e?{kind:e.kind,player:e.player,board:e.board,stage:e.stage,card:e.kind==='board'?e.card:null,index:e.kind==='hole'?g.hands[e.player].length-1:e.kind==='board'?g.boards[e.board].length-1:0}:null;
    // Count each seat once, even if a player with chips has requested a top-up.
    const next=b.settled?nextTable(s):null;
    const canDealNextHand=b.settled&&next.stacks.filter(chips=>chips>0).length>=2;
    let nextDealer=null;
    if(canDealNextHand){
      const {button}=Poker.nextPositions(g,next);
      nextDealer={seat:button+1,name:next.stacks[button]?next.names[button]:null};
    }
    const waitingForPlayers=b.settled&&!canDealNextHand&&s.config.format==='casual'&&!s.legacyComplete;
    return {nextDealer,withdrawals:copy(s.withdrawals),waitingForPlayers,entryNumbers:s.entryNumbers?.slice(),canDealNextHand,additions:copy(s.additions),entrants:copy(s.entrants),departures:copy(s.departures),vacant:copy(s.vacant),ledger:copy(s.ledger),config:copy(s.config),elapsed:s.elapsed,smallBlind:g.smallBlind??1,bigBlind:g.bigBlind??2,nextBlinds:Poker.blinds(s.config,s.elapsed,Math.max(1,s.chipSupply)),phase:s.phase,hand:s.hand,assistance:s.assistance,reveal:s.reveal,guidance:s.guidance,peeking:s.peeking,actor,voting:!!s.voters,button:g.button,boards:copy(g.boards),shared:g.shared,stage:g.stage,
      nextStreet:s.phase==='public'&&actor===null&&!g.queue.length?({0:'flop',3:'turn',4:'river'}[g.boards[g.board].length]||null):null,
      runAmounts:s.voters?[1,2,3].map(n=>Array.from({length:n},(_,j)=>
        publicPots.reduce((sum,pot)=>sum+Poker.boardShare(pot.amount,n,j),0))):null,
      boardResults:g.boards.map((board,j)=>publicPots&&board.length===5?publicPots.map((pot,k)=>({pot:k,...copy(pot.shares[j])})):null),
      remaining:52-g.cursor,burns:g.burns.length,event,pot:b.pot,settled:b.settled,showdown,publicCards:b.publicCards,legal:s.phase==='turn'?Poker.legal(g):null,
      seats:s.names.map((name,i)=>({name,position:labels[i],seated:g.seated[i],stack:b.stacks[i],paid:b.paid[i],folded:b.folded[i],award:b.awards[i],contribution:b.total[i],returned:b.returned[i],publicCards:(showdown||b.publicCards)&&!b.folded[i],
        lastAction:b.actions[i]?.text||'',actionColor:b.actions[i]?.kind==='all'?'gold':b.actions[i]?.kind==='fold'?'red':b.actions[i]?.kind==='raise'?'blue':b.actions[i]?.kind==='call'&&b.paid[i]===b.currentBet?'green':'neutral',
        cards:g.hands[i].map(c=>((showdown||b.publicCards)&&!b.folded[i])||(s.phase==='turn'&&actor===i&&s.peeking)?c:null),
        categories:g.boards.map(board=>(showdown||b.publicCards)&&!b.folded[i]&&board.length>=3?Poker.rank([...g.hands[i],...board]).category:null),
        ...(showdown&&!b.folded[i]?{rankings:g.boards.map(board=>Poker.rank([...g.hands[i],...board]))}:{}),
        ...(s.guidance&&((showdown&&!b.folded[i])||(s.phase==='turn'&&actor===i&&s.peeking))?{guidance:g.boards.map(board=>Poker.guide(g.hands[i],board))}:{})})),
      pots:b.settled?copy(b.pots):[],history:copy(b.history),historyRounds:historyRounds(g),winner:b.settled&&(s.config.format==='tournament'||s.legacyComplete)&&b.stacks.filter(v=>v>0).length===1?b.stacks.findIndex(v=>v>0):null};
  }
  function save(s){
    return JSON.stringify({version:3,entryNumbers:s.entryNumbers,assistance:s.assistance,config:s.config,elapsed:s.elapsed,chipSupply:s.chipSupply,initialPlayers:s.initialPlayers,ledger:s.ledger,withdrawals:s.withdrawals,additions:s.additions,entrants:s.entrants,departures:s.departures,vacant:s.vacant,resumePhase:s.resumePhase,legacyComplete:s.legacyComplete,names:s.names,reveal:s.reveal,guidance:s.guidance,hand:s.hand,seed:s.seed,moves:s.moves,phase:s.phase,voters:s.voters,runChoice:s.runChoice,voteMin:s.voteMin});
  }
  function restore(text){
    if(typeof text!=='string'||text.length>1000000)throw Error('Invalid saved game.');
    const raw=JSON.parse(text);
    if(![1,2,3].includes(raw.version)||!Number.isSafeInteger(raw.hand)||raw.hand<1||!Array.isArray(raw.moves)||raw.moves.length>500||![null,1,2,3].includes(raw.runChoice)||!['seating','dealing','public','turn','handoff','showdown','result','paused'].includes(raw.phase))throw Error('Unsupported saved game.');
    const s=start(raw.names,raw.seed.deck,raw.seed.button,raw.reveal,raw.guidance===undefined?true:raw.guidance,raw.version===3?raw.config:undefined);
    s.assistance=raw.assistance!==false;
    s.game=Poker.create(s.names.length,raw.seed.deck,{...raw.seed,manualShowdown:true});
    s.elapsed=raw.version===3?raw.elapsed:0;s.chipSupply=raw.version===3?raw.chipSupply:s.names.length*20;
    Poker.blinds(s.config,s.elapsed,Math.max(1,s.chipSupply));
    s.initialPlayers=raw.initialPlayers??s.names.length;s.ledger=raw.ledger??[];
    if(!Number.isInteger(s.initialPlayers)||s.initialPlayers<2||s.initialPlayers>10||!Array.isArray(s.ledger)||s.ledger.some(e=>(e.seat!==undefined&&(!Number.isInteger(e.seat)||e.seat<1||e.seat>10))||!Number.isSafeInteger(e.amount)||typeof e.player!=='string'||!['Added','Joined','Left'].includes(e.kind)||(e.kind==='Left'?e.amount>0:e.amount!==s.config.startingStack)))throw Error('Invalid chip history.');
    s.withdrawals=raw.withdrawals??[];if(!Array.isArray(s.withdrawals)||new Set(s.withdrawals.map(e=>e.player)).size!==s.withdrawals.length||s.withdrawals.some(e=>!Number.isInteger(e.player)||e.player<0||e.player>=s.names.length||!Number.isSafeInteger(e.amount)||e.amount<0))throw Error('Invalid withdrawals.');
    if(s.chipSupply!==s.initialPlayers*s.config.startingStack+s.ledger.reduce((n,e)=>n+e.amount,0)||raw.seed.stacks.reduce((a,b)=>a+b,0)!==s.chipSupply+s.withdrawals.reduce((n,e)=>n+e.amount,0))throw Error('Saved chip totals do not match.');
    for(const key of ['additions','departures','vacant']){s[key]=raw[key]??[];if(!Array.isArray(s[key])||new Set(s[key]).size!==s[key].length||s[key].some(i=>!Number.isInteger(i)||i<0||i>=s.names.length))throw Error('Invalid saved membership.');}
    s.entrants=raw.entrants??[];if(!Array.isArray(s.entrants)||s.entrants.some(n=>typeof n!=='string'||!n.trim()||n.length>20)||s.names.length-s.vacant.length+s.entrants.length>10||s.additions.some(i=>s.departures.includes(i)||s.vacant.includes(i)))throw Error('Invalid waiting players.');
    if(s.config.format==='tournament'&&(s.ledger.length||s.additions.length||s.departures.length||s.entrants.length||s.vacant.length))throw Error('Invalid tournament membership.');
    for(const move of raw.moves){
      if(s.game.betting.settled)throw Error('Saved action after settlement.');
      if(move.type==='deal')s.game=Poker.next(s.game);
      else if(move.type==='bet')s.game=Poker.act(s.game,move.action,move.amount);
      else if(move.type==='showdown')s.game=Poker.showdown(s.game);
      else if(move.type==='runs'&&[2,3].includes(move.count))s.game=Poker.runBoards(s.game,move.count);
      else if(move.type==='twice')s.game=Poker.runTwice(s.game);
      else throw Error('Invalid saved action.');
    }
    for(const e of s.withdrawals){if(!s.game.betting.settled||s.game.betting.stacks[e.player]!==e.amount||!s.vacant.includes(e.player))throw Error('Withdrawal does not match settlement.');s.game.betting.stacks[e.player]=0;}
    s.seed=copy(raw.seed);s.moves=copy(raw.moves);s.hand=raw.hand;s.runChoice=raw.runChoice;s.voters=raw.voters;
    // Old completed saves already awarded their pots; preserve that result in the new replay.
    if(raw.version===1&&raw.phase==='result'&&s.game.stage==='showdown'){s.game=Poker.showdown(s.game);s.moves.push({type:'showdown'});}
    if((s.runChoice>1?s.runChoice:1)!==s.game.boards.length)throw Error('Invalid saved runout.');
    s.voteMin=raw.voteMin??(raw.voters&&raw.voters.length<s.game.betting.folded.filter(f=>!f).length?2:3);
    if(![1,2,3].includes(s.voteMin))throw Error('Invalid saved vote minimum.');
    if(s.voters!==null){
      const eligible=Array.from({length:s.names.length},(_,k)=>(s.game.button+1+k)%s.names.length).filter(i=>!s.game.betting.folded[i]);
      if(s.voteMin===1||!Array.isArray(s.voters)||!s.voters.length||!Poker.canRunTwice(s.game)||s.runChoice!==null||JSON.stringify(s.voters)!==JSON.stringify(eligible.slice(-s.voters.length)))throw Error('Invalid saved vote.');
    }
    finishPublicRunout(s);
    s.phase=s.game.betting.settled?'result':s.game.stage==='showdown'?'showdown':s.voters?'handoff':s.game.betting.actor!==null?(raw.phase==='public'?'public':'handoff'):'public';
    if(raw.phase==='seating'){
      if(raw.version!==3||s.hand!==1||s.game.button!==0||s.elapsed||s.moves.length||s.ledger.length||
         s.vacant.length||s.departures.length||s.additions.length||s.entrants.length||s.runChoice!==null)
        throw Error('Invalid saved seating order.');
      if(raw.entryNumbers!==undefined){
        const order=raw.entryNumbers;
        if(!Array.isArray(order)||order.length!==s.names.length||!s.names.every((_,i)=>order.includes(i+1)))throw Error('Invalid player numbers.');
        s.entryNumbers=order;
      }
      s.phase='seating';
    }
    s.legacyComplete=raw.legacyComplete===true||(raw.version<3&&s.phase==='result'&&s.game.betting.stacks.filter(v=>v>0).length===1);
    if(raw.phase==='paused'){if(!['dealing','public','turn','handoff','showdown','result'].includes(raw.resumePhase))throw Error('Invalid pause.');s.resumePhase=s.phase;s.phase='paused';}
    return s;
  }
  return {start,command,view,save,restore,historyRounds};
})();
