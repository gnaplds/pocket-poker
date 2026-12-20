const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function page(token=null,reduced=true,search=''){
  let address='/online'+search;
  const events={},sent=[],documentEvents={},workers=[];
  class Element{constructor(tag){this.tag=tag;this.style={};this.dataset={};this.classList={add(){},remove(){},toggle(){}};this.children=[];this.textContent='';}set innerHTML(s){this.textContent=s.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<')+' '+Array.from(s.matchAll(/aria-label="([^"]+ of (?:hearts|spades|clubs|diamonds))"/g),m=>m[1]).join(' ');this.children=[];}showModal(){this.open=true;}close(){this.open=false;}focus(){}append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;}querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tag===tag?[c]:[]),...c.querySelectorAll(tag)]);}setAttribute(){}addEventListener(){}}
  const ids=Object.fromEntries(['content','status','error','pocket-app','settings-panel','confirm-action','winner-popup','requests-panel'].map(id=>[id,new Element('div')]));
  const socket={connected:true,on:(e,fn)=>events[e]=fn,connect(){},timeout(){return this;},emit:(event,c)=>sent.push(c)};
  class Worker{constructor(){workers.push(this);}postMessage(data){this.data=data;}terminate(){this.stopped=true;}}
  const windowEvents={};
  const context={Preferences:{get:()=>({tens:'10',positions:true}),reduced:()=>reduced},setTimeout,clearTimeout,Worker,addEventListener:(event,fn)=>windowEvents[event]=fn,document:{documentElement:new Element('html'),body:new Element('body'),querySelector:()=>null,querySelectorAll:()=>[],getElementById:id=>{const scan=e=>e.id===id?e:e.children.map(scan).find(Boolean);return ids[id]||Object.values(ids).map(scan).find(Boolean);},createElement:tag=>new Element(tag),addEventListener:(event,fn)=>documentEvents[event]=fn},localStorage:{getItem:()=>token,setItem(){}},io:()=>socket,location:{search,href:'http://localhost'+address},history:{pushState(){},back(){},replaceState(state,title,url){address=url;}},URL,URLSearchParams,crypto:require('node:crypto').webcrypto,setInterval:()=>0,clearInterval(){},confirm:()=>true};
  vm.createContext(context);for(const f of ['web/scripts/presentation.js','web/scripts/equity-bars.js','server/public/online.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context);
  return {address:()=>address,field:context.document.getElementById,back:()=>windowEvents.popstate(),welcome:v=>events.welcome({token:'saved-guest',view:v}),blur:()=>windowEvents.blur(),render:v=>events.view(v),buttons:()=>[...ids.content.querySelectorAll('button'),...['settings-panel','confirm-action','winner-popup','requests-panel'].flatMap(id=>ids[id].open?ids[id].querySelectorAll('button'):[])],sent,workers,interrupt:()=>{context.document.hidden=true;documentEvents.visibilitychange();},text:()=>{const read=e=>[e.textContent,...e.children.map(read)].join(' ');return read(ids.content)+' '+['settings-panel','confirm-action','winner-popup','requests-panel'].filter(id=>ids[id].open).map(id=>read(ids[id])).join(' ');}};
}
test('lobby exposes Ready and host Start; active turns expose confirmed legal betting actions',()=>{
  const p=page(),players=[{id:'a',name:'A',ready:false},{id:'b',name:'B',ready:true}];
  p.render({status:'lobby',you:'a',host:'a',code:'ABC',players,pending:[]});
  const ready=p.buttons().find(b=>b.textContent==='Ready');assert.ok(ready);ready.onclick();assert.equal(p.sent.at(-1).type,'ready');
  p.render({status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,stage:'preflop',revision:2,actor:'a',pot:3,boards:[[]],players:players.map(x=>({...x,chips:18,cards:x.id==='a'?['Ah','Kd']:[null,null]})),legal:{owed:1,call:1,min:4,max:20,canRaise:true}});
  const call=p.buttons().find(b=>b.textContent==='Call 1');assert.ok(call);call.onclick();p.buttons().find(b=>b.textContent==='Confirm call').onclick();assert.equal(p.sent.at(-1).action,'call');assert.equal(p.sent.at(-1).revision,2);
});

test('private guidance conceals on interruption and paused hosts can resume or retry saving',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'paused',hand:1,stage:'flop',boards:[['2c','3h','4s']],pot:4,players:[{id:'a',name:'A',chips:18,cards:['Ah','Kd']},{id:'b',name:'B',chips:18,cards:[null,null]}],guidance:{category:'High card',description:'Ace high',cards:[],draws:[]}};
  p.render({...v,phase:'turn'});assert.match(p.text(),/Ace high/);
  p.render(v);assert.ok(p.buttons().some(b=>b.textContent==='Resume game'));assert.doesNotMatch(p.text(),/Ace high/);
  p.interrupt();assert.doesNotMatch(p.text(),/Ace high/);
  p.render({...v,phase:'save-error'});assert.ok(p.buttons().some(b=>b.textContent==='Retry saving'));
});

test('all-in equity uses only public hands and boards, and stops during dealing',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'ready-to-deal',hand:1,stage:'flop',publicCards:true,boards:[['2c','3h','4s']],pot:40,players:[{id:'a',name:'A',chips:0,cards:['Ah','Kd']},{id:'b',name:'B',chips:0,cards:['Qs','Qh']},{id:'c',name:'C',chips:18,cards:[null,null],folded:true}]};
  p.render(v);assert.equal(p.workers.length,1);assert.deepEqual(JSON.parse(JSON.stringify(p.workers[0].data.input.hands)),[['Ah','Kd'],['Qs','Qh']]);
  assert.deepEqual(JSON.parse(JSON.stringify(p.workers[0].data.input.dead)),[]);
  p.render({...v,phase:'dealing'});assert.equal(p.workers[0].stopped,true);
});


