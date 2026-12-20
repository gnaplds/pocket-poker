const {test}=require('node:test');
const assert=require('node:assert/strict');
const {io}=require('socket.io-client');
const {createServer}=require('../server/server.cjs');
async function client(t,url,token){
  const c=io(url,{auth:{token},reconnection:false,transports:['websocket'],extraHeaders:{Origin:url}});
  t.after(()=>c.disconnect());
  const welcome=await new Promise((resolve,reject)=>{c.once('welcome',resolve);c.once('connect_error',reject);});
  let roomCode=welcome.view.code; c.on('view',v=>{if(v.code)roomCode=v.code;});
  return {c,token:welcome.token,request:(command)=>new Promise((resolve,reject)=>c.timeout(2000).emit('command',{roomCode,...command},(e,r)=>{if(r?.view?.code)roomCode=r.view.code;e?reject(e):resolve(r);} ))};
}
async function server(t,dbPath=':memory:'){
  const s=await createServer({dbPath,port:0,host:'127.0.0.1'});t.after(()=>s.close());return s;
}
test('host approves a guest before the guest can see the shared lobby',async t=>{
  const s=await server(t),host=await client(t,s.url),guest=await client(t,s.url);
  const made=await host.request({type:'create',name:'Host'});
  assert.equal(made.ok,true);
  const joined=await guest.request({type:'join',code:made.view.code,name:'Friend'});
  assert.equal(joined.view.status,'pending');
  assert.equal(joined.view.players,undefined);
  const hv=await host.request({type:'sync'});
  assert.equal(hv.view.pending[0].name,'Friend');
  const approved=await host.request({type:'approve',guest:hv.view.pending[0].id});
  assert.deepEqual(approved.view.players.map(p=>p.name),['Host','Friend']);
  const gv=await guest.request({type:'sync'});
  assert.deepEqual(gv.view.players.map(p=>p.name),['Host','Friend']);
  assert.equal(gv.view.pending,undefined);
});
test('same guest resumes the approved seat after restarting the laptop server',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-lan-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const db=path.join(dir,'room.sqlite');
  const s=await createServer({dbPath:db,port:0});
  const h=await client(t,s.url),g=await client(t,s.url);
  const made=await h.request({type:'create',name:'Host'});
  await g.request({type:'join',code:made.view.code,name:'Friend'});
  const pending=await h.request({type:'sync'});
  await h.request({type:'approve',guest:pending.view.pending[0].id});
  h.c.disconnect();g.c.disconnect();await s.close();
  const restarted=await server(t,db),back=await client(t,restarted.url,g.token);
  const restored=await back.request({type:'sync'});
  assert.equal(restored.view.code,made.view.code);
  assert.equal(restored.view.players.find(p=>p.id===restored.view.you).name,'Friend');
  const stranger=await client(t,restarted.url);
  assert.deepEqual((await stranger.request({type:'sync'})).view,{status:'home'});
});
test('a second tab must take control explicitly and the old tab loses command access',async t=>{
  const s=await server(t),first=await client(t,s.url);
  await first.request({type:'create',name:'Host'});
  const second=await client(t,s.url,first.token);
  assert.equal((await second.request({type:'sync'})).error,'Already playing elsewhere.');
  const lost=new Promise(resolve=>first.c.once('disconnect',resolve));
  assert.equal((await second.request({type:'takeover'})).ok,true);
  await lost;assert.equal(first.c.connected,false);
});
test('a seated guest cannot approve another guest',async t=>{
  const s=await server(t),h=await client(t,s.url),a=await client(t,s.url),b=await client(t,s.url);
  const made=await h.request({type:'create',name:'Host'});
  await a.request({type:'join',code:made.view.code,name:'A'});
  let hv=await h.request({type:'sync'});await h.request({type:'approve',guest:hv.view.pending[0].id});
  await b.request({type:'join',code:made.view.code,name:'B'});
  hv=await h.request({type:'sync'});
  assert.equal((await a.request({type:'approve',guest:hv.view.pending[0].id})).ok,false);
  assert.equal((await h.request({type:'sync'})).view.players.length,2);
});
test('the connection-check page and script load while private server files stay inaccessible',async t=>{
  const s=await server(t);
  const page=await fetch(s.url+'/online');assert.equal(page.status,200);
  assert.match(await page.text(),/styles\/app.css/);
  const script=await fetch(s.url+'/online.js');assert.equal(script.status,200);
  assert.equal((await fetch(s.url+'/server/server.cjs')).status,404);
  assert.equal((await fetch(s.url+'/room.sqlite')).status,404);
});
test('a browser from an unrelated website cannot connect to the local server',async t=>{
  const s=await server(t);
  const c=io(s.url,{reconnection:false,extraHeaders:{Origin:'https://unrelated.example'}});t.after(()=>c.disconnect());
  const outcome=await new Promise(resolve=>{c.once('connect',()=>resolve('connected'));c.once('connect_error',()=>resolve('rejected'));});
  assert.equal(outcome,'rejected');
});
async function lobby(t,options={}){
  const s=await createServer({port:0,...options});t.after(()=>s.close());
  const h=await client(t,s.url),g=await client(t,s.url);
  const made=await h.request({type:'create',name:'Host'});
  await g.request({type:'join',code:made.view.code,name:'Friend'});
  const hv=await h.request({type:'sync'});await h.request({type:'approve',guest:hv.view.pending[0].id});
  return {s,h,g};
}
test('only the host can start and every seated player must be ready',async t=>{
  const {h,g}=await lobby(t);
  assert.equal((await h.request({type:'start'})).ok,false);
  assert.equal((await h.request({type:'ready',ready:true})).ok,true);
  assert.equal((await h.request({type:'start'})).ok,false);
  await g.request({type:'ready',ready:true});
  assert.equal((await g.request({type:'start'})).ok,false);
  const started=await h.request({type:'start'});
  assert.equal(started.ok,true);assert.equal(started.view.status,'game');
  assert.equal(started.view.phase,'ready-to-deal');assert.equal(started.view.pot,3);
  assert.deepEqual(started.view.players.map(p=>p.chips).sort((a,b)=>a-b),[98,99]);
  assert.equal((await h.request({type:'start'})).ok,false);
});
function waitView(c,predicate){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{c.off('view',onView);reject(Error('Expected view did not arrive'));},2500);function onView(v){if(predicate(v)){clearTimeout(timer);c.off('view',onView);resolve(v);}}c.on('view',onView);});}
async function start(h,g){await h.request({type:'ready',ready:true});await g.request({type:'ready',ready:true});return h.request({type:'start'});}
test('host deals on the server schedule and each client receives only its own hole cards',async t=>{
  const {h,g}=await lobby(t,{cardDelay:5});await start(h,g);
  assert.equal((await g.request({type:'deal'})).ok,false);
  const doneH=waitView(h.c,v=>v.phase==='turn'),doneG=waitView(g.c,v=>v.phase==='turn');
  assert.equal((await h.request({type:'deal'})).ok,true);
  const [hv,gv]=await Promise.all([doneH,doneG]);
  for(const v of [hv,gv]){
    assert.equal(v.players.find(p=>p.id===v.you).cards.filter(Boolean).length,2);
    assert.deepEqual(v.players.find(p=>p.id!==v.you).cards,[null,null]);
    assert.equal(v.deck,undefined);assert.equal(v.burns,0);assert.equal(v.game,undefined);
  }
  const all=[...hv.players.find(p=>p.id===hv.you).cards,...gv.players.find(p=>p.id===gv.you).cards];
  assert.equal(new Set(all).size,4);
  assert.equal((await h.request({type:'deal'})).ok,false);
});
test('only the current actor can bet and retrying an accepted bet never spends chips twice',async t=>{
  const {h,g}=await lobby(t,{cardDelay:5});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await done;
  const actor=v.actor===v.you?h:g,other=actor===h?g:h;
  const command={type:'bet',action:'call',id:'call-1',revision:v.revision};
  assert.equal((await other.request(command)).ok,false);
  const paid=await actor.request(command);assert.equal(paid.ok,true);assert.equal(paid.view.pot,4);
  const retry=await actor.request(command);assert.equal(retry.ok,true);assert.equal(retry.view.pot,4);
  assert.equal((await other.request({type:'bet',action:'check',id:'stale',revision:v.revision})).ok,false);
  const result=await other.request({type:'bet',action:'check',id:'check-1',revision:paid.view.revision});
  assert.equal(result.ok,true);assert.equal(result.view.phase,'ready-to-deal');
});
test('a fold awards the hand without exposing folded cards and the host can start the next hand',async t=>{
  const {h,g}=await lobby(t,{cardDelay:5});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await done;
  const actor=v.actor===v.you?h:g;
  const r=await actor.request({type:'bet',action:'fold',id:'fold-1',revision:v.revision});
  assert.equal(r.view.phase,'result');assert.equal(r.view.pot,0);
  assert.equal(r.view.players.reduce((sum,p)=>sum+p.chips,0),200);
  assert.equal(r.view.players.filter(p=>p.award>0).length,1);
  const other=await (actor===h?g:h).request({type:'sync'});
  assert.deepEqual(other.view.players.find(p=>p.id===r.view.you).cards,[null,null]);
  assert.equal(other.view.players.find(p=>p.id===r.view.you).resultHands,null);
  assert.equal((await g.request({type:'next-hand'})).ok,false);
  const next=await h.request({type:'next-hand'});
  assert.equal(next.ok,true);assert.equal(next.view.hand,2);assert.equal(next.view.phase,'ready-to-deal');
});
test('a checked-down hand reveals eligible cards only at showdown and conserves chips',async t=>{
  const {h,g}=await lobby(t,{cardDelay:2});await start(h,g);
  let v=(await h.request({type:'sync'})).view;
  for(let n=0;n<20&&v.phase!=='result';n++){
    if(v.phase==='ready-to-deal'){const before=(await h.request({type:'sync'})).view.revision;const done=waitView(h.c,x=>x.phase!=='dealing'&&x.revision>before);await h.request({type:'deal'});v=await done;}
    else if(v.phase==='turn'){
      const actor=v.actor===v.you?h:g;const av=(await actor.request({type:'sync'})).view;
      const r=await actor.request({type:'bet',action:av.legal.owed?'call':'check',id:'action-'+n,revision:av.revision});assert.equal(r.ok,true);
      v=(await h.request({type:'sync'})).view;
    }
  }
  assert.equal(v.phase,'result');assert.equal(v.boards[0].length,5);
  assert.ok(v.players.every(p=>p.cards.length===2&&p.cards.every(Boolean)));
  assert.ok(v.players.every(p=>p.resultHands[0].cards.length===5&&p.resultHands[0].description));
  assert.equal(v.players.reduce((sum,p)=>sum+p.chips,0),200);
});
test('all-in players vote privately and the lowest run count determines the boards',async t=>{
  const {h,g}=await lobby(t,{cardDelay:2});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});let v=await done;
  const actor=v.actor===v.you?h:g,other=actor===h?g:h;
  const av=(await actor.request({type:'sync'})).view;
  await actor.request({type:'bet',action:'raise',amount:av.legal.max,id:'all',revision:av.revision});
  const ov=(await other.request({type:'sync'})).view;
  const called=await other.request({type:'bet',action:'call',id:'call',revision:ov.revision});
  assert.equal(called.view.phase,'vote');assert.ok(called.view.players.every(p=>p.cards.every(Boolean)));
  const first=await h.request({type:'vote',count:3});assert.equal(first.ok,true);assert.equal(first.view.phase,'vote');
  const unseen=(await g.request({type:'sync'})).view;assert.equal(unseen.votes,undefined);assert.equal(unseen.myVote,null);
  const last=await g.request({type:'vote',count:2});assert.equal(last.ok,true);assert.equal(last.view.boards.length,2);assert.equal(last.view.phase,'ready-to-deal');
});
test('a called clock expires with a fold when chips are owed',async t=>{
  let now=100000;const {h,g}=await lobby(t,{cardDelay:2,now:()=>now});await start(h,g);
  const turn=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await turn;
  now+=30000;const other=v.actor===v.you?g:h;assert.equal((await other.request({type:'call-clock',actor:v.actor,revision:v.revision})).ok,true);
  now+=60001;const done=waitView(h.c,x=>x.phase==='result');await h.request({type:'sync'});const result=await done;
  const loser=result.players.find(p=>p.id===v.actor);assert.equal(loser.folded,true);assert.equal(loser.chips,99);
});
test('everyone disconnecting freezes the turn and resume requires two connected players',async t=>{
  const {s,h,g}=await lobby(t,{cardDelay:2,turnDuration:300});await start(h,g);
  const turn=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const before=await turn;
  h.c.disconnect();g.c.disconnect();
  await new Promise(resolve=>setTimeout(resolve,360));
  const back=await client(t,s.url,h.token);
  const paused=(await back.request({type:'sync'})).view;
  assert.equal(paused.phase,'paused');assert.equal(paused.pot,before.pot);
  assert.equal((await back.request({type:'resume'})).ok,false);
  await client(t,s.url,g.token);
  const resumed=await back.request({type:'resume'});assert.equal(resumed.ok,true);assert.equal(resumed.view.phase,'turn');
  assert.equal(resumed.view.actor,before.actor);assert.equal(resumed.view.deadline,null);
});
test('server restart preserves private hands and pauses the same game for explicit recovery',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-restart-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dbPath=path.join(dir,'game.sqlite');const s=await createServer({dbPath,port:0,cardDelay:2});
  const h=await client(t,s.url),g=await client(t,s.url);const made=await h.request({type:'create',name:'H'});
  await g.request({type:'join',code:made.view.code,name:'G'});const hv=await h.request({type:'sync'});await h.request({type:'approve',guest:hv.view.pending[0].id});await start(h,g);
  const turn=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const original=await turn;
  await s.close();const restarted=await server(t,dbPath),back=await client(t,restarted.url,h.token);
  const v=(await back.request({type:'sync'})).view;assert.equal(v.phase,'paused');
  assert.deepEqual(v.players.map(p=>p.cards),original.players.map(p=>p.cards));assert.equal(v.actor,original.actor);
  await client(t,restarted.url,g.token);assert.equal((await back.request({type:'resume'})).ok,true);
});
test('an abruptly stopped server restores an unfinished game paused',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-crash-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const dbPath=path.join(dir,'game.sqlite');
  const child=spawn(process.execPath,['-e',`require('./server/server.cjs').createServer({port:0,dbPath:process.argv[1],cardDelay:2}).then(s=>console.log(s.url))`,dbPath],{cwd:process.cwd(),stdio:['ignore','pipe','pipe']});
  t.after(()=>child.kill());const url=await new Promise((resolve,reject)=>{child.stdout.once('data',d=>resolve(d.toString().trim()));child.once('error',reject);});
  const h=await client(t,url),g=await client(t,url);const made=await h.request({type:'create',name:'H'});await g.request({type:'join',code:made.view.code,name:'G'});const hv=await h.request({type:'sync'});await h.request({type:'approve',guest:hv.view.pending[0].id});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});await done;
  const exited=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGKILL');await exited;
  const restarted=await server(t,dbPath),back=await client(t,restarted.url,h.token);
  assert.equal((await back.request({type:'sync'})).view.phase,'paused');
});
test('a disconnected host is replaced without changing seats or reclaiming control on return',async t=>{
  const {s,h,g}=await lobby(t,{hostGrace:40});
  const gv=(await g.request({type:'sync'})).view;
  const transferred=waitView(g.c,v=>v.host===gv.you);h.c.disconnect();const v=await transferred;
  assert.equal(v.players.length,2);assert.equal(v.players[0].online,false);
  const returned=await client(t,s.url,h.token);assert.equal((await returned.request({type:'sync'})).view.host,gv.you);
});
test('host pause stops a live turn immediately and resumes the same decision',async t=>{
  const {h,g}=await lobby(t,{cardDelay:2});await start(h,g);const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await done;
  assert.equal((await g.request({type:'break'})).ok,false);
  const paused=await h.request({type:'break'});assert.equal(paused.ok,true);assert.equal(paused.view.phase,'paused');assert.equal(paused.view.actor,v.actor);
  assert.equal((await h.request({type:'resume'})).view.phase,'turn');
});
test('leaving transfers host immediately, preserves the playing seat, and permits reconnect',async t=>{
  const {s,h,g}=await lobby(t,{cardDelay:2});await start(h,g);
  const guest=(await g.request({type:'sync'})).view;
  const left=await h.request({type:'leave'});assert.equal(left.ok,true);
  const v=(await g.request({type:'sync'})).view;assert.equal(v.host,guest.you);assert.equal(v.players.length,2);
  const back=await client(t,s.url,h.token);assert.equal((await back.request({type:'sync'})).view.players.length,2);
});
test('an empty room expires and its old invitation cannot reclaim a seat',async t=>{
  const {s,h,g}=await lobby(t,{roomLifetime:50});const code=(await h.request({type:'sync'})).view.code;
  h.c.disconnect();g.c.disconnect();await new Promise(resolve=>setTimeout(resolve,90));
  const back=await client(t,s.url,h.token);assert.equal((await back.request({type:'sync'})).view.status,'home');
  assert.equal((await back.request({type:'join',code,name:'Host'})).ok,false);
  assert.equal((await back.request({type:'create',name:'New game'})).ok,true);
});
test('ten players can run three boards, see only eligible public cards, and conserve all 1000 chips',async t=>{
  const s=await createServer({port:0,cardDelay:2});t.after(()=>s.close());const players=[];for(let i=0;i<10;i++)players.push(await client(t,s.url));
  const h=players[0],made=await h.request({type:'create',name:'P1'});
  for(let i=1;i<10;i++){await players[i].request({type:'join',code:made.view.code,name:'P'+(i+1)});const v=(await h.request({type:'sync'})).view;await h.request({type:'approve',guest:v.pending[0].id});}
  for(const p of players)await p.request({type:'ready',ready:true});await h.request({type:'start'});
  // Only animation time is accelerated; all actions use real connections and poker rules.
  const wait=predicate=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>{h.c.off('view',listener);reject(Error('Game did not advance'));},25000);function listener(v){if(predicate(v)){clearTimeout(timer);h.c.off('view',listener);resolve(v);}}h.c.on('view',listener);});
  let done=wait(v=>v.phase==='turn');await h.request({type:'deal'});let v=await done;
  const identities=await Promise.all(players.map(async p=>({p,id:(await p.request({type:'sync'})).view.you})));
  for(let i=0;i<10;i++){
    const actor=identities.find(x=>x.id===v.actor).p,av=(await actor.request({type:'sync'})).view;
    await actor.request({type:'bet',id:'all-'+i,revision:av.revision,action:i===0?'raise':'call',...(i===0?{amount:100}:{})});v=(await h.request({type:'sync'})).view;
  }
  assert.equal(v.phase,'vote');for(const p of players)await p.request({type:'vote',count:3});
  v=(await h.request({type:'sync'})).view;
  for(let stage=0;stage<9;stage++){const before=(await h.request({type:'sync'})).view.revision;done=wait(x=>x.phase!=='dealing'&&x.revision>before);await h.request({type:'deal'});v=await done;}
  assert.equal(v.phase,'result');assert.deepEqual(v.boards.map(b=>b.length),[5,5,5]);assert.equal(v.players.reduce((sum,p)=>sum+p.chips,0),1000);
  assert.equal(new Set([...v.boards.flat(),...v.players.flatMap(p=>p.cards)]).size,35);
});
test('failed persistence rejects a bet, pauses play, and can retry without changing chip totals',async t=>{
  const {DatabaseSync}=require('node:sqlite');const database=new DatabaseSync(':memory:');
  const {h,g}=await lobby(t,{database,cardDelay:2});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await done;
  const actor=v.actor===v.you?h:g;
  database.exec('PRAGMA query_only=ON');
  const failed=await actor.request({type:'bet',action:'call',id:'save-failure',revision:v.revision});assert.equal(failed.ok,false);
  const stopped=(await h.request({type:'sync'})).view;assert.equal(stopped.phase,'save-error');assert.equal(stopped.pot,v.pot);
  database.exec('PRAGMA query_only=OFF');
  assert.equal((await h.request({type:'retry-save'})).view.phase,'paused');
  assert.equal((await h.request({type:'resume'})).ok,true);
  assert.equal((await actor.request({type:'bet',action:'call',id:'save-failure',revision:v.revision})).view.pot,4);
});
test('a finished game returns to the same lobby with everyone unready for a fresh game',async t=>{
  const ranks='23456789TJQKA',suits='cdhs',prefix=['As','Ks','Ah','Kh','8c','2c','4d','6h','9c','8s','Tc','Jd'];
  const deck=[...prefix,...[...ranks].flatMap(r=>[...suits].map(s=>r+s)).filter(c=>!prefix.includes(c))];
  const {h,g}=await lobby(t,{cardDelay:2,shuffleDeck:()=>deck});await h.request({type:'configure',config:{format:'tournament'}});await start(h,g);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});let v=await done;
  const actor=v.actor===v.you?h:g,other=actor===h?g:h,av=(await actor.request({type:'sync'})).view;
  await actor.request({type:'bet',id:'all',revision:av.revision,action:'raise',amount:100});const ov=(await other.request({type:'sync'})).view;await other.request({type:'bet',id:'call',revision:ov.revision,action:'call'});
  await h.request({type:'vote',count:1});await g.request({type:'vote',count:1});
  for(let i=0;i<3;i++){const before=(await h.request({type:'sync'})).view.revision;const end=waitView(h.c,x=>x.phase!=='dealing'&&x.revision>before);await h.request({type:'deal'});v=await end;}
  assert.deepEqual(v.players.map(p=>p.ranks),[['One pair'],['One pair']]);
  assert.equal(v.gameOver,true);assert.equal((await g.request({type:'lobby'})).ok,false);
  const reset=await h.request({type:'lobby'});assert.equal(reset.ok,true);assert.equal(reset.view.code,v.code);assert.ok(reset.view.players.every(p=>!p.ready));
  assert.equal((await h.request({type:'start'})).ok,false);
  const again=await start(h,g);assert.equal(again.view.players.reduce((sum,p)=>sum+p.chips,0)+again.view.pot,200);
});
test('guidance is a host-controlled lobby setting and each player gets only their own explanation',async t=>{
  const {h,g}=await lobby(t,{cardDelay:2});assert.equal((await g.request({type:'guidance',enabled:false})).ok,false);
  assert.equal((await h.request({type:'guidance',enabled:false})).ok,true);await start(h,g);
  assert.equal((await h.request({type:'guidance',enabled:true})).ok,false);
  const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});const v=await done;assert.equal(v.guidance,null);
});
test('a malicious hostname cannot bypass origin checks by matching its own Origin header',async t=>{
  const s=await server(t);const c=io(s.url,{reconnection:false,transports:['websocket'],extraHeaders:{Host:'attacker.example',Origin:'http://attacker.example'}});t.after(()=>c.disconnect());
  const outcome=await new Promise(resolve=>{c.once('connect',()=>resolve('connected'));c.once('connect_error',()=>resolve('rejected'));});assert.equal(outcome,'rejected');
});

