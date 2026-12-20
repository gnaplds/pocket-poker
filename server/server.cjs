const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,createHash,randomInt}=require('node:crypto');
const {Server}=require('socket.io');
const engine=require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../web/scripts/poker.js'),'utf8')+';Poker');
function shuffled(){const deck=engine.fullDeck();for(let i=deck.length-1;i>0;i--){const j=randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}return deck;}
const id=()=>randomBytes(24).toString('base64url');
const hash=s=>createHash('sha256').update(s).digest('hex');
function name(value){if(typeof value!=='string'||!value.trim()||value.trim().length>20)throw Error('Use a name between 1 and 20 characters.');return value.trim();}
async function createServer({port=8766,host='127.0.0.1',dbPath=':memory:',cardDelay=850,turnDuration=60000,hostGrace=60000,roomLifetime=86400000,database,shuffleDeck=shuffled,now=Date.now}={}){
  const db=database||new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS guests (token TEXT PRIMARY KEY, id TEXT NOT NULL)');
  let room=JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get()?.body||'null');
  if(room&&!room.config){room.config=engine.configuration({startingStack:room.game?20:100},true);room.waiting=[];room.chipRequests=[];room.approvedChips=[];room.ledger=[];room.elapsed=0;room.chipSupply=(room.players.length*20);room.legacyComplete=!!(room.game?.betting.settled&&room.game.betting.stacks.filter(n=>n>0).length===1);room.deadline=room.phase==='turn'?null:room.deadline;}
  if(room)room.hostName??=room.players.find(p=>p.id===room.host)?.name||'Host';
  const guests=new Map(db.prepare('SELECT token,id FROM guests').all().map(g=>[g.token,g.id]));
  const save=()=>{if(room?.game){const b=room.game.betting,total=b.stacks.reduce((n,v)=>n+v,0)+b.pot;if(!Number.isSafeInteger(room.chipSupply)||room.chipSupply<0||total!==room.chipSupply||b.stacks.some(v=>!Number.isSafeInteger(v)||v<0))throw Object.assign(Error('Chip accounting failed. Play is paused.'),{saveFailed:true});}if(room)room.savedAt=now();try{db.prepare('INSERT OR REPLACE INTO state VALUES (1,?)').run(JSON.stringify(room));}catch{throw Object.assign(Error('Saving failed. Play is paused. Retry saving before continuing.'),{saveFailed:true});}};
  const localHosts=new Set(['localhost','127.0.0.1',...Object.values(require('node:os').networkInterfaces()).flat().filter(a=>a?.family==='IPv4').map(a=>a.address)]);
  const localRequest=req=>{try{return localHosts.has(new URL('http://'+req.headers.host).hostname);}catch{return false;}};
  const httpServer=http.createServer((req,res)=>{
    if(!localRequest(req)){res.writeHead(403);res.end('Use the laptop local address.');return;}
    const pathname=new URL(req.url,'http://localhost').pathname;
    const files={'/online':'online.html','/online.js':'online.js','/online.css':'online.css','/lan-home.js':'lan-home.js'};
    const routes=['/','/new-game','/play','/study','/simulation','/equity','/hand-rankings','/tutorial'];
    const web=path.join(__dirname,'../web');
    const publicAsset=/^\/(scripts|styles|fonts|brand|sounds)\/[\w.-]+$/.test(pathname)||pathname==='/favicon.svg';
    const file=files[pathname]?path.join(__dirname,'public',files[pathname]):routes.includes(pathname)?path.join(web,'index.html'):publicAsset?path.join(web,pathname):null;
    if(!file||!fs.existsSync(file)||req.method!=='GET'){res.writeHead(404);res.end('Not found');return;}
    const types={".wav":"audio/wav",'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.html':'text/html'};
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    let body=fs.readFileSync(file);
    if(routes.includes(pathname))body=body.toString().replace('</body>','<script src="/lan-home.js"></script></body>');
    res.end(body);
  });
  const sockets=new Server(httpServer,{maxHttpBufferSize:16384,allowRequest:(req,done)=>{
    const allowed=localRequest(req)&&req.headers.origin===`http://${req.headers.host}`;
    done(null,allowed);
  }});
  function view(g){
    if(!room)return {status:'home'};
    if(room.pending.some(p=>p.id===g))return {status:'pending',code:room.code};
    if(room.host!==g&&!room.players.some(p=>p.id===g&&!p.vacant)&&!room.waiting?.some(p=>p.id===g))return {status:'home'};
    if(room.game){
      const game=room.game,b=game.betting,seat=room.players.findIndex(p=>p.id===g);
      const e=game.log.at(-1),event=e?{kind:e.kind,player:e.player,board:e.board,index:e.kind==='hole'?game.hands[e.player].length-1:e.kind==='board'?game.boards[e.board].length-1:0,card:e.kind==='board'||e.kind==='hole'&&e.player===seat?e.card:null}:null;
      const publicCards=b.publicCards||(b.settled&&b.folded.filter(f=>!f).length>1);
      const publicPots=publicCards?(b.settled?b.pots:engine.potResults(game)):null;
      return {status:'game',canDealNextHand:b.settled&&nextSeats().ready,chipSupply:room.chipSupply,serverTime:now(),breakNotice:room.breakNotice||null,breakFeedback:room.breakFeedback||null,waiting:room.waiting||[],ledger:room.ledger||[],chipRequests:room.chipRequests||[],approvedChips:room.approvedChips||[],...(room.host===g?{pending:room.pending}:{}),hostName:room.hostName||room.players.find(p=>p.id===room.host)?.name||'Host',dealerOnly:!room.players.some(p=>p.id===room.host),config:room.config,elapsed:room.elapsed||0,smallBlind:game.smallBlind??1,bigBlind:game.bigBlind??2,button:game.button,shared:game.shared,remaining:52-game.cursor,burns:game.burns.length,event,eventAt:room.eventAt??0,cardDelay,currentBet:b.currentBet,boardIndex:game.board,boardResults:game.boards.map((board,j)=>publicPots&&board.length===5?publicPots.map((pot,k)=>({pot:k,...pot.shares[j]})):null),publicCards,history:b.history,positions:engine.seatPositions(game),pots:b.settled?b.pots:[],guidance:room.guidance!==false&&seat>=0&&game.hands[seat].length===2&&[0,3,4,5].includes(game.boards[game.board].length)?engine.guide(game.hands[seat],game.boards[game.board]):null,code:room.code,host:room.host,you:g,phase:room.phase,gameOver:b.settled&&(room.config.format==='tournament'||room.legacyComplete===true)&&b.stacks.filter(n=>n>0).length===1,pauseReason:room.pauseReason,breakRequested:!!room.breakRequested,deadline:room.deadline??null,clockAvailableAt:room.phase==='turn'?(room.turnStarted??now())+30000:null,myVote:room.votes?.[g]??null,revision:room.revision,hand:room.hand,stage:game.stage,pot:b.pot,boards:game.boards,actor:b.actor===null?null:room.players[b.actor].id,legal:b.actor===seat?engine.legal(game):null,players:room.players.map((p,i)=>({id:p.id,name:p.name,leaving:!!p.leaving,vacant:!!p.vacant,seated:game.seated[i],lastAction:b.actions[i]?.text||'',actionColor:b.actions[i]?.kind==='all'?'gold':b.actions[i]?.kind==='fold'?'red':b.actions[i]?.kind==='raise'?'blue':b.actions[i]?.kind==='call'&&b.paid[i]===b.currentBet?'green':'neutral',online:owners.has(p.id),chips:b.stacks[i],folded:b.folded[i],paid:b.paid[i],award:b.awards[i],contribution:b.total[i],returned:b.returned[i],resultHands:b.settled&&publicCards&&!b.folded[i]?game.boards.map(board=>room.guidance!==false?engine.guide(game.hands[i],board):{category:engine.rank([...game.hands[i],...board]).category,cards:engine.rank([...game.hands[i],...board]).cards.map(card=>({card}))}):null,ranks:publicCards&&!b.folded[i]?game.boards.map(board=>[3,4,5].includes(board.length)?engine.rank([...game.hands[i],...board]).category:null):null,cards:(i===seat||(!b.folded[i]&&(b.publicCards||(b.settled&&b.folded.filter(f=>!f).length>1))))?game.hands[i]:game.hands[i].map(()=>null)}))};
    }
    return {status:'lobby',hostName:room.hostName||room.players.find(p=>p.id===room.host)?.name||'Host',dealerOnly:!room.players.some(p=>p.id===room.host),config:room.config,guidance:room.guidance!==false,saveError:room.phase==='save-error',code:room.code,host:room.host,you:g,players:room.players.map(p=>({...p,online:owners.has(p.id)})),...(room.host===g?{pending:room.pending.map(p=>({...p}))}:{})};
  }
  let dealTimer,decisionTimer,hostTimer,expiryTimer,closing=false;
  let clockStamp=now();
  function updateTime(){
    const stamp=now(),delta=Math.max(0,stamp-clockStamp);clockStamp=stamp;
    if(room?.game&&room.config.format==='tournament'&&!['paused','save-error'].includes(room.phase)&&!(room.game.betting.settled&&room.game.betting.stacks.filter(n=>n>0).length===1))room.elapsed=(room.elapsed||0)+delta;
    if(room?.breakFeedback&&stamp>=(room.breakFeedback.expiresAt||0))room.breakFeedback=null;
    if(room?.breakNotice&&stamp>=room.breakNotice.expiresAt){room.breakFeedback={players:room.breakNotice.players,text:'Break request expired. Play continues.',expiresAt:stamp+10000};room.breakNotice=null;}
  }
  const clockTimer=setInterval(()=>{
    if(!room?.game||closing)return;const before=structuredClone(room);
    try{updateTime();if(now()-(room.savedAt||0)>=5000)save();for(const socket of sockets.sockets.sockets.values())if(owners.get(socket.data.guest)===socket.id&&view(socket.data.guest).status==='game')socket.emit('timing',{elapsed:room.elapsed||0,phase:room.phase,breakNotice:room.breakNotice||null,breakFeedback:room.breakFeedback||null,deadline:room.deadline??null,serverTime:now()});}catch{savingFailed(before);}
  },1000);clockTimer.unref();
  function releaseDepartures(){
    if(!room.game?.betting.settled||room.config.format!=='casual')return;
    room.ledger??=[];
    room.players.forEach((p,i)=>{if(p.leaving&&!p.vacant){const amount=room.game.betting.stacks[i];room.ledger.push({id:p.id,name:p.name,amount:-amount,kind:'Left',hand:room.hand});room.chipSupply-=amount;room.game.betting.stacks[i]=0;p.vacant=true;p.ready=false;}});
  }
  function nextSeats(){
    const joining=(room.waiting||[]).filter(p=>p.ready&&owners.has(p.id));
    const staying=room.players.filter(p=>!p.vacant&&!p.leaving);
    const funded=room.players.filter((p,i)=>!p.vacant&&!p.leaving&&
      (room.game.betting.stacks[i]>0||room.approvedChips?.includes(p.id)));
    return {joining,ready:funded.length+joining.length>=2&&staying.length+joining.length<=10};
  }
  function applyMembership(){
    const {joining,ready}=nextSeats();
    if(!ready)throw Error('Waiting for two players with chips. Approve chips or a ready newcomer first.');
    releaseDepartures();const stacks=[...room.game.betting.stacks];room.ledger??=[];
    const record=(p,amount,kind)=>{room.ledger.push({id:p.id,name:p.name,amount,kind,hand:room.hand});room.chipSupply+=amount;};
    for(const id of room.approvedChips||[]){const i=room.players.findIndex(p=>p.id===id&&!p.vacant&&!p.leaving);if(i>=0){stacks[i]+=room.config.startingStack;record(room.players[i],room.config.startingStack,'Added');}}
    room.approvedChips=[];
    for(const p of joining){let i=room.players.findIndex(p=>p.vacant);if(i<0)i=room.players.length;if(i>=10)throw Error('The table is full.');room.players[i]=p;stacks[i]=room.config.startingStack;record(p,room.config.startingStack,'Joined');room.waiting=room.waiting.filter(w=>w.id!==p.id);}
    return stacks;
  }
  function foldDepartures(){
    const actor=room.game?.betting.actor;
    if(actor!==null&&actor!==undefined&&room.players[actor]?.leaving){room.game=engine.act(room.game,'fold');room.revision++;nextPhase();}
  }
  function nextPhase(){
    room.phase=room.game.betting.settled?'result':engine.canRunTwice(room.game)?'vote':room.game.betting.actor===null?'ready-to-deal':'turn';
    room.deadline=room.phase==='vote'?now()+turnDuration:null;room.turnStarted=room.phase==='turn'?now():null;
    foldDepartures();releaseDepartures();
    if(room.breakRequested&&room.phase==='ready-to-deal'){room.breakRequested=false;pause('Host requested a break.');}
  }
  function scheduleDecision(){
    clearTimeout(decisionTimer);if(!['turn','vote'].includes(room?.phase)||!room.deadline)return;
    decisionTimer=setTimeout(()=>{
      const before=structuredClone(room);
      try{
        if(room.phase==='turn')room.game=engine.act(room.game,engine.legal(room.game).owed?'fold':'check');
        else{room.votes??={};for(const p of room.players.filter((p,i)=>!room.game.betting.folded[i]))room.votes[p.id]??=1;room.game=engine.runBoards(room.game,Math.min(...Object.values(room.votes)));}
        room.revision++;nextPhase();save();broadcast();scheduleDecision();
      }catch{savingFailed(before);}
    },Math.max(0,room.deadline-now()));
  }
  function scheduleDeal(){
    clearTimeout(dealTimer);if(room?.phase!=='dealing')return;
    dealTimer=setTimeout(()=>{
      const before=structuredClone(room);
      try{
        if(room.pauseAfterCard){room.pauseAfterCard=false;pause('Host paused the game.');save();broadcast();return;}
        room.game=engine.next(room.game);room.revision++;room.eventAt=now();
        if(room.game.log.at(-1).end)nextPhase();
        save();broadcast();scheduleDeal();scheduleDecision();
      }catch{savingFailed(before);}
    },cardDelay);
  }
  function requestPause(){if(room.phase==='dealing')room.pauseAfterCard=true;else pause('Host paused the game.');}
  function savingFailed(before){room=before;if(!room)return;pause('Saving failed.');room.phase='save-error';clearTimeout(dealTimer);clearTimeout(decisionTimer);broadcast();}
  function pause(reason){
    updateTime();
    if(!room?.game||['paused','save-error'].includes(room.phase))return;
    room.thinkingRemaining=room.turnStarted===null?null:Math.max(0,30000-(now()-(room.turnStarted??now())));
    room.resumePhase=room.phase;room.remaining=room.deadline?Math.max(0,room.deadline-now()):null;
    room.phase='paused';room.pauseReason=reason;room.deadline=null;
    clearTimeout(dealTimer);clearTimeout(decisionTimer);
  }
  if(room){room.breakNotice=null;room.breakFeedback=null;}
  if(room)room.emptySince??=room.savedAt??now();
  if(room?.game&&!['result','paused','save-error'].includes(room.phase)){
    const remaining=room.deadline?Math.max(0,room.deadline-(room.savedAt||now())):null;
    if(room.phase==='turn')room.turnStarted=now()-Math.min(30000,Math.max(0,(room.savedAt??now())-(room.turnStarted??room.savedAt??now())));
    pause('Server restarted.');room.remaining=remaining;save();
  }
  const owners=new Map();
  if(room){room.emptySince??=room.savedAt??now();if(now()-room.emptySince>=roomLifetime){room=null;save();}else scheduleExpiry();}
  function scheduleExpiry(){
    clearTimeout(expiryTimer);if(!room||closing)return;
    if(owners.has(room.host)||room.players.some(p=>!p.vacant&&!p.leaving&&owners.has(p.id))){room.emptySince=null;return;}
    room.emptySince??=now();
    expiryTimer=setTimeout(()=>{const before=room;room=null;try{save();broadcast();}catch{room=before;}},Math.max(0,roomLifetime-(now()-room.emptySince)));
  }
  function scheduleHost(){
    clearTimeout(hostTimer);if(!room||closing)return;
    if(owners.has(room.host)){room.hostAwayAt=null;return;}
    room.hostAwayAt??=now();
    const replacement=room.players.find(p=>!p.vacant&&!p.leaving&&owners.has(p.id));if(!replacement)return;
    hostTimer=setTimeout(()=>{
      if(!room||owners.has(room.host))return;
      const next=room.players.find(p=>!p.vacant&&!p.leaving&&owners.has(p.id));if(!next)return;
      const before=structuredClone(room);room.host=next.id;room.hostName=next.name;room.hostAwayAt=null;room.breakNotice=null;
      try{save();broadcast();}catch{savingFailed(before);}
    },Math.max(0,hostGrace-(now()-room.hostAwayAt)));
  }
  function broadcast(){for(const s of sockets.sockets.sockets.values())if(owners.get(s.data.guest)===s.id)s.emit('view',view(s.data.guest));}
  sockets.on('connection',socket=>{
    let token=socket.handshake.auth?.token;
    try{
      if(typeof token!=='string'||!guests.has(hash(token))){token=id();const guest=id();db.prepare('INSERT INTO guests VALUES (?,?)').run(hash(token),guest);guests.set(hash(token),guest);}
    }catch{socket.emit('server-error','Guest identity could not be saved. Try again later.');socket.disconnect(true);return;}
    const g=guests.get(hash(token));socket.data.guest=g;
    if(!owners.has(g))owners.set(g,socket.id);
    const active=()=>owners.get(g)===socket.id;
    scheduleExpiry();scheduleHost();
    socket.emit('welcome',{token,view:active()?view(g):{status:'elsewhere'}});broadcast();
    socket.on('disconnect',()=>{
      if(!active())return;owners.delete(g);
      scheduleExpiry();
      if(room&&!owners.has(room.host)&&!room.players.some(p=>!p.vacant&&!p.leaving&&owners.has(p.id))){pause('Everyone disconnected.');try{save();}catch{room.phase='save-error';}}
      scheduleHost();broadcast();
    });
    let requestWindow=now(),requests=0,joinWindow=now(),joins=0;
    socket.on('command',(c,ack)=>{
      if(typeof ack!=='function')return;
      if(now()-requestWindow>=1000){requestWindow=now();requests=0;}
      if(++requests>120){ack({ok:false,error:'Too many requests. Wait a moment and try again.'});return;}
      if(c?.type==='join'){
        if(now()-joinWindow>=10000){joinWindow=now();joins=0;}
        if(++joins>5){ack({ok:false,error:'Too many join attempts. Wait ten seconds.'});return;}
      }
      updateTime();const before=structuredClone(room);
      try{
        if(!c||typeof c!=='object')throw Error('Invalid command.');
        if(c.type==='takeover'){
          const old=sockets.sockets.sockets.get(owners.get(g));
          owners.set(g,socket.id);if(old&&old!==socket)old.disconnect(true);
          ack({ok:true,view:view(g)});broadcast();return;
        }
        if(!active())throw Error('Already playing elsewhere.');
        if(!['create','join','sync'].includes(c.type)&&(!room||c.roomCode!==room.code))throw Error('This room is no longer active. Open your current room again.');
        if(room?.phase==='save-error'&&!['sync','retry-save','leave'].includes(c.type))throw Error('Retry saving before continuing.');
        if(c.type==='retry-save'){
          if(room?.host!==g||room.phase!=='save-error')throw Error('Only the host can retry saving.');
          room.phase=room.game?'paused':'lobby';
        }else if(c.type==='create'){
          if(room)throw Error('The server already has a room.');
          room={code:randomBytes(4).toString('hex').toUpperCase(),host:g,hostName:name(c.name),guidance:true,config:engine.configuration(),elapsed:0,players:[{id:g,name:name(c.name),ready:false}],pending:[]};
        }else if(c.type==='host-role'){
          if(room.host!==g||room.game||typeof c.dealerOnly!=='boolean')throw Error('Choose the host role in the lobby.');
          if(c.dealerOnly)room.players=room.players.filter(p=>p.id!==g);
          else if(!room.players.some(p=>p.id===g)){if(room.players.length>=10)throw Error('The table is full.');room.players.unshift({id:g,name:room.hostName,ready:false});}
          room.players.forEach(p=>p.ready=false);
        }else if(c.type==='configure'){
          if(room.host!==g||room.game)throw Error('Only the host can change rules before starting.');
          room.config=engine.configuration(c.config);room.players.forEach(p=>p.ready=false);
        }else if(c.type==='join'){
          if(room?.game&&room.config.format!=='casual')throw Error('Tournament entry is closed.');
          if(!room||c.code!==room.code)throw Error('Room not found.');
          if(room.host!==g&&!room.players.some(p=>p.id===g&&!p.vacant)&&!room.pending.some(p=>p.id===g)&&!room.waiting?.some(p=>p.id===g)){
            if(room.pending.length>=20)throw Error('Too many pending guests.');
            room.pending.push({id:g,name:name(c.name),ready:false});
          }
        }else if(c.type==='approve'){
          if(!room||room.host!==g)throw Error('Only the host can approve guests.');
          if(room.game&&room.config.format!=='casual')throw Error('Tournament entry is closed.');
          if(room.players.filter(p=>!p.vacant).length+(room.waiting?.length||0)>=10)throw Error('The table is full.');
          const i=room.pending.findIndex(p=>p.id===c.guest);if(i<0)throw Error('Guest not found.');
          if(room.game){room.waiting??=[];room.waiting.push(room.pending.splice(i,1)[0]);}else room.players.push(room.pending.splice(i,1)[0]);
        }else if(c.type==='request-chips'){
          const player=room.players.find(p=>p.id===g&&!p.leaving&&!p.vacant);
          if(!room.game||room.config.format!=='casual'||!player)throw Error('Only Casual players can request chips.');
          room.chipRequests??=[];room.approvedChips??=[];
          if(room.chipRequests.includes(g)||room.approvedChips.includes(g))throw Error('Your chip addition is already pending.');
          room.chipRequests.push(g);
        }else if(c.type==='chips-decision'){
          if(room.host!==g||room.config.format!=='casual'||typeof c.approve!=='boolean'||!room.chipRequests?.includes(c.guest))throw Error('No chip request awaits your decision.');
          room.chipRequests=room.chipRequests.filter(id=>id!==c.guest);room.approvedChips??=[];
          if(c.approve)room.approvedChips.push(c.guest);
        }else if(c.type==='delete-room'){
          if(room.host!==g)throw Error('Only the host can delete the room.');
          room=null;
        }else if(c.type==='leave'){
          if(room.host!==g&&!room?.players.some(p=>p.id===g)&&!room.waiting?.some(p=>p.id===g))throw Error('You are not a room member.');
          if(!room.game)room.players=room.players.filter(p=>p.id!==g);
          else if(room.config.format==='casual'){
            const p=room.players.find(p=>p.id===g);if(p)p.leaving=true;
            room.waiting=(room.waiting||[]).filter(p=>p.id!==g);room.chipRequests=(room.chipRequests||[]).filter(id=>id!==g);room.approvedChips=(room.approvedChips||[]).filter(id=>id!==g);
            if(room.phase==='turn')foldDepartures();releaseDepartures();
          }
          if(room.host===g){const next=room.players.find(p=>p.id!==g&&!p.vacant&&!p.leaving&&owners.has(p.id));if(next){room.host=next.id;room.hostName=next.name;room.breakNotice=null;}else room.hostAwayAt=now()-hostGrace;}
          if(!room.game&&!room.players.length&&(room.host===g||!owners.has(room.host)))room=null;
        }else if(c.type==='call-clock'){
          const seat=room.players.findIndex(p=>p.id===g),actor=room.players[room.game?.betting.actor]?.id;
          if(room.phase!=='turn'||actor===g||actor!==c.actor||c.revision!==room.revision||room.deadline||now()-(room.turnStarted??now())<30000||(room.host!==g&&(seat<0||room.game.betting.folded[seat])))throw Error('Clock is not available for this turn.');
          room.deadline=now()+room.config.clockSeconds*1000;
        }else if(c.type==='request-break'){
          if(!room.game||['paused','save-error'].includes(room.phase)||!room.players.some(p=>p.id===g&&!p.vacant&&!p.leaving))throw Error('Break requests are unavailable.');
          room.breakLast??={};if(room.breakLast[g]!==undefined&&now()-room.breakLast[g]<60000)throw Error('Wait one minute before requesting another break.');
          room.breakLast[g]=now();room.breakNotice??={players:[],expiresAt:now()+10000};room.breakNotice.players.push(g);room.breakFeedback=null;
        }else if(c.type==='break-decision'){
          if(room.host!==g||!room.breakNotice||now()>=room.breakNotice.expiresAt||typeof c.approve!=='boolean')throw Error('No break request awaits your decision.');
          room.breakFeedback={players:room.breakNotice.players,text:c.approve?'Break granted.':'Break declined.',expiresAt:now()+10000};room.breakNotice=null;
          if(c.approve)requestPause();
        }else if(c.type==='break'){
          if(!room.game||room.host!==g||['paused','save-error'].includes(room.phase))throw Error('Only the host can pause play.');
          requestPause();
        }else if(c.type==='resume'){
          if(!room?.game||room.host!==g||room.phase!=='paused')throw Error('Only the host can resume a paused game.');
          room.phase=room.resumePhase;room.turnStarted=room.thinkingRemaining===null?null:now()-(30000-(room.thinkingRemaining??30000));room.deadline=room.remaining===null?null:now()+room.remaining;room.pauseReason=null;
          if(room.phase==='turn')foldDepartures();
          if(room.phase!=='result'&&room.players.filter((p,i)=>owners.has(p.id)&&!p.leaving&&room.game.seated[i]).length<2)throw Error('Wait for two players still in the game to reconnect.');
        }else if(c.type==='vote'){
          const seat=room?.players.findIndex(p=>p.id===g);
          if(room?.phase!=='vote'||seat<0||room.game.betting.folded[seat]||![1,2,3].includes(c.count))throw Error('No runout vote is waiting for you.');
          if(room.deadline&&now()>=room.deadline)throw Error('Voting time ended.');
          room.votes??={};if(room.votes[g]!==undefined)throw Error('Your vote is already recorded.');room.votes[g]=c.count;
          const voters=room.players.filter((p,i)=>!room.game.betting.folded[i]);
          if(voters.every(p=>room.votes[p.id]!==undefined)){room.game=engine.runBoards(room.game,Math.min(...voters.map(p=>room.votes[p.id])));room.phase='ready-to-deal';room.deadline=null;room.revision++;if(room.breakRequested){room.breakRequested=false;pause('Host requested a break.');}}
        }else if(c.type==='lobby'){
          if(!room?.game||room.host!==g||!room.game.betting.settled||(room.config.format!=='tournament'&&!room.legacyComplete||room.game.betting.stacks.filter(n=>n>0).length!==1))throw Error('Finish the game before returning to the lobby.');
          room.game=null;room.phase='lobby';room.votes={};room.receipts={};room.deadline=null;room.breakRequested=false;
          room.players=room.players.filter(p=>!p.vacant&&!p.leaving);room.players.forEach(p=>p.ready=false);
        }else if(c.type==='next-hand'){
          if(!room?.game||room.host!==g||room.phase!=='result')throw Error('Wait for the host to start the next hand.');
          const stacks=applyMembership();room.game=engine.nextHand(room.game,shuffleDeck(),{stacks,...engine.blinds(room.config,room.elapsed||0,room.chipSupply),casual:room.config.format==='casual'});room.hand++;room.revision++;room.votes={};room.receipts={};room.phase='ready-to-deal';
        }else if(c.type==='bet'){
          if(!room?.game||typeof c.id!=='string'||c.id.length<1||c.id.length>80)throw Error('Invalid betting request.');
          const key=g+':'+c.id,fingerprint=JSON.stringify([c.action,c.amount,c.revision]);
          if(room.receipts[key]){if(room.receipts[key]!==fingerprint)throw Error('Action ID already used.');ack({ok:true,view:view(g)});return;}
          if(room.phase!=='turn'||room.players[room.game.betting.actor]?.id!==g)throw Error('It is not your turn.');
          if(room.deadline&&now()>=room.deadline)throw Error('Your turn deadline passed. Wait for the table update.');
          if(c.revision!==room.revision)throw Error('The table changed. Review your turn again.');
          room.game=engine.act(room.game,c.action,c.amount);room.revision++;room.receipts[key]=fingerprint;
          nextPhase();
        }else if(c.type==='deal'){
          if(!room?.game||room.host!==g||room.phase!=='ready-to-deal')throw Error('Wait for the host to deal at the shared pause.');
          room.phase='dealing';
        }else if(c.type==='guidance'){
          if(!room||room.host!==g||room.game||typeof c.enabled!=='boolean')throw Error('Only the host can change guidance in the lobby.');
          room.guidance=c.enabled;room.players.forEach(p=>p.ready=false);
        }else if(c.type==='remove'){
          if(!room||room.host!==g||c.guest===g||room.game&&!room.pending.some(p=>p.id===c.guest))throw Error('Only the host can decline applicants or remove lobby guests.');
          room.players=room.players.filter(p=>p.id!==c.guest);room.pending=room.pending.filter(p=>p.id!==c.guest);
          room.players.forEach(p=>p.ready=false);
        }else if(c.type==='ready'){
          const player=room?.game?room.waiting?.find(p=>p.id===g):room?.players.find(p=>p.id===g);
          if(!player||typeof c.ready!=='boolean')throw Error('Choose Ready in the lobby.');
          player.ready=c.ready;
        }else if(c.type==='start'){
          if(!room||room.host!==g||room.game)throw Error('Only the host can start from the lobby.');
          if(room.players.length<2||!room.players.every(p=>p.ready&&owners.has(p.id)))throw Error('Every player must be connected and ready.');
          room.game=engine.create(room.players.length,shuffleDeck(),{button:randomInt(room.players.length),stacks:Array(room.players.length).fill(room.config.startingStack)});
          room.waiting=[];room.chipRequests=[];room.approvedChips=[];room.ledger=[];room.elapsed=0;room.legacyComplete=false;clockStamp=now();room.chipSupply=room.players.length*room.config.startingStack;room.hand=1;room.revision=(room.revision??-1)+1;room.receipts={};room.phase='ready-to-deal';room.pending=[];
        }else if(c.type!=='sync')throw Error('Unknown command.');
        if(c.type!=='sync'){scheduleExpiry();save();}
        if(before&&!room){
          clearTimeout(dealTimer);clearTimeout(decisionTimer);clearTimeout(hostTimer);clearTimeout(expiryTimer);
          const closed={status:'closed',code:before.code};
          const members=new Set([before.host,...[...before.players,...before.pending,...(before.waiting||[])].map(p=>p.id)]);
          for(const s of sockets.sockets.sockets.values())if(members.has(s.data.guest))s.emit('view',closed);
          ack({ok:true,view:closed});return;
        }
        ack({ok:true,view:c.type==='leave'?{status:'home'}:view(g)});
        if(c.type==='leave')socket.disconnect(true);
        broadcast();if(['deal','resume'].includes(c.type))scheduleDeal();scheduleDecision();
      }catch(e){if(e.saveFailed)savingFailed(before);else room=before;ack({ok:false,error:e.message,view:view(g)});}
    });
  });
  await new Promise((resolve,reject)=>{httpServer.once('error',reject);httpServer.listen(port,host,resolve);});
  return {url:`http://127.0.0.1:${httpServer.address().port}`,close:()=>new Promise(resolve=>{closing=true;clearInterval(clockTimer);clearTimeout(dealTimer);clearTimeout(decisionTimer);clearTimeout(hostTimer);clearTimeout(expiryTimer);sockets.close(()=>{db.close();resolve();});})};
}
module.exports={createServer};