test('reopening a private game and losing window focus conceal cards until explicitly shown',()=>{
  const p=page('saved-guest'),v={status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,stage:'preflop',actor:'b',boards:[[]],pot:3,players:[{id:'a',name:'A',chips:19,cards:['Ah','Kd']},{id:'b',name:'B',chips:18,cards:[null,null]}],guidance:{category:'High card',description:'Ace high',cards:[],draws:[]}};
  p.welcome(v);p.buttons().find(b=>b.textContent==='Return to room')?.onclick();assert.doesNotMatch(p.text(),/A of hearts|Ace high/);
  p.buttons().find(b=>b.textContent==='Show my cards').onclick();assert.match(p.text(),/A of hearts/);
  p.blur();assert.doesNotMatch(p.text(),/A of hearts|Ace high/);
  p.render({...v,publicCards:true});assert.match(p.text(),/A of hearts/);
});

test('cancelled equity cannot return stale percentages, including after Calculate again',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'ready-to-deal',hand:1,stage:'flop',publicCards:true,boards:[['2c','3h','4s']],pot:40,players:[{id:'a',name:'A',chips:0,cards:['Ah','Kd']},{id:'b',name:'B',chips:0,cards:['Qs','Qh']}]};
  p.render(v);const old=p.workers[0];
  p.buttons().find(b=>b.textContent==='Cancel equity').onclick();
  const reply={data:{result:{exact:true,done:true,completed:990,total:990,players:[{equity:.25},{equity:.75}]}}};
  old.onmessage(reply);assert.match(p.text(),/Cancelled/);assert.doesNotMatch(p.text(),/25.0%/);
  p.buttons().find(b=>b.textContent==='Calculate again').onclick();old.onmessage(reply);assert.doesNotMatch(p.text(),/25.0%/);
  p.workers.at(-1).onmessage(reply);assert.match(p.text(),/25.0%/);
});

test('public all-in seats label their current hand separately for each board',()=>{
  const p=page();p.render({status:'game',you:'a',host:'a',code:'ABC',phase:'ready-to-deal',hand:1,stage:'flop',publicCards:true,boards:[['2c','3h','4s'],['Qd','8h','9s']],pot:40,players:[{id:'a',name:'A',chips:0,cards:['Ah','Kd'],ranks:['High card','High card']},{id:'b',name:'B',chips:0,cards:['Qs','Qh'],ranks:['One pair','Three of a kind']}]});
  assert.match(p.text(),/A · One pair/);assert.match(p.text(),/B · Three of a kind/);
});