test('command bursts are bounded without applying extra room changes',async t=>{
  const s=await server(t),h=await client(t,s.url);
  await h.request({type:'create',name:'Host'});
  const replies=await Promise.all(Array.from({length:125},()=>h.request({type:'sync'})));
  assert.ok(replies.some(r=>!r.ok&&/Too many requests/.test(r.error)));
  assert.ok(replies.filter(r=>r.ok).every(r=>r.view.players.length===1));
});


test('repeated invitation guesses are limited and never expose the lobby',async t=>{
  const {s}=await lobby(t),stranger=await client(t,s.url);
  const replies=[];for(let i=0;i<6;i++)replies.push(await stranger.request({type:'join',code:'NOTAROOM',name:'Stranger'}));
  assert.ok(replies.every(r=>!r.ok));assert.match(replies.at(-1).error,/Too many join attempts/);
  assert.ok(replies.every(r=>!r.view?.players));
});


test('only the host can delete a room; seated and pending guests see closure and old commands cannot affect a new room',async t=>{
  const {s,h,g}=await lobby(t),pending=await client(t,s.url);
  const old=(await h.request({type:'sync'})).view.code;
  await pending.request({type:'join',code:old,name:'Waiting'});
  assert.equal((await g.request({type:'delete-room'})).ok,false);
  const closedGuest=waitView(g.c,v=>v.status==='closed'),closedPending=waitView(pending.c,v=>v.status==='closed');
  const deleted=await h.request({type:'delete-room'});assert.equal(deleted.ok,true);assert.equal(deleted.view.status,'closed');
  await Promise.all([closedGuest,closedPending]);
  const made=await h.request({type:'create',name:'Host again'});assert.equal(made.ok,true);assert.notEqual(made.view.code,old);
  assert.equal((await h.request({type:'delete-room',roomCode:old})).ok,false);
  assert.equal((await h.request({type:'ready',ready:true,roomCode:old})).ok,false);
  assert.equal((await g.request({type:'join',code:old,name:'Friend'})).ok,false);
  assert.equal((await h.request({type:'sync'})).view.code,made.view.code);
});