test('public cards remain visible while the player can reopen concealed hand guidance',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'vote',hand:1,stage:'preflop',publicCards:true,boards:[[]],pot:40,players:[{id:'a',name:'A',chips:0,cards:['Ah','Ad']},{id:'b',name:'B',chips:0,cards:['Qs','Qh']}],guidance:{category:'Starting hand',description:'Pocket aces.',cards:[],draws:[]}};
  p.welcome(v);p.buttons().find(b=>b.textContent==='Return to room')?.onclick();assert.match(p.text(),/A of hearts/);assert.doesNotMatch(p.text(),/Pocket aces/);
  const show=p.buttons().find(b=>b.textContent==='Show hand details');assert.ok(show);show.onclick();assert.match(p.text(),/Pocket aces/);
  p.blur();assert.doesNotMatch(p.text(),/Pocket aces/);assert.match(p.text(),/A of hearts/);
});


test('room settings conceal private cards and deletion requires a matching confirmation',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,stage:'preflop',revision:2,actor:'a',pot:3,boards:[[]],players:[{id:'a',name:'A',chips:19,cards:['Ah','Kd']},{id:'b',name:'B',chips:18,cards:[null,null]}],legal:{owed:1,call:1,min:4,max:20,canRaise:true}};
  p.render(v);p.buttons().find(b=>b.id==='online-settings').onclick();assert.doesNotMatch(p.text(),/A of hearts/);
  p.buttons().find(b=>b.textContent==='Delete room').onclick();assert.equal(p.sent.length,0);assert.match(p.text(),/unfinished hand and its pot/);
  p.buttons().find(b=>b.textContent==='Cancel').onclick();assert.equal(p.sent.length,0);
  p.buttons().find(b=>b.textContent==='Delete room').onclick();
  p.buttons().filter(b=>b.textContent==='Delete room').at(-1).onclick();
  assert.equal(p.sent.at(-1).type,'delete-room');assert.equal(p.sent.at(-1).roomCode,'ABC');
});

test('a server turn change dismisses an unsubmitted confirmation instead of betting for a stale turn',()=>{
  const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,stage:'preflop',revision:2,actor:'a',pot:4,boards:[[]],players:[{id:'a',name:'A',chips:18,cards:['Ah','Kd']},{id:'b',name:'B',chips:18,cards:[null,null]}],legal:{owed:0,call:0,min:4,max:20,canRaise:true}};
  p.render(v);p.buttons().find(b=>b.textContent==='Check').onclick();assert.ok(p.buttons().some(b=>b.textContent==='Confirm check'));
  p.render({...v,phase:'paused',actor:null,revision:2});assert.equal(p.buttons().some(b=>b.textContent==='Confirm check'),false);assert.equal(p.sent.length,0);
});

test('public results explain eligible best-five hands beside exact payout amounts',()=>{
  const p=page();p.render({status:'game',you:'a',host:'a',code:'ABC',phase:'result',hand:1,stage:'complete',pot:0,publicCards:true,boards:[['2c','3c','4c','5c','9d']],players:[{id:'a',name:'A',chips:40,award:40,contribution:20,cards:['Ac','Kd'],resultHands:[{category:'Straight flush',description:'Five-high straight flush.',cards:['Ac','2c','3c','4c','5c'].map(card=>({card,defining:true,source:'Board',role:'Makes hand'}))}]},{id:'b',name:'B',chips:0,award:0,contribution:20,cards:['Qh','Qs'],resultHands:[{category:'One pair',description:'Pair of queens.',cards:[],draws:[]}]}],pots:[{amount:40,shares:[{amount:40,winners:[0],awards:[{player:0,amount:40}]}]}]});
  assert.match(p.text(),/Five-high straight flush/);assert.match(p.text(),/A receives 40/);assert.match(p.text(),/No pot won/);
  assert.match(p.text(),/Pot breakdown/);assert.match(p.text(),/−20 chips/);
});