test('deleting during a deal is durable across restart and prevents further card events',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-delete-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dbPath=path.join(dir,'room.sqlite'),s=await createServer({port:0,dbPath,cardDelay:20});
  const h=await client(t,s.url),g=await client(t,s.url);const made=await h.request({type:'create',name:'H'});
  await g.request({type:'join',code:made.view.code,name:'G'});await h.request({type:'approve',guest:(await h.request({type:'sync'})).view.pending[0].id});
  await start(h,g);await h.request({type:'deal'});
  assert.equal((await h.request({type:'delete-room'})).ok,true);
  await new Promise(r=>setTimeout(r,100));assert.equal((await h.request({type:'sync'})).view.status,'home');
  await s.close();const again=await server(t,dbPath),back=await client(t,again.url,h.token);
  assert.equal((await back.request({type:'sync'})).view.status,'home');
  assert.equal((await back.request({type:'join',code:made.view.code,name:'H'})).ok,false);
  assert.equal((await back.request({type:'create',name:'H'})).ok,true);
});
test('failed room deletion keeps the room recoverable without reporting closure',async t=>{
  const {DatabaseSync}=require('node:sqlite'),database=new DatabaseSync(':memory:');
  const {h,g}=await lobby(t,{database});database.exec('PRAGMA query_only=ON');
  const deleted=await h.request({type:'delete-room'});assert.equal(deleted.ok,false);assert.equal(deleted.view.status,'lobby');
  assert.equal((await g.request({type:'sync'})).view.status,'lobby');
  database.exec('PRAGMA query_only=OFF');await h.request({type:'retry-save'});
  assert.equal((await h.request({type:'delete-room'})).view.status,'closed');
});
test('last explicit lobby departure closes pending invitations while disconnection preserves the room',async t=>{
  const s=await server(t),h=await client(t,s.url),g=await client(t,s.url);
  const made=await h.request({type:'create',name:'Host'});await g.request({type:'join',name:'Waiting',code:made.view.code});
  h.c.disconnect();const back=await client(t,s.url,h.token);
  assert.equal((await back.request({type:'sync'})).view.code,made.view.code);
  const closed=waitView(g.c,v=>v.status==='closed');
  assert.equal((await back.request({type:'leave'})).view.status,'closed');await closed;
  assert.equal((await g.request({type:'create',name:'New host'})).ok,true);
});

test('laptop home serves local modes and shared design assets without publishing server files',async t=>{
  const s=await server(t),home=await fetch(s.url+'/');
  assert.match(await home.text(),/lan-home.js/);
  for(const file of ['/new-game','/simulation','/styles/app.css','/styles/tabletop.css','/styles/paper.png','/styles/pocket-mark.svg','/scripts/home.js','/scripts/presentation.js','/fonts/InterVariable.woff2','/favicon.svg'])assert.equal((await fetch(s.url+file)).status,200,file);
  for(const file of ['/server/data/room.sqlite','/package.json','/.scratch/online-layout/plan.md','/assets/../../server/server.cjs'])assert.equal((await fetch(s.url+file)).status,404,file);
});

test('shared table metadata exposes deal destinations and counts without hidden card identities',async t=>{
  const {h,g}=await lobby(t,{cardDelay:5});await start(h,g);
  const dealt=waitView(g.c,v=>v.event?.kind==='hole'&&v.event.player!==v.players.findIndex(p=>p.id===v.you));
  await h.request({type:'deal'});const v=await dealt;
  assert.equal(v.event.card,null);assert.equal(typeof v.remaining,'number');assert.equal(typeof v.button,'number');
  assert.ok(v.players.every(p=>typeof p.seated==='boolean'));assert.equal(v.deck,undefined);assert.equal(typeof v.burns,'number');
  assert.equal(v.players[v.event.player].cards.every(c=>c===null),true);
});