test('break outcome feedback is readable without opening Settings',()=>{
 const p=page();assert.doesNotThrow(()=>p.render({status:'home',you:'a',breakFeedback:{players:['a'],text:'Request expired—play continues.'}}));
});

 test('lobby explains readiness and keeps admission decisions inside Requests',()=>{
 const p=page(),v={status:'lobby',you:'a',host:'a',code:'ABC',players:[{id:'a',name:'A',ready:true},{id:'b',name:'B',ready:false}],pending:[{id:'c',name:'C'}]};
 p.render(v);assert.match(p.text(),/1 of 2 ready/);assert.match(p.text(),/Waiting for B/);
 assert.ok(p.buttons().some(b=>b.textContent==='Copy invitation'));assert.equal(p.buttons().some(b=>b.textContent==='Approve player'),false);
 p.buttons().find(b=>b.textContent==='Requests · 1').onclick();assert.match(p.text(),/Join requests/);assert.ok(p.buttons().some(b=>b.textContent==='Approve player'));
 p.buttons().find(b=>b.textContent==='Close requests').onclick();assert.equal(p.buttons().some(b=>b.textContent==='Approve player'),false);
 });

test('Requests conceal a private hand and browser Back returns without leaving',()=>{
 const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,actor:'a',legal:{owed:1,call:1,min:4,max:100,canRaise:true},stage:'preflop',pot:3,boards:[[]],pending:[],players:[{id:'a',name:'A',chips:99,cards:['Ah','Kd']},{id:'b',name:'B',chips:98,cards:[null,null]}]};
 p.render(v);assert.match(p.text(),/A of hearts/);p.buttons().find(b=>b.textContent==='View table').onclick();p.buttons().find(b=>b.textContent==='Requests · 0').onclick();
 assert.doesNotMatch(p.text(),/A of hearts/);p.back();assert.equal(p.buttons().some(b=>b.textContent==='Close requests'),false);assert.doesNotMatch(p.text(),/A of hearts/);assert.equal(p.sent.length,0);
});

test('own hole cards stay face down until hole-card dealing finishes',()=>{
 const p=page(),v={status:'game',you:'a',host:'a',code:'ABC',phase:'dealing',hand:1,stage:'dealing',pot:3,boards:[[]],players:[{id:'a',name:'A',chips:99,cards:['Ah','Kd']},{id:'b',name:'B',chips:98,cards:[null,null]}]};
 p.render(v);assert.doesNotMatch(p.text(),/A of hearts|K of diamonds/);
 p.render({...v,phase:'ready-to-deal',stage:'preflop'});assert.match(p.text(),/A of hearts/);
});
test('shared room controls follow the table and precede betting history',()=>{
 const p=page();p.render({status:'game',you:'a',host:'a',code:'ABC',phase:'ready-to-deal',hand:1,stage:'preflop',pot:3,boards:[[]],players:[{id:'a',name:'Alice',chips:99,cards:['Ah','Kd']},{id:'b',name:'Bob',chips:98,cards:[null,null]}],history:[{stage:'preflop',player:0,text:'Small blind 1'}]});
 const text=p.text();assert.ok(text.indexOf('Alice')<text.indexOf('Pause game'));assert.ok(text.indexOf('Pause game')<text.indexOf('Betting history'));
});

 test('the last hole-card flight finishes before the destination reveals',async()=>{
 const p=page(null,false),v={status:'game',you:'a',host:'a',code:'ABC',phase:'ready-to-deal',hand:1,stage:'preflop',pot:3,boards:[[]],event:{kind:'hole'},eventAt:Date.now(),cardDelay:100,players:[{id:'a',name:'A',chips:99,cards:['Ah','Kd']},{id:'b',name:'B',chips:98,cards:[null,null]}]};
 p.render(v);assert.doesNotMatch(p.text(),/A of hearts|K of diamonds/);await new Promise(r=>setTimeout(r,110));assert.match(p.text(),/A of hearts/);
 });