test('host configures stacks, blinds and clock while guests can only read the rules',async t=>{
 const {h,g}=await lobby(t);
 assert.equal((await g.request({type:'configure',config:{startingStack:300}})).ok,false);
 const configured=await h.request({type:'configure',config:{format:'tournament',startingStack:300,levelMinutes:5,clockSeconds:90}});
 assert.equal(configured.ok,true);assert.equal(configured.view.config.clockSeconds,90);
 await h.request({type:'ready',ready:true});await g.request({type:'ready',ready:true});
 const start=await h.request({type:'start'});assert.equal(start.view.players.reduce((n,p)=>n+p.chips,0)+start.view.pot,600);
 assert.equal((await h.request({type:'configure',config:{startingStack:500}})).ok,false);
 assert.equal((await g.request({type:'request-chips'})).ok,false);
});

test('ordinary turns have no deadline; eligible callers start the selected clock',async t=>{
 let now=100000;
 const {h,g}=await lobby(t,{cardDelay:1,now:()=>now});
 await h.request({type:'configure',config:{clockSeconds:90}});
 await h.request({type:'ready',ready:true});await g.request({type:'ready',ready:true});await h.request({type:'start'});await h.request({type:'deal'});
 await new Promise(r=>setTimeout(r,30));
 let v=(await h.request({type:'sync'})).view;assert.equal(v.phase,'turn');assert.equal(v.deadline,null);
 const actor=v.actor===v.you?h:g,other=actor===h?g:h;
 assert.equal((await other.request({type:'call-clock',actor:v.actor,revision:v.revision})).ok,false);
 now+=30000;
 assert.equal((await actor.request({type:'call-clock',actor:v.actor,revision:v.revision})).ok,false);
 const called=await other.request({type:'call-clock',actor:v.actor,revision:v.revision});
 assert.equal(called.ok,true);assert.equal(called.view.deadline,now+90000);
 assert.equal((await other.request({type:'call-clock',actor:v.actor,revision:v.revision})).ok,false);
});

test('dealer-only host starts two playing seats without receiving private cards',async t=>{
 const {s,h,g}=await lobby(t,{cardDelay:1});const third=await client(t,s.url);
 assert.equal((await h.request({type:'host-role',dealerOnly:true})).ok,true);
 let v=(await h.request({type:'sync'})).view;
 await third.request({type:'join',code:v.code,name:'Third'});v=(await h.request({type:'sync'})).view;
 await h.request({type:'approve',guest:v.pending[0].id});
 await g.request({type:'ready',ready:true});await third.request({type:'ready',ready:true});
 const started=await h.request({type:'start'});assert.equal(started.ok,true);assert.equal(started.view.players.length,2);
 assert.equal(started.view.players.some(p=>p.id===started.view.you),false);
 await h.request({type:'deal'});await new Promise(r=>setTimeout(r,30));
 v=(await h.request({type:'sync'})).view;assert.equal(v.guidance,null);assert.equal(v.legal,null);
 assert.ok(v.players.every(p=>p.cards.every(c=>c===null)));
 assert.equal((await h.request({type:'bet',id:'illegal',action:'fold',revision:v.revision})).ok,false);
});

test('Casual chip approval and ready late entry change only the next hand',async t=>{
 const {s,h,g}=await lobby(t,{cardDelay:1});await h.request({type:'ready',ready:true});await g.request({type:'ready',ready:true});await h.request({type:'start'});
 const fresh=await client(t,s.url);let v=(await h.request({type:'sync'})).view;
 assert.equal((await fresh.request({type:'join',code:v.code,name:'Late'})).ok,true);
 v=(await h.request({type:'sync'})).view;
 assert.equal((await h.request({type:'approve',guest:v.pending[0].id})).ok,true);
 assert.equal((await fresh.request({type:'ready',ready:true})).ok,true);
 assert.equal((await g.request({type:'request-chips'})).ok,true);
 assert.equal((await g.request({type:'request-chips'})).ok,false);
 const gid=(await g.request({type:'sync'})).view.you;
 assert.equal((await h.request({type:'chips-decision',guest:gid,approve:true})).ok,true);
 assert.equal((await h.request({type:'chips-decision',guest:gid,approve:true})).ok,false);
 v=(await h.request({type:'sync'})).view;assert.equal(v.players.length,2);assert.equal(v.players.reduce((n,p)=>n+p.chips,0)+v.pot,200);
 await h.request({type:'deal'});await new Promise(r=>setTimeout(r,30));v=(await h.request({type:'sync'})).view;
 const actor=v.actor===v.you?h:g;await actor.request({type:'bet',id:'fold-for-entry',revision:v.revision,action:'fold'});
 v=(await h.request({type:'next-hand'})).view;
 assert.equal(v.players.length,3);assert.equal(v.players.reduce((n,p)=>n+p.chips,0)+v.pot,400);
 assert.equal(v.ledger.filter(e=>e.kind==='Added').length,1);assert.equal(v.ledger.filter(e=>e.kind==='Joined').length,1);
});