test('CasualBack and Settings give the same seat-release warning before leaving',()=>{
 const p=page();
 p.render({status:'game',you:'a',host:'b',config:{format:'casual',startingStack:100},code:'ABC',phase:'turn',hand:1,stage:'preflop',actor:'b',boards:[[]],pot:3,players:[{id:'a',name:'Ivy',chips:99,cards:['Ah','Kd']},{id:'b',name:'Sam',chips:98,cards:[null,null]}]});
 p.back();
 assert.match(p.text(),/Ivy.*seat.*released/i);
 assert.doesNotMatch(p.text(),/stays reserved/);
 p.buttons().find(b=>b.textContent==='Cancel').onclick();
 p.buttons().find(b=>b.id==='online-settings').onclick();
 p.buttons().find(b=>b.textContent==='Leave room').onclick();
 assert.match(p.text(),/Ivy.*seat.*released/i);
 assert.equal(p.sent.length,0);
});

const actingHost=()=>({status:'game',you:'a',host:'a',code:'ABC',phase:'turn',hand:1,stage:'preflop',actor:'a',pot:3,boards:[[]],players:[{id:'a',name:'A',chips:19,cards:['Ah','Kd']},{id:'b',name:'B',chips:18,cards:[null,null]}],legal:{owed:1,call:1,min:4,max:20,canRaise:true}});
test('HostBreak is actionable from the host turn and disappears on expiry',()=>{
 const p=page(),v=actingHost();
 v.breakNotice={players:['b'],expiresAt:Date.now()+10000};
 p.render(v);
 const shortcut=p.buttons().find(b=>b.textContent.startsWith('Break requested'));
 assert.ok(shortcut);shortcut.onclick();
 assert.match(p.text(),/Grant break\? B/);
 p.buttons().find(b=>b.textContent==='Grant break').onclick();
 assert.equal(p.sent.at(-1).type,'break-decision');
 v.breakNotice.expiresAt=Date.now()-1;p.render(v);
 assert.doesNotMatch(p.text(),/Grant break/);
});

test('LobbyPriority shows requests before collapsed rules and reserves primary styling for enabled actions',()=>{
 const p=page(),v={status:'lobby',you:'a',host:'a',code:'ABC',config:{format:'casual',startingStack:100,clockSeconds:30},players:[{id:'a',name:'Alex',ready:false}],pending:[{id:'b',name:'B'}]};
 p.render(v);
 assert.match(p.text(),/Requests · 1.*Edit rules/);
 assert.match(p.text(),/one more player/i);
 const start=()=>p.buttons().find(b=>b.textContent==='Start game');
 assert.ok(start().disabled);assert.doesNotMatch(start().className||'',/primary/);
 v.players.push({id:'b',name:'B',ready:true});v.players[0].ready=true;v.pending=[];p.render(v);
 assert.ok(!start().disabled);assert.match(start().className,/primary/);
});

test('NextDeal shows a recovery action until the server reports two funded seats',()=>{
 const p=page(),v={...actingHost(),phase:'result',actor:null,canDealNextHand:false,pots:[],pending:[],history:[],config:{format:'casual',startingStack:100}};
 v.players[0].award=3;v.players[1].vacant=true;v.players[1].chips=0;v.players[1].folded=true;
 p.render(v);
 assert.doesNotMatch(p.text(),/Next hand/);
 assert.match(p.text(),/Invite player/);
 v.pending=[{id:'c',name:'Chris'}];p.render(v);assert.match(p.text(),/Review requests/);
 v.canDealNextHand=true;p.render(v);assert.match(p.text(),/Next hand/);
 assert.doesNotMatch(p.text(),/Waiting for at least two/);
});

test('ExpiredInvite clears the old code and URL while preserving the entered name',()=>{
 const p=page(null,true,'?room=XYZ');
 p.render({status:'home'});
 const name=p.field('online-name');name.value='Drew';name.oninput();
 assert.equal(p.field('online-code').value,'XYZ');
 p.render({status:'closed'});
 assert.equal(p.field('online-code').value,'');
 assert.equal(p.address(),'/online');
 assert.equal(p.field('online-name').value,'Drew');
 assert.equal(p.buttons().find(b=>b.className==='primary').textContent,'Create room');
});

test('SingleReturn keeps just one turn shortcut above a short online table',()=>{
 const p=page();p.render(actingHost());
 p.buttons().find(b=>b.textContent==='View table').onclick();
 const returns=p.buttons().filter(b=>b.textContent==='Return to your turn');
 assert.equal(returns.length,1);returns[0].onclick();
 assert.match(p.text(),/Show my cards/);
});