test('break requests merge for ten seconds and a host grant freezes tournament time',async t=>{
 let now=500000;const {h,g}=await lobby(t,{cardDelay:1,now:()=>now});
 await h.request({type:'configure',config:{format:'tournament',levelMinutes:5}});
 await h.request({type:'ready',ready:true});await g.request({type:'ready',ready:true});await h.request({type:'start'});
 now+=60000;let v=(await g.request({type:'request-break'})).view;
 assert.equal(v.breakNotice.expiresAt,now+10000);assert.equal(v.elapsed,60000);
 assert.equal((await g.request({type:'request-break'})).ok,false);
 assert.equal((await g.request({type:'break-decision',approve:true})).ok,false);
 v=(await h.request({type:'break-decision',approve:true})).view;assert.equal(v.phase,'paused');
 now+=120000;v=(await h.request({type:'sync'})).view;assert.equal(v.elapsed,60000);
 v=(await h.request({type:'resume'})).view;assert.equal(v.phase,'ready-to-deal');
 now+=10000;v=(await h.request({type:'sync'})).view;assert.equal(v.elapsed,70000);
});

test('Casual departure releases its place at settlement even when only one funded player remains',async t=>{
 const {s,h,g}=await lobby(t,{cardDelay:1});await start(h,g);
 const done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});let v=await done;
 const actor=v.actor===v.you?h:g,other=actor===h?g:h;
 await actor.request({type:'leave'});v=(await other.request({type:'sync'})).view;
 assert.equal(v.phase,'result');assert.equal(v.players.filter(p=>!p.vacant).length,1);
 assert.equal(v.ledger.filter(e=>e.kind==='Left').length,1);
 assert.equal(v.players.reduce((n,p)=>n+p.chips,0),101);
 assert.equal(v.canDealNextHand,false);
 const fresh=await client(t,s.url);await fresh.request({type:'join',code:v.code,name:'Replacement'});
 v=(await other.request({type:'sync'})).view;await other.request({type:'approve',guest:v.pending[0].id});assert.equal((await other.request({type:'sync'})).view.canDealNextHand,false);
 await fresh.request({type:'ready',ready:true});
 assert.equal((await other.request({type:'sync'})).view.canDealNextHand,true);
 v=(await other.request({type:'next-hand'})).view;
 assert.equal(v.players.filter(p=>!p.vacant).length,2);assert.equal(v.players.reduce((n,p)=>n+p.chips,0)+v.pot,201);
});

test('a host pause during dealing stops before another card leaves the deck',async t=>{
 const {h,g}=await lobby(t,{cardDelay:40});await start(h,g);
 const first=waitView(h.c,v=>v.phase==='dealing'&&v.remaining===51);await h.request({type:'deal'});const before=await first;
 const paused=waitView(h.c,v=>v.phase==='paused');assert.equal((await h.request({type:'break'})).ok,true);
 const after=await paused;assert.equal(after.remaining,before.remaining);
});

test('zero-chip Casual players can request chips after losing an all-in and return next hand',async t=>{
 const prefix=['As','Ks','Ah','Kh','8c','2c','4d','6h','9c','8s','Tc','Jd'];const deck=[...prefix,...[...'23456789TJQKA'].flatMap(r=>[...'cdhs'].map(s=>r+s)).filter(c=>!prefix.includes(c))];
 const {h,g}=await lobby(t,{cardDelay:1,shuffleDeck:()=>deck});await start(h,g);
 let done=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});let v=await done;
 const actor=v.actor===v.you?h:g,other=actor===h?g:h;
 await actor.request({type:'bet',id:'all-for-rebuy',revision:v.revision,action:'raise',amount:100});v=(await other.request({type:'sync'})).view;await other.request({type:'bet',id:'call-for-rebuy',revision:v.revision,action:'call'});
 await h.request({type:'vote',count:1});await g.request({type:'vote',count:1});
 for(let i=0;i<3;i++){const rev=(await h.request({type:'sync'})).view.revision;done=waitView(h.c,v=>v.phase!=='dealing'&&v.revision>rev);await h.request({type:'deal'});v=await done;}
 assert.equal(v.gameOver,false);assert.equal(v.canDealNextHand,false);const loser=v.players.find(p=>p.chips===0);assert.ok(loser);
 const lost=loser.id===v.you?h:g;assert.equal((await lost.request({type:'request-chips'})).ok,true);
 assert.equal((await h.request({type:'chips-decision',guest:loser.id,approve:true})).ok,true);
 assert.equal((await h.request({type:'sync'})).view.canDealNextHand,true);
 v=(await h.request({type:'next-hand'})).view;assert.equal(v.players.filter(p=>p.seated).length,2);assert.equal(v.players.reduce((n,p)=>n+p.chips,0)+v.pot,300);
});

test('expired break requests cannot pause play and do not extend when another player asks',async t=>{
 let now=100000;const {h,g}=await lobby(t,{now:()=>now});await start(h,g);
 const first=await g.request({type:'request-break'});now+=5000;
 const combined=await h.request({type:'request-break'});assert.equal(combined.view.breakNotice.expiresAt,first.view.breakNotice.expiresAt);assert.equal(combined.view.breakNotice.players.length,2);
 now+=5001;const rejected=await h.request({type:'break-decision',approve:true});assert.equal(rejected.ok,false);assert.equal(rejected.view.phase,'ready-to-deal');assert.equal(rejected.view.breakNotice,null);assert.match(rejected.view.breakFeedback.text,/expired/);
});

test('approved chip additions survive server restart and cannot be approved or applied twice',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'poker-addition-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const dbPath=path.join(dir,'room.sqlite');let s=await createServer({dbPath,port:0,cardDelay:1});
 const h=await client(t,s.url),g=await client(t,s.url),created=await h.request({type:'create',name:'H'});
 await g.request({type:'join',code:created.view.code,name:'G'});let v=(await h.request({type:'sync'})).view;await h.request({type:'approve',guest:v.pending[0].id});await start(h,g);
 await g.request({type:'request-chips'});const gid=(await g.request({type:'sync'})).view.you;await h.request({type:'chips-decision',guest:gid,approve:true});await s.close();
 s=await createServer({dbPath,port:0,cardDelay:1});t.after(()=>s.close());const back=await client(t,s.url,h.token),friend=await client(t,s.url,g.token);
 assert.deepEqual((await back.request({type:'sync'})).view.approvedChips,[gid]);
 assert.equal((await back.request({type:'chips-decision',guest:gid,approve:true})).ok,false);
 await back.request({type:'resume'});const dealt=waitView(back.c,x=>x.phase==='turn');await back.request({type:'deal'});v=await dealt;
 await (v.actor===v.you?back:friend).request({type:'bet',action:'fold',revision:v.revision,id:'finish-restored'});
 v=(await back.request({type:'next-hand'})).view;assert.equal(v.players.reduce((n,p)=>n+p.chips,0)+v.pot,300);assert.equal(v.ledger.filter(e=>e.kind==='Added').length,1);
 assert.equal((await back.request({type:'next-hand'})).ok,false);
});

test('a player leaving during a break folds on resume before asking anyone to act',async t=>{
 const {h,g}=await lobby(t,{cardDelay:1});await start(h,g);
 const dealt=waitView(h.c,v=>v.phase==='turn');await h.request({type:'deal'});let v=await dealt;
 const actor=v.actor===v.you?h:g,other=actor===h?g:h;
 await h.request({type:'break'});await actor.request({type:'leave'});
 const resumed=await other.request({type:'resume'});assert.equal(resumed.ok,true);assert.equal(resumed.view.phase,'result');
 assert.equal(resumed.view.players.filter(p=>!p.vacant).length,1);assert.equal(resumed.view.ledger.filter(e=>e.kind==='Left').length,1);
});

test('break outcome feedback expires ten seconds after the host decision',async t=>{
 let now=100000;const {h,g}=await lobby(t,{now:()=>now});await start(h,g);
 await g.request({type:'request-break'});const reply=await h.request({type:'break-decision',approve:false});
 assert.equal(reply.view.breakFeedback.expiresAt,110000);
 now=110001;assert.equal((await g.request({type:'sync'})).view.breakFeedback,null);
});
