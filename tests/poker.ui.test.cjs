const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');

// A DOM/animation boundary double: checks event wiring, not browser layout or touch input.
function page(saved=null,workerAvailable=true,saveFails=false,initialPath='/',preferences=null,sessionStorage=undefined){
  const html=require('./load-page.cjs')();
  let reloads=0;
  const ids=new Map(),workers=[],flights=[],scrolls=[],windowEvents={},documentEvents={},intervals=[];
  class Element {
    constructor(){this.style={};this.dataset={};this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.classList={add(){},remove(){}};this.textContent='';}
    set innerHTML(value){
      this.markup=value;
      this.children=[];
      for(const tag of value.matchAll(/<[^>]+(?:\bid="[^"]+"|\bdata-[\w-]+="[^"]*")[^>]*>/g)){
        const el=new Element();el.parentElement=this;el.hidden=/\shidden(?:\s|>)/.test(tag[0]);el.disabled=/\sdisabled(?:\s|>)/.test(tag[0]);el.value=tag[0].match(/\bvalue="([^"]*)"/)?.[1]||'';
        for(const [,key,val] of tag[0].matchAll(/\bdata-([\w-]+)="([^"]*)"/g)){el.dataset[key]=val;el.dataset[key.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=val;}
        const id=tag[0].match(/\bid="([^"]+)"/)?.[1];if(id)ids.set(id,el);
        this.children.push(el);
      }
    }
    get innerHTML(){return this.markup||'';}
    get firstElementChild(){const el=new Element();el.markup=this.markup;return el;}
    addEventListener(event,listener){this["on"+event]=listener;}
    setAttribute(){}
    querySelectorAll(selector){const key=selector.match(/^\[data-([\w-]+)\]$/)?.[1];return key?(this.children||[]).filter(el=>key in el.dataset):[];}
    querySelector(){return null;}
    insertAdjacentHTML(position,markup){this.innerHTML=position==='afterbegin'?markup+this.innerHTML:this.innerHTML+markup;}
    append(){}
    remove(){this.removed=true;}
    focus(){}
    scrollIntoView(options){scrolls.push({element:this,options,saved});}
    setPointerCapture(){}
    showModal(){this.open=true;}
    close(){this.open=false;}
    getBoundingClientRect(){return {left:10,top:10,width:40,height:56};}
    getAnimations(){return this.animations||[];}
    animate(){
      let resolve,reject;
      const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});
      const animation={finished,finish:resolve,cancel:()=>reject(Object.assign(new Error('Cancelled'),{name:'AbortError'}))};
      this.animations=[animation];flights.push(this);return animation;
    }
  }
  const document={documentElement:new Element(),querySelector:()=>null,body:new Element(),hidden:false,createElement:()=>new Element(),getElementById:id=>ids.get(id),
    querySelectorAll:selector=>selector==='[data-name]'?ids.get('name-editor').querySelectorAll(selector):selector.includes('.ghost')?flights.filter(el=>!el.removed):[],addEventListener:(type,fn)=>{(documentEvents[type]??=[]).push(fn);}};
  document.body.innerHTML=html;
  for(const [,id,body] of html.matchAll(/<script id="([^"]+)">([\s\S]*?)<\/script>/g))ids.get(id).textContent=body;
  ids.get('speed').value='1';ids.get('player-count').value='2';ids.get('betting-mode').checked=true;
  const browser=require('./history.cjs')(initialPath,windowEvents);
  class TestWorker{constructor(url){this.url=url;if(!workerAvailable)throw Error('Worker unavailable');workers.push(this);}postMessage(data){this.request=data;}terminate(){this.terminated=true;}}
  const media={matches:true,addEventListener(){}};
  const ctx=vm.createContext({sessionStorage,Worker:TestWorker,Blob,URL,document,crypto:webcrypto,matchMedia:()=>media,localStorage:{getItem:key=>key==='pocket-poker-preferences-v1'?preferences:saved,setItem:(key,value)=>{if(saveFails)throw Error("Storage full");if(key==='pocket-poker-preferences-v1')preferences=value;else saved=value;}},window:{history:browser.history,location:browser.location,addEventListener:(type,fn)=>{(windowEvents[type]??=[]).push(fn);},scrollTo(options){scrolls.push({options,saved});}},setTimeout,clearTimeout,setInterval:fn=>intervals.push(fn),clearInterval:()=>{}});
  for(const [,script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))vm.runInContext(script,ctx);
  return {browser,media,intervals,get preferences(){return preferences;},get reloads(){return reloads;},ids,workers,flights,scrolls,windowEvents,documentEvents,document,get saved(){return saved;}};
}

function savedFlop(reveal='hold',guidance=true,situation='flop',cards='6h 2c 7h 3d 4s 8h 9c Kh'){
  const html=require('./load-page.cjs')(),ctx=vm.createContext({});
  for(const id of ['poker-engine','poker-session'])vm.runInContext(html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)</script>'))[1],ctx);
  const prefix=cards.split(' '),deck=[...prefix,...ctx.Poker.fullDeck().filter(c=>!prefix.includes(c))],M=ctx.Match;
  let s=M.start(['Alex','Blair'],deck,0,reveal,guidance);
  for(let i=0;i<4;i++)s=M.command(s,{type:'deal'});
  s=M.command(M.command(s,{type:'continue'}),{type:'ready'});s=M.command(s,{type:'bet',action:'call'});
  s=M.command(s,{type:'ready'});s=M.command(s,{type:'bet',action:'check'});s=M.command(s,{type:'continue'});
  for(let i=0;i<4;i++)s=M.command(s,{type:'deal'});
  s=M.command(M.command(s,{type:'continue'}),{type:'ready'});
  if(situation==='allin'){s=M.command(s,{type:'bet',action:'raise',amount:18});s=M.command(s,{type:'ready'});s=M.command(s,{type:'bet',action:'call'});}
  if(situation==='call')s=M.command(s,{type:'bet',action:'raise',amount:6});
  if(situation==='river'){
    while(M.view(s).boards[0].length<5){
      const phase=M.view(s).phase;
      s=M.command(s,phase==='turn'?{type:'bet',action:'check'}:{type:phase==='handoff'?'ready':phase==='public'?'continue':'deal'});
    }
    s=M.command(M.command(s,{type:'continue'}),{type:'ready'});
    s=M.command(s,{type:'bet',action:'check'});
  }
  return M.save(s);
}

test('whole-chip slider updates one combined action without committing chips and resets on handoff',()=>{
 const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const before=p.saved,slider=ids.get('mp-amount'),button=ids.get('raise-action');
 assert.match(app.innerHTML,/type="range" min="2" max="18" step="1"/);
 assert.equal(app.querySelectorAll('[data-bet]').filter(e=>['raise','all'].includes(e.dataset.bet)).length,1);
 for(const [index,label] of [[2,'Bet 2'],[3,'Bet 3'],[9,'Bet 9'],[17,'Bet 17'],[18,'All-in 18']]){
  slider.value=String(index);slider.oninput();assert.equal(button.textContent,label);assert.equal(p.saved,before);
  assert.equal(button.dataset.bet,index===18?'all':'raise');
 }
 slider.value='2';slider.oninput();button.onclick();
 assert.match(ids.get('action-description').textContent,/bet 2 chips/);
 ids.get('action-cancel').onclick();assert.equal(slider.value,'2');
 button.onclick();ids.get('action-confirm').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.equal(ids.get('mp-amount').value,'4');assert.equal(ids.get('raise-action').textContent,'Raise to 4');
});

test('chip and fold actions require confirmation, conceals guidance, and commits only once',()=>{
 for(const action of ['fold','call','raise','all']){
  const p=page(savedFlop('tap',true,action==='call'?'call':'flop')),{ids}=p,app=ids.get('pocket-app');
  ids.get('resume-game').onclick();
  app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  ids.get('peek-button').onclick();ids.get('mp-amount').value=action==='all'?'18':'3';ids.get('mp-amount').oninput();
  const before=JSON.parse(p.saved).moves.length;
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet===action).onclick();
  assert.equal(ids.get('confirm-action').open,true);
  assert.equal(ids.get('private-guidance').innerHTML,'');
  assert.equal(JSON.parse(p.saved).moves.length,before);
  assert.match(ids.get('action-description').textContent,action==='all'?/18 chips/:action==='fold'?/give up this hand/i:action==='check'?/without adding chips/:action==='raise'?/3 chips/:/6 chips/);
  ids.get('action-cancel').onclick();assert.equal(ids.get('confirm-action').open,false);
  assert.equal(JSON.parse(p.saved).moves.length,before);
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet===action).onclick();
  ids.get('action-confirm').onclick();ids.get('action-confirm').onclick();
  assert.equal(JSON.parse(p.saved).moves.length,before+1);
  assert.doesNotMatch(app.innerHTML,/You have/);
 }
 const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();
 const before=JSON.parse(p.saved).moves.length;
 p.windowEvents.blur.forEach(fn=>fn());ids.get('action-confirm').onclick();
 assert.equal(ids.get('confirm-action').open,false);assert.equal(JSON.parse(p.saved).moves.length,before);
 assert.match(app.innerHTML,/Pass to/);
});

test('showdown groups each player in a collapsible section and celebrates a hand once',()=>{
 const p=page(savedFlop('hold',true,'river')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='check').onclick();
 ids.get('action-confirm').onclick();
 assert.doesNotMatch(app.innerHTML,/class="hand-confetti"|player-result|receives/);
 assert.match(app.innerHTML,/Pot 4/);
 p.windowEvents.blur.forEach(fn=>fn());
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='showdown').onclick();
 assert.equal((app.innerHTML.match(/class="player-result" open/g)||[]).length,1);assert.match(app.innerHTML,/Pot breakdown/);
 assert.equal((app.innerHTML.match(/<details class="player-result"/g)||[]).length,2);
 assert.match(app.innerHTML,/<summary><strong>Alex/);assert.match(app.innerHTML,/<summary><strong>Blair/);
 assert.match(app.innerHTML,/class="hand-confetti" aria-hidden="true"/);
 p.windowEvents.blur.forEach(fn=>fn());assert.doesNotMatch(app.innerHTML,/class="hand-confetti"/);
});

test('Peek events show and remove all private guidance without replacing the held control',()=>{
 for(const hide of ['onpointerup','onpointercancel','onlostpointercapture','onblur','onkeyup','action','blur','visibilitychange','pagehide','navigation']){
  const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');
  const nav=()=>app.querySelectorAll('[data-nav]').find(el=>el.dataset.nav==='modes').onclick();
  const command=type=>app.querySelectorAll('[data-command]').find(el=>el.dataset.command===type).onclick();
  ids.get('resume-game').onclick();command('ready');
  ids.get('details-toggle').onclick();
  const button=ids.get('peek-button');
  if(hide==='onkeyup')button.onkeydown({key:' ',preventDefault(){}});
  else button.onpointerdown({button:0,pointerId:1,preventDefault(){}});
  assert.equal(ids.get('peek-button'),button);
  assert.match(ids.get('private-guidance').innerHTML,/Open-ended straight draw/);
  assert.match(ids.get('private-guidance').innerHTML,/One more heart completes a flush/);
  assert.match(ids.get('private-guidance').innerHTML,/defining/);
  if(hide==='action')command('hide');
  else if(hide==='navigation')ids.get('save-leave').onclick();
  else if(hide==='visibilitychange'){p.document.hidden=true;p.documentEvents.visibilitychange.forEach(fn=>fn());}
  else if(['blur','pagehide'].includes(hide))p.windowEvents[hide].forEach(fn=>fn());
  else button[hide]({key:' ',preventDefault(){}});
  if(hide.startsWith('on'))assert.equal(ids.get('private-guidance').innerHTML,'');
  else assert.doesNotMatch(app.innerHTML,/You have|One more heart|Draw card/);
 }
 for(const enabled of [true,false]){
  const {ids}=page(savedFlop('tap',enabled)),app=ids.get('pocket-app');
  ids.get('resume-game').onclick();
  app.querySelectorAll('[data-command]').find(el=>el.dataset.command==='ready').onclick();
  if(enabled)ids.get('details-toggle').onclick();
  ids.get('peek-button').onclick();
  assert.equal(ids.get('private-guidance').innerHTML.includes('Flush draw'),enabled);
  ids.get('peek-button').onclick();assert.equal(ids.get('private-guidance').innerHTML,'');
 }
});

test('Simulation walkthroughs remain wired and leaving during card flight completes without a stuck control',async()=>{
  const {ids,flights,media}=page();
  const app=ids.get('pocket-app');
  app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();
  app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
  await ids.get('guide-next').onclick();
  await ids.get('guide-next').onclick();
  assert.equal(ids.get('remaining').textContent,44);
  assert.match(ids.get('notice').textContent,/Stage complete/);
  media.matches=false;
  const playback=ids.get('play').onclick();
  assert.equal(flights.length,1);
  ids.get('simulation-menu').onclick();
  await playback;
  assert.equal(ids.get('simulation').hidden,true);
  assert.equal(ids.get('remaining').textContent,43);
  assert.equal(ids.get('shuffle').disabled,false);
  assert.ok(flights.every(el=>el.removed));
  app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
  media.matches=true;
  const shuffle=ids.get('shuffle').onclick();
  const confirmed=ids.get('sim-confirm-yes').onclick();
  ids.get('simulation-menu').onclick();
  await confirmed;await shuffle;
  assert.equal(ids.get('remaining').textContent,52);
  assert.equal(ids.get('shuffle').disabled,false);
});

test('all-in seats show public cards through voting and interruptions without public guidance',()=>{
 const p=page(savedFlop('tap',true,'allin')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 const table=()=>app.innerHTML.match(/<section class="mp-oval[\s\S]*?<\/section>/)[0];
 assert.match(table(),/mp-hole-1-0[^>]+aria-label="6 of hearts"/);
 assert.match(table(),/mp-hole-0-0[^>]+aria-label="2 of clubs"/);
 assert.match(app.innerHTML,/Hole cards are public/);
 assert.doesNotMatch(app.innerHTML,/All hole cards are hidden|You have|receives/);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 ids.get('details-toggle').onclick();ids.get('peek-button').onclick();assert.match(ids.get('private-guidance').innerHTML,/You have/);
 ids.get('peek-button').onclick();assert.equal(ids.get('private-guidance').innerHTML,'');
 assert.equal(ids.get('peek-button').textContent,'Show guidance');
 p.windowEvents.blur.forEach(fn=>fn());
 assert.match(table(),/mp-hole-1-0[^>]+aria-label="6 of hearts"/);
 assert.doesNotMatch(app.innerHTML,/You have|receives|All hole cards are hidden/);
});

test('table action labels and colors change only after confirmation',()=>{
 const p=page(savedFlop('tap',true,'call')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 assert.match(app.innerHTML,/mp-seat action-blue/);assert.match(app.innerHTML,/Raise to 6|Bet 6/);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='call').onclick();
 assert.doesNotMatch(app.innerHTML,/mp-seat action-green/);
 ids.get('action-cancel').onclick();assert.doesNotMatch(app.innerHTML,/mp-seat action-green/);
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='call').onclick();ids.get('action-confirm').onclick();
 assert.match(app.innerHTML,/mp-seat action-green/);assert.match(app.innerHTML,/mp-seat action-blue/);
 assert.match(app.innerHTML,/class="seat-note">Call 6/);
});

test('short stacks show a single all-in raise or only a legal call',()=>{
 for(const facingBet of [false,true]){
  const raw=JSON.parse(savedFlop('tap',true,facingBet?'call':'flop'));
  raw.seed.stacks=[3,37];
  if(!facingBet)raw.moves.push({type:'bet',action:'check'});
  const p=page(JSON.stringify(raw)),{ids}=p,app=ids.get('pocket-app');
  ids.get('resume-game').onclick();
  app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  assert.match(app.innerHTML,/type="range" min="1" max="1" step="1" value="1" disabled/);
  if(facingBet){
   assert.equal(ids.get('raise-action').textContent,'Raise unavailable');
   assert.match(app.innerHTML,/id="raise-action" data-bet="raise" disabled/);
   app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='call').onclick();
   assert.match(ids.get('action-description').textContent,/call 1 chip/);
  }else{
   assert.equal(ids.get('raise-action').textContent,'All-in 1');
   assert.match(app.innerHTML,/class="chip-adjust" hidden/);assert.doesNotMatch(ids.get("raise-selection").innerHTML,/total this round/);
   ids.get('raise-action').onclick();assert.match(ids.get('action-description').textContent,/all-in with your remaining 1 chip/);
  }
 }
});

test('all-in UI updates categories, board results and street history, then shows one dismissible winner popup',async()=>{
 const p=page(savedFlop('tap',false,'allin')),{ids}=p,app=ids.get('pocket-app');
 const cmd=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
 ids.get('resume-game').onclick();
 assert.match(app.innerHTML,/class="seat-rank">High card/);
 for(let i=0;i<2;i++){cmd('ready');app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='2').onclick();}
 assert.match(app.innerHTML,/A: High card/);assert.match(app.innerHTML,/B: High card/);
 assert.equal(ids.get('winner-popup').open,undefined);
 for(let i=0;i<2;i++){
  const before=p.saved,scrollCount=p.scrolls.length;
  cmd('continue');
  assert.equal(p.scrolls.length,scrollCount+1);
  assert.equal(JSON.parse(p.scrolls.at(-1).saved).moves.length,JSON.parse(before).moves.length);
  assert.equal(p.scrolls.at(-1).options.behavior,'instant');
  assert.equal(p.scrolls.at(-1).options.top,0);
  await new Promise(setImmediate);
 }
 assert.match(app.innerHTML,/id="board-verdict-0"/);assert.doesNotMatch(app.innerHTML,/id="board-verdict-1"/);
 assert.match(app.innerHTML,/Pot 40/);assert.equal(ids.get('winner-popup').open,undefined);
 for(let i=0;i<2;i++){
  const before=p.saved,scrollCount=p.scrolls.length;
  cmd('continue');
  assert.equal(p.scrolls.length,scrollCount+1);
  assert.equal(JSON.parse(p.scrolls.at(-1).saved).moves.length,JSON.parse(before).moves.length);
  assert.equal(p.scrolls.at(-1).options.behavior,'instant');
  assert.equal(p.scrolls.at(-1).options.top,0);
  await new Promise(setImmediate);
 }
 assert.match(app.innerHTML,/id="board-verdict-1"/);assert.doesNotMatch(app.innerHTML,/data-command="showdown"/);
 assert.match(app.innerHTML,/<h3>Preflop<\/h3>/);assert.match(app.innerHTML,/<h3>River · B<\/h3>/);
 assert.match(app.innerHTML,/No betting/);assert.equal(ids.get('winner-popup').open,true);
 assert.doesNotMatch(app.innerHTML,/<details class="(?:public-history|history-round)"/);
 assert.match(app.innerHTML,/class="mp-seat seat-winner /);
 assert.match(ids.get("winner-summary").innerHTML,/No change/);
 assert.match(app.innerHTML,/Received 20 · Contributed 20/);
 assert.match(ids.get('winner-summary').innerHTML,/Board A/);
 assert.match(ids.get('winner-summary').innerHTML,/Board B/);
 assert.match(app.innerHTML,/Awarded 40/);
 const completed=p.saved;ids.get('winner-review').onclick();assert.equal(ids.get('winner-popup').open,false);assert.equal(p.saved,completed);
 p.windowEvents.blur.forEach(fn=>fn());assert.equal(ids.get('winner-popup').open,false);
});

test('fold-win popup preserves private cards and completed-hand resume does not replay it',()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();ids.get('action-confirm').onclick();
 assert.equal(ids.get('winner-popup').open,true);assert.match(ids.get('winner-summary').innerHTML,/Everyone else folded/);assert.doesNotMatch(ids.get('winner-summary').innerHTML,/data-suit/);assert.match(app.innerHTML,/class="fold-marker"/);
 assert.doesNotMatch(app.innerHTML,/class="seat-rank"|id="board-verdict|class="player-result"/);
 ids.get('winner-review').onclick();
 const resumed=page(p.saved),home=resumed.ids.get('pocket-app');
 resumed.ids.get('resume-game').onclick();
 assert.notEqual(resumed.ids.get('winner-popup').open,true);assert.match(home.innerHTML,/Hand complete/);
});

test('a tied normal hand keeps results private until Showdown and announces both recipients',()=>{
 const p=page(savedFlop('hold',false,'river','2d 3d 4h 5h 6d Ac Kc Qc 7d Jc 8d Tc')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='check').onclick();ids.get('action-confirm').onclick();
 assert.doesNotMatch(app.innerHTML,/id="board-verdict|class="seat-rank"/);assert.notEqual(ids.get('winner-popup').open,true);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='showdown').onclick();
 assert.match(app.innerHTML,/<strong>Blair &amp; Alex<\/strong> tie<\/div><span class="payout-amount">4 chips<\/span>/);
 assert.ok(app.innerHTML.indexOf('aria-label="Clockwise seats"')<app.innerHTML.indexOf('id="hand-result-title"'));
 assert.ok(app.innerHTML.indexOf('id="hand-result-title"')<app.innerHTML.indexOf('aria-label="Betting history"'));
 assert.equal(ids.get('winner-title').textContent,'Hand results');
 assert.match(ids.get('winner-summary').innerHTML,/<strong>Alex<\/strong>.*No change.*Received 2/);
 assert.match(ids.get('winner-summary').innerHTML,/Royal flush/);
 assert.equal((ids.get('winner-summary').innerHTML.match(/class="card /g)||[]).length,5);
 assert.match(ids.get('winner-summary').innerHTML,/<strong>Blair<\/strong>.*No change.*Received 2/);
});

test('setup offers ten named seats and preserves names when changing table size',()=>{
 const p=page(),app=p.ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();
 assert.match(app.innerHTML,/>10<\/option>/);
 p.ids.get('mp-name-0').value='Robin';
 p.ids.get('mp-count').value='10';p.ids.get('mp-count').onchange();
 assert.equal(p.ids.get('mp-name-0').value,'Robin');
 for(let i=1;i<10;i++)assert.equal(p.ids.get('mp-name-'+i).value,'Player '+(i+1));
 assert.match(p.ids.get('setup-names').innerHTML,/Seat 10/);
});
test('Equity card entry disables duplicates, preserves inputs across modes, and leaves saved games untouched',()=>{
 const p=page(savedFlop()),app=p.ids.get('pocket-app'),before=p.saved;
 const nav=mode=>app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav===mode).onclick();
 nav('modes');nav('equity');
 assert.match(app.innerHTML,/Equity calculator/);
 app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset['eq-slot']==='p:0:0').onclick();
 p.ids.get('equity-picker').querySelectorAll('[data-eq-card]').find(e=>e.dataset['eq-card']==='As').onclick();
 p.ids.get('equity-picker').querySelectorAll('[data-eq-card]').find(e=>e.dataset['eq-card']==='Kh').onclick();
 app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset['eq-slot']==='p:1:0').onclick();
 assert.match(p.ids.get('equity-picker').innerHTML,/data-eq-card="As" disabled/);
 p.ids.get('eq-picker-close').onclick();nav('modes');nav('equity');
 assert.match(app.innerHTML,/A of spades/);assert.match(app.innerHTML,/K of hearts/);assert.equal(p.saved,before);
});

function equityPage(workerAvailable=true){
 const p=page(savedFlop(),workerAvailable),app=p.ids.get('pocket-app');
 p.nav=mode=>app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav===mode).onclick();p.nav('modes');p.nav('equity');
 p.pick=(slot,cards)=>{app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset.eqSlot===slot).onclick();for(const c of cards)p.ids.get('equity-picker').querySelectorAll('[data-eq-card]').find(e=>e.dataset.eqCard===c).onclick();};
 p.stage=n=>app.querySelectorAll('[data-eq-stage]').find(e=>e.dataset.eqStage===String(n)).onclick();return p;
}
test('Equity cancels obsolete jobs, ignores late results, retries, and retains completed results',()=>{
 const p=equityPage(),{ids,workers}=p,before=p.saved;
 p.pick('p:0:0',['As','Ad']);p.pick('p:1:0',['Ks','Kd']);assert.equal(workers.length,1);
 const first=workers[0],partial={exact:false,done:false,total:20000,completed:250,players:[{equity:.8,win:.8,tie:0},{equity:.2,win:.2,tie:0}]};
 first.onmessage({data:{id:first.request.id,result:partial}});assert.match(ids.get('eq-result-0').innerHTML,/80.0%/);
 ids.get('eq-cancel').onclick();assert.equal(first.terminated,true);assert.doesNotMatch(ids.get('eq-result-0').innerHTML,/80.0%/);
 first.onmessage({data:{id:first.request.id,result:partial}});assert.doesNotMatch(ids.get('eq-result-0').innerHTML,/80.0%/);
 ids.get('eq-retry').onclick();assert.equal(workers.length,2);
 p.stage(5);assert.equal(workers[1].terminated,true);p.pick('b:0',['2c','3h','7d','9s','Jc']);
 const last=workers.at(-1);assert.equal(last.request.input.board.length,5);
 last.onmessage({data:{id:last.request.id,result:{exact:true,done:true,total:1,completed:1,players:[{equity:1,win:1,tie:0},{equity:0,win:0,tie:0}]}}});
 assert.match(ids.get('eq-result-0').innerHTML,/100.0%/);assert.match(ids.get('eq-result-0').innerHTML,/Winner/);assert.equal(last.terminated,true);
 p.nav('modes');p.nav('equity');assert.match(ids.get('eq-result-0').innerHTML,/100.0%/);assert.equal(p.saved,before);
});
test('Equity removal confirmation and worker failures keep the scenario editable',()=>{
 const p=equityPage(false),{ids}=p,app=ids.get('pocket-app');
 p.stage(5);p.pick('p:0:0',['As','Ad']);p.pick('p:1:0',['Ks','Kd']);p.pick('b:0',['2c','3h','7d','9s','Jc']);
 assert.match(ids.get('eq-status').innerHTML,/could not start/);assert.match(app.innerHTML,/J of clubs/);
 p.stage(3);assert.equal(ids.get('equity-confirm').open,true);ids.get('eq-remove-cancel').onclick();assert.match(app.innerHTML,/J of clubs/);
 p.stage(3);ids.get('eq-remove-confirm').onclick();assert.doesNotMatch(app.innerHTML,/J of clubs/);assert.match(app.innerHTML,/7 of diamonds/);
 ids.get('eq-reset').onclick();ids.get('eq-remove-confirm').onclick();assert.match(app.innerHTML,/data-eq-stage="3" aria-pressed="true"/);assert.doesNotMatch(app.innerHTML,/A of spades/);
});

test('the external worker runs the real evaluator and reports exact results',async()=>{
 const p=equityPage();p.stage(5);p.pick('p:0:0',['As','Ad']);p.pick('p:1:0',['Ks','Kd']);p.pick('b:0',['2c','3h','7d','9s','Jc']);
 const worker=p.workers.at(-1),messages=[],ctx=vm.createContext({crypto:webcrypto,postMessage:data=>messages.push(data)});
 ctx.importScripts=(...paths)=>paths.forEach(path=>vm.runInContext(fs.readFileSync(__dirname+'/../web'+path,'utf8'),ctx));
 vm.runInContext(fs.readFileSync(__dirname+'/../web'+worker.url,'utf8'),ctx);ctx.onmessage({data:worker.request});
 const result=messages.at(-1);assert.equal(result.id,worker.request.id);assert.equal(result.result.players[0].equity,1);assert.equal(result.result.exact,true);
});
test('Equity resets after reload and cancels running work on mode exit without touching multiplayer saves',()=>{
 const p=equityPage(),{ids}=p,before=p.saved;
 p.pick('p:0:0',['As','Ad']);p.pick('p:1:0',['Ks','Kd']);const worker=p.workers.at(-1);
 p.nav('modes');assert.equal(worker.terminated,true);p.nav('equity');assert.match(ids.get('eq-status').innerHTML,/cancelled/);
 assert.match(ids.get('pocket-app').innerHTML,/A of spades/);assert.equal(p.saved,before);
 const reloaded=page(p.saved),app=reloaded.ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='equity').onclick();
 assert.doesNotMatch(app.innerHTML,/A of spades/);assert.match(reloaded.ids.get('eq-status').innerHTML,/Choose two cards/);
});
test('Equity confirms player removal and clearing a card invalidates completed percentages',()=>{
 const p=equityPage(),{ids}=p,app=ids.get('pocket-app');ids.get('eq-count').value='3';ids.get('eq-count').onchange();
 p.pick('p:2:0',['As','Ad']);ids.get('eq-count').value='2';ids.get('eq-count').onchange();
 assert.equal(ids.get('equity-confirm').open,true);ids.get('eq-remove-cancel').onclick();assert.match(app.innerHTML,/A of spades/);
 ids.get('eq-count').value='2';ids.get('eq-count').onchange();ids.get('eq-remove-confirm').onclick();assert.doesNotMatch(app.innerHTML,/A of spades/);
 p.pick('p:0:0',['As','Ad']);p.pick('p:1:0',['Ks','Kd']);const w=p.workers.at(-1);
 w.onmessage({data:{id:w.request.id,result:{exact:false,done:true,completed:20000,total:20000,players:[{equity:.8,win:.8,tie:0},{equity:.2,win:.2,tie:0}]}}});
 assert.match(ids.get('eq-result-0').innerHTML,/80.0%/);
 app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset.eqSlot==='p:0:0').onclick();ids.get('eq-picker-clear').onclick();
 assert.doesNotMatch(ids.get('eq-result-0').innerHTML,/80.0%/);assert.match(ids.get('eq-status').innerHTML,/1 card left · P1, card 1/);
});

async function chooseFourSeats(ids){
 const count=ids.get('player-count');
 count.value='4';
 await count.onchange();
}

test('Simulation deals one street, confirms bets, and pauses before the next street',async()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app'),saved=p.saved;
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 assert.match(ids.get('sim-deal').textContent,/hole cards/);
 await ids.get('sim-deal').onclick();
 assert.equal(ids.get('remaining').textContent,44);
 assert.equal(ids.get('sim-deal').disabled,true);
 assert.match(ids.get('betting-panel').innerHTML,/type="range"/);
 for(let i=0;i<4;i++){
  ids.get('call-check').onclick();assert.equal(ids.get('sim-confirm').open,true);
  assert.equal(ids.get('remaining').textContent,44);
  ids.get('sim-confirm-yes').onclick();
 }
 assert.equal(ids.get('sim-deal').disabled,false);assert.match(ids.get('sim-deal').textContent,/flop/);
 assert.equal(ids.get('remaining').textContent,44);
 await ids.get('sim-deal').onclick();assert.equal(ids.get('remaining').textContent,40);
 assert.equal(p.saved,saved);assert.ok(ids.get('sim-table-start'));assert.ok(p.scrolls.some(s=>s.element===ids.get('sim-table-start')));
});

test('Simulation equity follows visible cards and ignores cancelled or obsolete worker results',async()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app'),saved=p.saved;
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 await ids.get('sim-deal').onclick();
 const w=p.workers.at(-1);assert.ok(w);assert.equal(w.request.visible.hands.length,4);assert.equal('deck' in w.request.visible,false);
 const result={board:0,seats:[0,1,2,3],exact:false,done:false,completed:250,total:20000,players:Array.from({length:4},()=>({equity:.25,win:.25,tie:0}))};
 w.onmessage({data:{id:w.request.id,result}});assert.match(ids.get('sim-equity-seat-0').innerHTML,/25.0%/);
 ids.get('sim-equity-cancel').onclick();assert.equal(w.terminated,true);
 w.onmessage({data:{id:w.request.id,result:{...result,done:true,completed:20000}}});
 assert.doesNotMatch(ids.get('sim-equity-seat-0').innerHTML,/25.0%/);
 ids.get('sim-equity-retry').onclick();const newer=p.workers.at(-1);assert.notEqual(w,newer);
 ids.get('fold').onclick();ids.get('sim-confirm-yes').onclick();assert.equal(newer.terminated,true);
 assert.equal(p.workers.at(-1).request.visible.folded.filter(Boolean).length,1);assert.match(ids.get('players').innerHTML,/class="fold-marker"/);
 assert.equal(ids.get('sim-equity-seat-3').innerHTML,'Folded');assert.equal(p.saved,saved);
 ids.get('simulation-menu').onclick();assert.equal(p.workers.at(-1).terminated,true);
});

test('Simulation fold wins celebrate once and replay asks before discarding an unfinished deal',async()=>{
 const p=page(),{ids}=p,app=ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 await ids.get('sim-deal').onclick();const first=ids.get('players').innerHTML;
 assert.doesNotMatch(ids.get('results').innerHTML,/result-outcome/);
 ids.get('replay').onclick();assert.equal(ids.get('sim-confirm').open,true);
 ids.get('sim-confirm-no').onclick();assert.equal(ids.get('remaining').textContent,44);
 for(let i=0;i<3;i++){ids.get('fold').onclick();ids.get('sim-confirm-yes').onclick();}
 assert.equal(ids.get('sim-winner').open,true);assert.match(ids.get('sim-winner-title').textContent,/wins/);assert.doesNotMatch(ids.get('sim-winner-summary').innerHTML,/data-suit/);
 assert.match(ids.get("results").innerHTML,/Pot breakdown/);assert.match(ids.get("results").innerHTML,/class="player-result" open/);
 assert.match(ids.get('results').innerHTML,/<summary>.*result-outcome.*Won .*chips.*<\/summary>/);
 assert.equal((ids.get('results').innerHTML.match(/No pot won/g)||[]).length,3);
 assert.equal((ids.get('players').innerHTML.match(/seat-loser/g)||[]).length,3);
 ids.get('sim-winner-close').onclick();ids.get('simulation-menu').onclick();
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();assert.equal(ids.get('sim-winner').open,false);
 await ids.get('replay').onclick();assert.equal(ids.get('remaining').textContent,52);
 await ids.get('sim-deal').onclick();assert.equal(ids.get('players').innerHTML,first);
});

test('Simulation all-in runouts pause at every street and finish only after board B',async()=>{
 const p=page(),{ids}=p,app=ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 await ids.get('sim-deal').onclick();
 ids.get('raise-to').value='20';ids.get('raise-to').oninput();assert.match(ids.get('raise').textContent,/All-in/);
 ids.get('raise').onclick();ids.get('sim-confirm-yes').onclick();
 for(let i=0;i<3;i++){ids.get('call-check').onclick();ids.get('sim-confirm-yes').onclick();}
 assert.equal(ids.get('twice').disabled,false);ids.get('twice').onclick();
 for(const remaining of [40,38,36,32,30,28]){
  await ids.get('sim-deal').onclick();assert.equal(ids.get('remaining').textContent,remaining);
  if(remaining!==28)assert.notEqual(ids.get('sim-winner').open,true);
  if(remaining<=36)assert.match(ids.get('boards').innerHTML,/wins|tie/);
 }
 assert.equal(ids.get('sim-winner').open,true);assert.equal(ids.get('sim-deal').disabled,true);
 assert.match(ids.get('sim-history').innerHTML,/Preflop/);assert.match(ids.get('sim-history').innerHTML,/River · B/);assert.match(ids.get('sim-history').innerHTML,/No betting/);
 assert.equal(p.workers.at(-1).request.visible.boards.length,2);
});

test('pausing Simulation disables study playback and cancellation leaves a deal usable',async()=>{
 const p=page(),{ids}=p,app=ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 ids.get('sim-pause').onclick();assert.equal(ids.get('guide-next').disabled,true);assert.equal(ids.get('next').disabled,true);
 ids.get('sim-pause').onclick();await ids.get('sim-deal').onclick();
 const w=p.workers.at(-1);w.onerror();assert.match(ids.get('sim-equity-status').innerHTML,/could not finish/);
 assert.equal(ids.get('call-check').disabled,false);
 ids.get('replay').onclick();ids.get('sim-confirm-no').onclick();assert.equal(ids.get('remaining').textContent,44);
});

test('per-card study controls finish the current partial flop before offering the turn',async()=>{
 const p=page(),{ids}=p,app=ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await chooseFourSeats(ids);
 ids.get('betting-mode').checked=false;await ids.get('betting-mode').onchange();await ids.get('sim-deal').onclick();
 await ids.get('next').onclick();await ids.get('next').onclick();
 assert.match(ids.get('sim-deal').textContent,/Finish flop/);assert.equal(ids.get('twice').disabled,true);
 assert.match(ids.get('sim-equity-status').innerHTML,/completed street/);
 await ids.get('sim-deal').onclick();assert.equal(ids.get('remaining').textContent,40);assert.match(ids.get('sim-deal').textContent,/Deal turn/);
});

test('Simulation and Pass & Play share community board labels and street presentation',async()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 assert.match(app.innerHTML,/class="board-stage">Flop/);
 assert.match(app.innerHTML,/class="board-meta">Hand 1 · Blinds 1\/2/);
 assert.doesNotMatch(app.innerHTML.split('<section id="mp-community"')[0],/Blinds/);
 ids.get('save-leave').onclick();ids.get('home-save').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='simulation').onclick();
 await ids.get('sim-deal').onclick();assert.match(ids.get('stage').innerHTML,/class="board-stage">Preflop/);
 assert.match(ids.get('stage').innerHTML,/class="board-meta">Blinds 1\/2/);
 for(let i=0;i<4;i++){ids.get('call-check').onclick();ids.get('sim-confirm-yes').onclick();}
 await ids.get('sim-deal').onclick();assert.match(ids.get('stage').innerHTML,/class="board-stage">Flop/);
});

test('multiplayer equity uses public hands only and ignores stale results after leaving',()=>{
 const p=page(savedFlop('hold',true,'allin')),{ids,workers}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 const w=workers.at(-1);assert.ok(w);assert.deepEqual(Array.from(w.request.visible.burns),[]);assert.equal(w.request.visible.hands.length,2);
 w.onmessage({data:{id:w.request.id,result:{board:0,seats:[0,1],exact:true,done:true,players:[{equity:.75},{equity:.25}]}}});
 assert.match(ids.get('mp-equity-0').innerHTML,/75.0%/);
 ids.get('save-leave').onclick();ids.get('home-save').onclick();assert.equal(w.terminated,true);
 const normal=page(savedFlop()),a=normal.ids.get('pocket-app');normal.ids.get('resume-game').onclick();assert.equal(normal.workers.length,0);
});

test('Save & Leave confirms before saving and returning home',()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 ids.get('save-leave').onclick();assert.equal(ids.get('home-confirm').open,true);assert.equal(p.reloads,0);
 ids.get('home-cancel').onclick();assert.equal(ids.get('home-confirm').open,false);
 ids.get('save-leave').onclick();ids.get('home-save').onclick();assert.equal(p.browser.location.pathname,'/');assert.equal(p.reloads,0);assert.ok(p.saved);
});

 test('leaving home is blocked when saving fails',()=>{
 const p=page(savedFlop(),true,true),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 ids.get('save-leave').onclick();ids.get('home-save').onclick();assert.equal(p.reloads,0);
 });

test('mode, setup and Equity headers have static branding and a Back action',()=>{
 for(const mode of ['modes','setup','equity']){
  const p=page(),{ids}=p,app=ids.get('pocket-app');
  if(mode!=='setup')app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();
  if(mode!=='modes')app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav===mode).onclick();
  assert.match(app.innerHTML,/pocket-logo header-logo/);
  assert.match(app.innerHTML,/>Back<\/button>/);
  assert.doesNotMatch(app.innerHTML,/<button[^>]*class="brand-small/);
  app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav===(mode==='equity'?'modes':'home')).onclick();assert.notEqual(ids.get('home-confirm').open,true);assert.equal(p.reloads,0);
 }
});


test('Opening leads directly to play or resume, with Study separate',()=>{
 const fresh=page(),app=fresh.ids.get('pocket-app');
 assert.match(app.innerHTML,/>Play together</);assert.match(app.innerHTML,/>Study</);
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();
 assert.match(app.innerHTML,/Your table/);
 const p=page(savedFlop()),home=p.ids.get('pocket-app'),before=p.saved;
 assert.match(home.innerHTML,/>Continue game</);assert.match(home.innerHTML,/>New game</);
 home.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();
 assert.equal(p.saved,before);
 p.ids.get('mp-reveal').value='hold';p.ids.get('mp-guidance').value='on';
 p.ids.get('match-setup').onsubmit({preventDefault(){}});
 assert.equal(p.ids.get('replace-game').open,true);
 p.ids.get('replace-cancel').onclick();assert.equal(p.saved,before);
});

test('Home shows a private save summary and guards unreadable saves from replacement',()=>{
 const home=page(savedFlop()).ids.get('pocket-app');
 assert.match(home.innerHTML,/Hand 1 · 2 players · (Tournament|Casual)/);
 assert.doesNotMatch(home.innerHTML,/Alex|Blair|mini-holes|private-guidance/);
 const p=page('broken save'),app=p.ids.get('pocket-app');
 assert.match(app.innerHTML,/could not be loaded/);
 assert.doesNotMatch(app.innerHTML,/id="resume-game"/);
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();
 p.ids.get('match-setup').onsubmit({preventDefault(){}});
 assert.equal(p.ids.get('replace-game').open,true);
 p.ids.get('replace-cancel').onclick();
 assert.equal(p.saved,'broken save');
});

test('Check waits for confirmation, supports cancellation, and hides private guidance',()=>{
 const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.equal(ids.get('private-guidance').hidden,true);
 ids.get('details-toggle').onclick();ids.get('peek-button').onclick();
 assert.match(ids.get('private-guidance').innerHTML,/You have/);
 const before=JSON.parse(p.saved).moves.length,check=app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='check');
 check.onclick();
 assert.equal(ids.get('confirm-action').open,true);
 assert.equal(ids.get('action-title').textContent,'Check turn?');
 assert.equal(ids.get('action-confirm').textContent,'Check');
 assert.equal(JSON.parse(p.saved).moves.length,before);
 assert.equal(ids.get('private-guidance').innerHTML,'');
 ids.get('action-cancel').onclick();
 assert.equal(JSON.parse(p.saved).moves.length,before);
 check.onclick();ids.get('action-confirm').onclick();ids.get('action-confirm').onclick();
 assert.equal(JSON.parse(p.saved).moves.length,before+1);
 assert.match(app.innerHTML,/Pass to/);assert.doesNotMatch(app.innerHTML,/You have/);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.equal(ids.get('private-guidance').hidden,true);assert.equal(ids.get('private-guidance').innerHTML,'');
});

test('Next hand from winner dialog starts exactly one hand and retains stacks',()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();ids.get('action-confirm').onclick();
 const before=JSON.parse(p.saved);assert.equal(ids.get('winner-continue').textContent,'Next hand');
 ids.get('winner-continue').onclick();ids.get('winner-continue').onclick();
 const after=JSON.parse(p.saved);assert.equal(after.hand,before.hand+1);
 assert.equal(after.seed.stacks.reduce((a,b)=>a+b),40);
 assert.notDeepEqual(after.seed.stacks,[20,20]);assert.equal(ids.get('winner-popup').open,false);
});

function finishedGroup(){
 const html=require('./load-page.cjs')(),ctx=vm.createContext({});
 for(const id of ['poker-engine','poker-session'])vm.runInContext(html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)</script>'))[1],ctx);
 const M=ctx.Match,P=ctx.Poker,prefix='2c As 3d Ah 5c Jc 9s 7h 6c 4d 8c Qs'.split(' '),deck=[...prefix,...P.fullDeck().filter(c=>!prefix.includes(c))];
 let s=M.start(['Alex','Blair','Casey'],deck,1,'tap',false,{format:'tournament',startingStack:20});
 s.seed={deck,stacks:[0,30,30],button:1,sb:1,bb:2};s.game=P.create(3,deck,{...s.seed,manualShowdown:true});
 for(let i=0;i<100&&M.view(s).phase!=='result';i++){
  const v=M.view(s);let c;
  if(v.phase==='turn')c=v.voting?{type:'vote',twice:false}:v.legal.canRaise?{type:'bet',action:'raise',amount:v.legal.max}:{type:'bet',action:v.legal.owed?'call':'check'};
  else c={type:({dealing:'deal',handoff:'ready',public:'continue',showdown:'showdown'})[v.phase]};
  s=M.command(s,c);
 }
 assert.notEqual(M.view(s).winner,null);return M.save(s);
}

test('Restart from a tournament result opens editable setup without replacing the save',()=>{
 const original=finishedGroup(),p=page(original),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 assert.doesNotMatch(app.innerHTML,/Next hand|Rematch/);
 assert.match(app.innerHTML,/id="restart-game"[^>]*>Restart</);
 ids.get('restart-game').onclick();
 assert.equal(p.browser.location.pathname,'/new-game');
 assert.ok(!ids.get('home-confirm').open);
 assert.match(app.innerHTML,/value="Casey"/);
 assert.match(app.innerHTML,/value="tap" selected/);
 assert.match(app.innerHTML,/value="tournament" checked/);
 assert.match(app.innerHTML,/Starting chips <output id="local-rules-stack-value">100</);
 assert.equal(p.saved,original);
});

test('a casual table needs two funded players for Next hand, including queued rebuys or entrants',()=>{
 const raw=JSON.parse(finishedGroup());raw.config.format='casual';
 for(const queued of [{},{additions:[0]},{entrants:['Dana']}]){
   const {ids}=page(JSON.stringify({...raw,...queued}),true,false,'/play');
   const html=ids.get('pocket-app').innerHTML;
   if(Object.keys(queued).length)assert.match(html,/data-command="nextHand"/);
   else assert.match(html,/id="restart-game"/);
 }
});

test('the game logo and settings both conceal cards and ask before saving and leaving',()=>{
 const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 assert.match(app.innerHTML,/<button id="game-home"/);
 const ready=()=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 ready();ids.get('peek-button').onclick();ids.get('game-home').onclick();
 assert.equal(ids.get('home-confirm').open,true);
 assert.match(app.innerHTML,/Pass to/);
 ids.get('home-cancel').onclick();assert.equal(p.browser.location.pathname,'/play');
 ready();ids.get('view-table').onclick();ids.get('game-home').onclick();
 assert.equal(ids.get('home-confirm').open,true);
 ids.get('home-cancel').onclick();ids.get('settings-open').onclick();
 assert.equal(ids.get('settings-table').hidden,false);
 ids.get('tab-display').onclick();assert.equal(ids.get('settings-table').hidden,true);
 ids.get('tab-play').onclick();assert.equal(ids.get('settings-play').hidden,false);
 assert.equal(ids.get('save-leave').hidden,false);
 ids.get('save-leave').onclick();assert.equal(ids.get('settings-panel').open,false);
 assert.equal(ids.get('home-confirm').open,true);ids.get('home-save').onclick();
 assert.equal(p.browser.location.pathname,'/');
 ids.get('resume-game').onclick();assert.match(app.innerHTML,/Pass to/);
});

test('Hand details needs Peek, clears content on collapse, and resets on a private handoff',()=>{
 const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 const command=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
 command('ready');ids.get('details-toggle').onclick();assert.equal(ids.get('private-guidance').innerHTML,'');
 ids.get('peek-button').onclick();assert.match(ids.get('private-guidance').innerHTML,/You have/);
 ids.get('details-toggle').onclick();assert.equal(ids.get('private-guidance').hidden,true);assert.equal(ids.get('private-guidance').innerHTML,'');
 ids.get('details-toggle').onclick();assert.match(ids.get('private-guidance').innerHTML,/You have/);
 command('hide');assert.doesNotMatch(app.innerHTML,/You have/);command('ready');
 assert.equal(ids.get('private-guidance').hidden,true);assert.equal(ids.get('private-guidance').innerHTML,'');
});

test('ten long-named seats use the same private controls and finish a fold hand once',()=>{
 const raw=JSON.parse(savedFlop());raw.names=Array.from({length:10},(_,i)=>'Long player name '+(i+1));raw.initialPlayers=10;raw.chipSupply=200;
 raw.seed={...raw.seed,stacks:Array(10).fill(20),button:0,sb:1,bb:2};raw.moves=Array.from({length:20},()=>({type:'deal'}));raw.phase='public';raw.runChoice=null;raw.voters=null;
 const p=page(JSON.stringify(raw)),{ids}=p,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 const command=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
 assert.match(app.innerHTML,/I’m Long player name 4 · Ready/);
 for(let i=0;i<9;i++){
  command('ready');assert.equal(ids.get('private-guidance').innerHTML,'');
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();ids.get('action-confirm').onclick();
 }
 assert.equal(ids.get('winner-popup').open,true);assert.equal(ids.get('winner-continue').textContent,'Next hand');
 assert.equal((app.innerHTML.match(/aria-label="Seat \d+:/g)||[]).length,10);
 assert.doesNotMatch(app.innerHTML,/public-holes|You have/);
 const before=p.saved;ids.get('winner-review').onclick();assert.equal(p.saved,before);
});

test('direct routes select screens, normalize paths and preserve unreadable saves',()=>{
 for(const [path,text] of [['/new-game','Your table'],['/study','<h2>Study</h2>'],['/equity/','Equity calculator'],['/missing','Page not found']]){
  const p=page(null,true,false,path);assert.match(p.ids.get('pocket-app').innerHTML,new RegExp(text));assert.equal(p.browser.location.pathname,path.replace(/\/$/,'')||'/');
 }
 const sim=page(null,true,false,'/simulation');assert.equal(sim.ids.get('simulation').hidden,false);
 for(const save of [null,'broken save']){const p=page(save,true,false,'/play');assert.equal(p.browser.location.pathname,'/new-game');assert.match(p.ids.get('pocket-app').innerHTML,/No valid saved game/);assert.equal(p.saved,save);}
 const old=page(null,true,false,'/dealing-prototype.html');assert.equal(old.browser.location.pathname,'/');
});
test('direct play restores private handoffs and keeps all-in cards public',()=>{
 const p=page(savedFlop(),true,false,'/play');assert.match(p.ids.get('pocket-app').innerHTML,/Pass to/);assert.doesNotMatch(p.ids.get('pocket-app').innerHTML,/id="peek-button"/);
 const publicGame=page(savedFlop('hold',true,'allin'),true,false,'/play');assert.match(publicGame.ids.get('pocket-app').innerHTML,/Hole cards are public/);
});
test('browser Back cancel retains game entry; confirm leaves; Forward resumes concealed',async()=>{
 const p=page(savedFlop()),{ids,browser}=p;ids.get('resume-game').onclick();assert.equal(browser.location.pathname,'/play');
 browser.history.go(-1);await new Promise(setImmediate);assert.equal(browser.location.pathname,'/play');assert.equal(ids.get('home-confirm').open,true);
 ids.get('home-cancel').onclick();assert.equal(browser.entries.length,2);assert.match(ids.get('pocket-app').innerHTML,/Pass to/);
 browser.history.go(-1);await new Promise(setImmediate);ids.get('home-save').onclick();await new Promise(setImmediate);assert.equal(browser.location.pathname,'/');
 browser.history.go(1);await new Promise(setImmediate);assert.equal(browser.location.pathname,'/play');assert.match(ids.get('pocket-app').innerHTML,/Pass to/);
});
test('browser Back cannot leave a game after a failed save',async()=>{
 const p=page(savedFlop(),true,true);p.ids.get('resume-game').onclick();p.browser.history.go(-1);await new Promise(setImmediate);p.ids.get('home-save').onclick();await new Promise(setImmediate);assert.equal(p.browser.location.pathname,'/play');
});

test('hand rankings opens from Study, supports direct links and returns to Study',()=>{
 const p=page(null,true,false,'/study'),app=p.ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='rankings').onclick();
 assert.equal((app.innerHTML.match(/<details class="ranking-entry">/g)||[]).length,10);
 assert.ok(app.innerHTML.indexOf('Royal flush')<app.innerHTML.indexOf('High card'));
 assert.equal((app.innerHTML.match(/aria-label="Example hand"/g)||[]).length,10);
 assert.equal((app.innerHTML.match(/<summary>[\s\S]*?class="ranking-cards"[\s\S]*?<\/summary>/g)||[]).length,10,'card examples stay inside the always-visible summary');
 assert.match(app.innerHTML,/Suits have equal strength/);
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='modes').onclick();
 assert.match(app.innerHTML,/<h2>Study<\/h2>/);
 assert.match(page(null,true,false,'/hand-rankings').ids.get('pocket-app').innerHTML,/<h2>Hand rankings<\/h2>/);
});

test('settings conceals Peek without changing the active turn and saves game choices separately',()=>{
 const p=page(savedFlop('tap')),ids=p.ids,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 ids.get('peek-button').onclick();const before=JSON.parse(p.saved);
 ids.get('settings-open').onclick();assert.equal(ids.get('settings-panel').open,true);
 assert.match(ids.get('private-cards').innerHTML,/Face-down/);
 ids.get('setting-guidance').checked=false;ids.get('setting-guidance').onchange({target:ids.get('setting-guidance')});
 const after=JSON.parse(p.saved);assert.deepEqual(after.game,before.game);assert.equal(after.actor,before.actor);assert.equal(after.guidance,false);assert.equal(p.preferences,null);
 ids.get('settings-close').onclick();assert.equal(ids.get('settings-panel').open,false);assert.ok(ids.get('peek-button'));assert.match(app.innerHTML, /id="private-cards"[^>]*>.*Face-down/);
 ids.get('peek-button').onclick();assert.doesNotMatch(ids.get('private-cards').innerHTML,/Face-down/);
 ids.get('settings-open').onclick();p.windowEvents.blur.forEach(fn=>fn());assert.equal(ids.get('settings-panel').open,false);assert.match(app.innerHTML,/Pass to/);
});

test('device settings persist, share notation and defaults without overwriting a saved game',()=>{
 const original=savedFlop(),p=page(original),ids=p.ids,app=ids.get('pocket-app');
 ids.get('settings-open').onclick();
 for(const [name,value] of [['tens','T'],['speed','2'],['motion','reduced'],['positions','false'],['reveal','tap'],['guidance','false']]){ids.get('setting-'+name).onchange({target:{value,checked:value==='true'||value==='reduced'}});}
 assert.equal(p.saved,original);assert.equal(JSON.parse(p.preferences).positions,false);assert.equal(JSON.parse(p.preferences).speed,2);assert.equal(ids.get('speed').value,'2');assert.equal(ids.get('reduce').value,'reduced');
 ids.get('settings-close').onclick();
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();assert.match(app.innerHTML,/value="tap" selected/);
 const restored=page(original,true,false,'/hand-rankings',p.preferences);
 assert.match(restored.ids.get('pocket-app').innerHTML,/aria-label="ten of spades"><span>T<\/span>/);
});

test('suit colors update without rebuilding the current screen and persist across reload',()=>{
 const p=page(null,true,false,'/hand-rankings',JSON.stringify({dark:true})),ids=p.ids;
 const root=p.document.documentElement;
 assert.equal(root.dataset.suitColors,'four');
 ids.get('settings-open').onclick();
 assert.match(ids.get('settings-content').innerHTML,/Suit colors.*Four colors.*Red and black/);
 const app=ids.get('pocket-app');
 const children=app.children;
 ids.get('setting-suitColors').onchange({target:{value:'two'}});
 assert.equal(root.dataset.suitColors,'two');
 assert.equal(root.dataset.theme,'dark');
 assert.equal(app.children,children);
 assert.equal(page(null,true,false,'/equity',p.preferences).document.documentElement.dataset.suitColors,'two');
 ids.get('setting-suitColors').onchange({target:{value:'four'}});
 assert.equal(JSON.parse(p.preferences).suitColors,'four');
});

test('Back dismisses settings before leaving game; preference save failures are visible',async()=>{
 const p=page(savedFlop()),ids=p.ids;ids.get('resume-game').onclick();ids.get('settings-open').onclick();
 p.browser.history.go(-1);await new Promise(setImmediate);
 assert.equal(p.browser.location.pathname,'/play');assert.equal(ids.get('settings-panel').open,false);assert.notEqual(ids.get('home-confirm').open,true);
 p.browser.history.go(-1);await new Promise(setImmediate);assert.equal(ids.get('home-confirm').open,true);
 const failed=page(null,true,true);failed.ids.get('settings-open').onclick();failed.ids.get('setting-tens').value='T';failed.ids.get('setting-tens').onchange({target:{value:'T'}});assert.match(failed.ids.get('settings-status').textContent,/could not be saved/);
});

test('theme switches preserve mounted content, scroll, entered names and multiplayer saves',()=>{
 const original=savedFlop(),p=page(original),{ids,document}=p,app=ids.get('pocket-app');
 app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav==='setup').onclick();
 const input=ids.get('mp-name-0');input.value='Unsubmitted name';app.scrollTop=120;
 ids.get('settings-open').onclick();const markup=app.innerHTML;
 ids.get('setting-dark').checked=true;ids.get('setting-dark').onchange();
 assert.equal(document.documentElement.dataset.theme,'dark');
 assert.equal(ids.get('mp-name-0'),input);assert.equal(input.value,'Unsubmitted name');
 assert.equal(app.innerHTML,markup);assert.equal(app.scrollTop,120);assert.equal(p.saved,original);
 assert.equal(JSON.parse(p.preferences).dark,true);
 ids.get('setting-dark').checked=false;ids.get('setting-dark').onchange();
 assert.equal(document.documentElement.dataset.theme,'light');assert.equal(app.innerHTML,markup);
});


test('polished controls name confirmed actions, expose preferences, and preserve private turns',()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const before=p.saved;
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();
 assert.equal(ids.get('action-confirm').textContent,'Fold hand');assert.equal(p.saved,before);
 ids.get('action-cancel').onclick();
 ids.get('settings-open').onclick();
 assert.match(ids.get('settings-content').innerHTML,/<fieldset id="setting-tens"/);
 assert.match(ids.get('settings-content').innerHTML,/type="radio" name="setting-reveal"/);
 assert.match(ids.get('settings-content').innerHTML,/id="setting-guidance" type="checkbox" role="switch"/);
 ids.get('setting-reveal').onchange({target:{value:'tap'}});
 assert.equal(JSON.parse(p.saved).reveal,'tap');assert.deepEqual(JSON.parse(p.saved).game,JSON.parse(before).game);
});

test('simulation turn panel changes at street boundaries and confirmations state their outcome',async()=>{
 const p=page(null,true,false,'/simulation'),{ids}=p;
 await chooseFourSeats(ids);
 assert.equal(ids.get('simulation').dataset.tableState,'ready');
 assert.doesNotMatch(ids.get('results').innerHTML,/<details class="player-result" open/);
 await ids.get('sim-deal').onclick();
 assert.match(ids.get('sim-raise-selection').innerHTML,/<strong>Pay 4 chips now<\/strong>/);
 assert.match(ids.get('sim-equity-status').innerHTML,/<summary>About hand equity<\/summary>/);
 assert.equal(ids.get('simulation').dataset.tableState,'turn');assert.equal(ids.get('sim-street-actions').hidden,true);
 assert.doesNotMatch(ids.get('players').innerHTML,/Waiting for flop/);
 ids.get('fold').onclick();assert.equal(ids.get('sim-confirm-yes').textContent,'Fold hand');ids.get('sim-confirm-no').onclick();
 ids.get('call-check').onclick();assert.equal(ids.get('sim-confirm-yes').textContent,'Call 2 chips');ids.get('sim-confirm-yes').onclick();
 for(let i=0;i<3;i++){ids.get('call-check').onclick();ids.get('sim-confirm-yes').onclick();}
 assert.equal(ids.get('simulation').dataset.tableState,'ready');assert.equal(ids.get('sim-street-actions').hidden,false);
 await ids.get('sim-deal').onclick();assert.match(ids.get('stage').innerHTML,/Flop/);
});

test('Equity shows short seat labels, accessible player names and a separate picker close header',()=>{
 const p=page(null,true,false,'/equity'),{ids}=p,app=ids.get('pocket-app');
 assert.match(app.innerHTML,/<label for="eq-name-0" aria-label="Player 1 name">P1<\/label>/);
 app.querySelectorAll('[data-eq-slot]')[0].onclick();
 assert.match(ids.get('equity-picker').innerHTML,/<div class="picker-heading">.*id="eq-picker-close"/);
 assert.match(ids.get('equity-picker').innerHTML,/<div class="picker-cards">/);
 ids.get('eq-picker-close').onclick();assert.equal(ids.get('equity-picker').open,false);
});


test('eliminated seats leave the table layout without changing player identities or clockwise order',()=>{
 const raw=JSON.parse(savedFlop());
 raw.names=['Gone','Blair','Casey','Drew'];raw.initialPlayers=4;raw.chipSupply=80;raw.moves=[];raw.phase='dealing';raw.voters=null;raw.runChoice=null;
 raw.seed.stacks=[0,20,20,40];raw.seed.button=0;raw.seed.sb=1;raw.seed.bb=2;
 const p=page(JSON.stringify(raw)),{ids}=p;
 ids.get('resume-game').onclick();
 const markup=ids.get('pocket-app').innerHTML;
 assert.match(markup,/mp-oval seats-3/);
 assert.match(markup,/<div hidden data-seat-index="0"/);
 assert.match(markup,/data-seat-index="1"[^>]*grid-column:2;grid-row:3/);
 assert.match(markup,/data-seat-index="2"[^>]*grid-column:1;grid-row:1/);
 assert.match(markup,/data-seat-index="3"[^>]*grid-column:3;grid-row:1/);
 assert.match(markup,/Dealer button · empty seat/);
 assert.doesNotMatch(markup,/style="[^"]*;height:/);
 assert.deepEqual(JSON.parse(p.saved).names,raw.names);
});


test('Simulation offers three runs and shows C equity, history, and results',async()=>{
 const p=page(null,true,false,'/simulation'),{ids}=p;
 await chooseFourSeats(ids);
 await ids.get('sim-deal').onclick();
 ids.get('raise-to').value='20';ids.get('raise-to').oninput();ids.get('raise').onclick();ids.get('sim-confirm-yes').onclick();
 for(let i=0;i<3;i++){ids.get('call-check').onclick();ids.get('sim-confirm-yes').onclick();}
 assert.equal(ids.get('thrice').disabled,false);ids.get('thrice').onclick();
 assert.match(ids.get('boards').innerHTML,/board-2-4/);
 assert.equal(p.workers.at(-1).request.visible.boards.length,3);
 for(let i=0;i<9;i++){await ids.get('sim-deal').onclick();if(i<8)assert.notEqual(ids.get('sim-winner').open,true);}
 assert.equal(ids.get('remaining').textContent,20);
 assert.equal(ids.get('sim-winner').open,true);
 assert.match(ids.get('sim-history').innerHTML,/River · C/);
 assert.match(ids.get('sim-winner-summary').innerHTML,/Board C/);
});


test('heads-up tables place both players on the same row in both modes',async()=>{
 const p=page(savedFlop()),{ids}=p;
 ids.get('resume-game').onclick();
 const markup=ids.get('pocket-app').innerHTML;
 assert.match(markup,/mp-oval seats-2/);
 assert.match(markup,/data-seat-index="0"[^>]*grid-column:1;grid-row:1/);
 assert.match(markup,/data-seat-index="1"[^>]*grid-column:3;grid-row:1/);
 const sim=page(null,true,false,'/simulation');
 sim.ids.get('player-count').value='2';await sim.ids.get('player-count').onchange();
 assert.equal(sim.ids.get('players').dataset.count,'2');
 assert.match(sim.ids.get('players').innerHTML,/grid-column:1;grid-row:1/);
 assert.match(sim.ids.get('players').innerHTML,/grid-column:3;grid-row:1/);
});


test('community board disclosure hides cards and verdict without changing the saved hand',()=>{
 const p=page(savedFlop()),{ids}=p,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 const saved=p.saved;
 app.querySelectorAll('[data-board-toggle]')[0].onclick();
 assert.equal(ids.get('mp-board-cards-0').hidden,true);
 assert.equal(ids.get('mp-board-result-0').hidden,true);
 assert.equal(p.saved,saved);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.equal(ids.get('mp-board-cards-0').hidden,true);
 assert.match(app.innerHTML,/aria-expanded="false" aria-controls="mp-board-cards-0 mp-board-result-0"/);
 app.querySelectorAll('[data-board-toggle]')[0].onclick();
 assert.equal(ids.get('mp-board-cards-0').hidden,false);
 assert.equal(ids.get('mp-board-result-0').hidden,false);
});

test('Equity hand details explain visible cards, survive edits, and clear incomplete guidance',()=>{
 const p=equityPage(),app=p.ids.get('pocket-app'),before=p.saved;
 assert.doesNotMatch(app.innerHTML,/data-eq-guidance="0"/);
 p.pick('p:0:0',['Ah','Kh']);
 assert.match(app.innerHTML,/Ace–king, suited/);
 const detail=app.querySelectorAll('[data-eq-guidance]')[0];detail.open=true;detail.ontoggle();
 p.stage(3);assert.doesNotMatch(app.innerHTML,/Ace–king, suited/);
 p.pick('b:0',['Qh','Jh','2c']);
 assert.match(app.innerHTML,/data-eq-guidance="0" open/);
 assert.match(app.innerHTML,/Flush draw/);assert.match(app.innerHTML,/straight draw/i);
 assert.match(app.innerHTML,/<small>Best five<\/small>/);
 p.pick('p:1:0',['As','Ad']);p.ids.get('eq-cancel').onclick();
 assert.match(app.innerHTML,/Flush draw/);
 p.stage(5);p.pick('b:3',['3d','4s']);
 assert.doesNotMatch(app.innerHTML,/You could make/);
 app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset.eqSlot==='p:0:0').onclick();p.ids.get('eq-picker-clear').onclick();
 assert.doesNotMatch(app.innerHTML,/data-eq-guidance="0"/);
 assert.equal(p.saved,before);
});

test('full-screen turns conceal table inspection and Back returns without ending the turn',async()=>{
 const p=page(savedFlop('tap')),ids=p.ids,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 assert.match(app.className,/turn-focused/);assert.match(app.innerHTML,/id="shared-table" hidden/);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const before=JSON.parse(p.saved);assert.match(app.innerHTML,/data-bet="check">Check<\/button>/);
 assert.doesNotMatch(app.innerHTML,/Stay without adding chips/);
 assert.ok(app.innerHTML.indexOf('id="peek-button"')<app.innerHTML.indexOf('id="details-toggle"'));
 assert.match(app.innerHTML,/<div class="turn-tools"><button id="details-toggle"[^>]*>Hand details<\/button><button data-command="hide">Hide turn<\/button><\/div>/);
 assert.ok(app.innerHTML.indexOf('Hide turn')<app.innerHTML.indexOf('betting-actions'));
 ids.get('peek-button').onclick();ids.get('view-table').onclick();
 assert.doesNotMatch(app.className,/turn-focused/);assert.match(app.innerHTML,/Return to your turn/);
 assert.doesNotMatch(app.innerHTML,/id="private-cards"/);assert.doesNotMatch(app.innerHTML,/data-bet=/);
 assert.deepEqual(JSON.parse(p.saved),before);
 p.browser.history.go(-1);await new Promise(setImmediate);
 assert.equal(p.browser.location.pathname,'/play');assert.notEqual(ids.get('home-confirm').open,true);
 assert.match(app.className,/turn-focused/);assert.match(app.innerHTML,/Face-down card/);
 assert.deepEqual(JSON.parse(p.saved).moves,before.moves);
 ids.get('view-table').onclick();ids.get('return-turn').onclick();
 assert.match(app.innerHTML,/id="peek-button"/);
 ids.get('view-table').onclick();p.windowEvents.blur.forEach(fn=>fn());
 assert.match(app.innerHTML,/Pass to/);assert.match(app.className,/turn-focused/);
});

test('shared readiness controls come before seats',()=>{
 const p=page(savedFlop()),ids=p.ids,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 for(let i=0;i<2;i++){
  app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='check').onclick();ids.get('action-confirm').onclick();
 }
 assert.doesNotMatch(app.className,/turn-focused/);
 assert.ok(app.innerHTML.indexOf('data-command="continue"')<app.innerHTML.indexOf('id="shared-table"'));
});


test('full-screen runout voting shows public hands and preserves votes during table inspection',()=>{
 const p=page(savedFlop('tap',true,'allin')),ids=p.ids,app=ids.get('pocket-app');ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.match(app.className,/turn-focused/);assert.match(app.innerHTML,/aria-label="Public hands"/);
 assert.equal(app.querySelectorAll('[data-vote]').length,3);
 const before=p.saved;ids.get('view-table').onclick();ids.get('return-turn').onclick();
 assert.equal(p.saved,before);assert.match(app.innerHTML,/aria-label="Public hands"/);
 assert.equal(ids.get('private-guidance').innerHTML,'');
 app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='1').onclick();
 assert.doesNotMatch(app.className,/turn-focused/);assert.match(app.innerHTML,/Deal turn/);
});


test('chip quotes update the table and betting labels without changing a saved hand',()=>{
 const p=page(savedFlop('tap',true,'call')),ids=p.ids,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const before=p.saved;
 assert.match(app.innerHTML,/>Pot 10</);
 assert.match(app.innerHTML,/data-bet="call">Call 6<\/button>/);

 ids.get('settings-open').onclick();
 const toggle=ids.get('setting-quoteChips');
 toggle.checked=true;
 toggle.onchange({target:toggle});
 assert.match(app.innerHTML,/>Pot '10'</);
 assert.match(app.innerHTML,/data-bet="call">Call '6'<\/button>/);
 assert.match(ids.get('raise-action').textContent,/^Raise to '\d+'$/);
 assert.equal(JSON.parse(p.preferences).quoteChips,true);
 assert.equal(p.saved,before);
});


test('Next hand after reviewing results keeps dealing if the tournament clock ticks during dealer motion',async()=>{
 const raw=JSON.parse(savedFlop());
 raw.config.format='tournament';
 const p=page(JSON.stringify(raw)),{ids}=p,app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 const command=type=>app.querySelectorAll('[data-command]').find(el=>el.dataset.command===type).onclick();
 command('ready');
 app.querySelectorAll('[data-bet]').find(el=>el.dataset.bet==='fold').onclick();
 ids.get('action-confirm').onclick();
 assert.equal(ids.get('winner-popup').open,true);
 ids.get('winner-review').onclick();

 const seat=ids.get('mp-deck'),marker=ids.get('mp-burn');
 seat.querySelector=()=>marker;
 const query=p.document.querySelectorAll;
 p.document.querySelectorAll=selector=>selector==='.mp-oval .mp-seat'?[seat,seat]:query(selector);
 p.media.matches=false;
 command('nextHand');
 assert.equal(JSON.parse(p.saved).phase,'dealing');

 p.intervals[0]();
 p.media.matches=true;
 marker.animations[0].finish();
 await new Promise(setImmediate);
 const next=JSON.parse(p.saved);
 assert.equal(next.hand,2);
 assert.equal(next.moves.filter(move=>move.type==='deal').length,4);
 assert.equal(next.phase,'public');
});

test('one-chip buttons stop at legal limits and the final call warns about public cards',()=>{
  const p=page(savedFlop('tap')),{ids}=p,app=ids.get('pocket-app');
  ids.get('resume-game').onclick();
  const ready=()=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  ready();
  const before=p.saved,less=ids.get('mp-amount-less'),more=ids.get('mp-amount-more'),raise=ids.get('raise-action');
  assert.ok(less.disabled);more.onclick();assert.equal(raise.textContent,'Bet 3');
  less.onclick();assert.ok(less.disabled);
  for(let i=0;i<16;i++)more.onclick();
  assert.ok(more.disabled);assert.equal(raise.textContent,'All-in 18');assert.equal(p.saved,before);
  raise.onclick();assert.doesNotMatch(ids.get('action-description').textContent,/will be revealed/);
  ids.get('action-confirm').onclick();ready();
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='call').onclick();
  assert.match(ids.get('action-description').textContent,/will be revealed/);
  assert.doesNotMatch(ids.get('action-description').textContent,/stay hidden/);
  ids.get('action-cancel').onclick();assert.doesNotMatch(app.innerHTML,/Hole cards are public/);
});

test('Simulation keeps the selected raise while inspecting the table',async()=>{
  const {ids}=page(null,true,false,'/simulation');
  await ids.get('sim-deal').onclick();
  ids.get('raise-to-more').onclick();
  assert.equal(ids.get('raise-to').value,'5');
  ids.get('sim-toggle-bets').onclick();
  assert.equal(ids.get('sim-bets').hidden,true);
  ids.get('sim-toggle-bets').onclick();
  assert.equal(ids.get('sim-bets').hidden,false);
  assert.equal(ids.get('raise-to').value,'5');
});

test('three runs keep the river visible until the next deal and allow reopening earlier boards',async()=>{
  const {ids}=page(savedFlop('tap',true,'allin')),app=ids.get('pocket-app');
  ids.get('resume-game').onclick();
  const command=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
  for(let i=0;i<2;i++){
    command('ready');
    app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='3').onclick();
  }
  const hidden=()=>[0,1,2].map(i=>ids.get('mp-board-cards-'+i).hidden);
  const deal=async()=>{command('continue');await new Promise(setImmediate);};
  assert.deepEqual(hidden(),[false,true,true]);
  await deal();await deal();
  assert.deepEqual(hidden(),[false,true,true]);
  assert.ok(app.innerHTML.includes('Board A · River'));
  await deal();
  assert.deepEqual(hidden(),[true,false,true]);
  assert.ok(app.innerHTML.includes('Board B · Turn'));
  assert.ok(app.innerHTML.includes('board-brief'));
  app.querySelectorAll('[data-board-toggle]')[0].onclick();
  assert.deepEqual(hidden(),[false,false,true]);
});

test('final casual all-in offers Manage table first and keeps Restart in review',async()=>{
  for(const restart of [true,false]){
    const tab=setupTab();
    const setup=page(null,true,false,'/new-game',null,tab);
    setup.ids.get('shuffle-seats').onchange({target:{checked:true}});
    const p=page(savedFlop('tap',true,'allin','6h 2c 7h 3d 4s 8h 9c Kh Qc Jh Ts 9d'),true,false,'/',null,tab);
    const {ids}=p,app=ids.get('pocket-app');
    ids.get('resume-game').onclick();
    const cmd=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
    cmd('ready');
    app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='1').onclick();
    for(let i=0;i<2;i++){cmd('continue');await new Promise(setImmediate);}
    assert.equal(ids.get('winner-continue').textContent,'Manage table');
    assert.match(page(p.saved).ids.get('pocket-app').innerHTML,/Waiting for players/);
    const completed=p.saved;
    if(restart){
      ids.get('winner-review').onclick();
      ids.get('restart-game').onclick();
      assert.equal(p.browser.location.pathname,'/new-game');
      assert.equal(p.saved,completed);assert.ok(!ids.get('home-confirm').open);
      assert.doesNotMatch(app.innerHTML,/id="shuffle-seats" checked/);
      assert.deepEqual([ids.get('mp-name-0').value,ids.get('mp-name-1').value],JSON.parse(completed).names);
    }else{
      ids.get('winner-continue').onclick();
      assert.ok(ids.get('settings-panel').open);
      ids.get('settings-content').querySelectorAll('[data-add-chips]')[0].onclick();
      ids.get('action-confirm').onclick();
      assert.match(app.innerHTML,/data-command="nextHand"/);
    }
  }
});

test('setup size controls keep typed names, open options and the chosen rules',()=>{
 const {ids}=page(null,true,false,'/new-game');
 const count=ids.get('mp-count'),options=ids.get('setup-options');
 count.value='4';count.onchange();
 options.open=true;
 ids.get('mp-name-0').value='Alma';
 ids.get('mp-reveal').value='tap';ids.get('mp-guidance').value='off';
 ids.get('local-rules-stack').value='3';
 ids.get('local-rules-stack').oninput();
 ids.get('local-rules-format').onchange({target:{value:'tournament'}});
 ids.get('mp-more').onclick();
 assert.equal(count.value,'5');
 assert.equal(ids.get('mp-name-0').value,'Alma');
 assert.equal(ids.get('setup-options').open,true);
 assert.equal(ids.get('local-rules-levels').hidden,false);
 assert.equal(ids.get('local-rules-stack-value').textContent,700);
 assert.match(ids.get('setup-privacy').textContent,/Tap to reveal.*off/);
 ids.get('mp-name-4').value='Alex';
 for(let i=0;i<3;i++)ids.get('mp-less').onclick();
 assert.equal(count.value,'2');assert.ok(ids.get('mp-less').disabled);
 assert.equal(ids.get('mp-more').disabled,false);
 count.value='10';count.onchange();
 assert.ok(ids.get('mp-more').disabled);
 assert.equal(ids.get('mp-name-4').value,'Alex');
});

test('setup identifies a blank seat before asking to replace a saved game',()=>{
 const original=savedFlop(),p=page(original,true,false,'/new-game'),{ids}=p;
 ids.get('mp-more').onclick();
 ids.get('mp-name-2').value='   ';
 ids.get('match-setup').onsubmit({preventDefault(){}});
 assert.match(ids.get('name-error').textContent,/seat 3/i);
 assert.ok(!ids.get('replace-game').open);
 assert.equal(p.saved,original);
});

test('Equity seat buttons respect cancellation and restore the count after removing cards',()=>{
 const p=equityPage(),{ids}=p;
 assert.ok(ids.get('eq-less').disabled);
 ids.get('eq-more').onclick();
 p.pick('p:2:0',['As','Ad']);
 ids.get('eq-less').onclick();
 assert.equal(ids.get('eq-count').value,'3');
 ids.get('eq-remove-cancel').onclick();
 assert.equal(ids.get('eq-count').value,'3');
 ids.get('eq-less').onclick();
 ids.get('eq-remove-confirm').onclick();
 assert.equal(ids.get('eq-count').value,'2');
 assert.ok(ids.get('eq-less').disabled);
 assert.ok(ids.get('eq-reset').disabled);
});

test('the equity picker allows clearing only a filled slot and names a single river board',()=>{
 const p=equityPage(),{ids}=p,app=ids.get('pocket-app');
 const open=()=>app.querySelectorAll('[data-eq-slot]').find(e=>e.dataset.eqSlot==='p:0:0').onclick();
 open();assert.equal(ids.get('eq-picker-clear').disabled,true);ids.get('eq-picker-close').onclick();
 p.pick('p:0:0',['Ah','Kh']);
 open();assert.equal(ids.get('eq-picker-clear').disabled,false);ids.get('eq-picker-close').onclick();
 p.stage(5);p.pick('b:0',['Ad','Ac','Kd','Kc','7h']);p.pick('p:1:0',['As','Ks']);
 const w=p.workers.at(-1);
 w.onmessage({data:{id:w.request.id,result:{exact:true,done:true,total:1,completed:1,players:[{equity:.5,win:0,tie:1},{equity:.5,win:0,tie:1}]}}});
 assert.match(ids.get('eq-status').innerHTML,/Exact · 1 board</);
 assert.match(ids.get('eq-result-1').innerHTML,/Tied winner/);
});

test('Simulation shows the acting hand, keeps the wager on pause and offers a fresh deal after results',async()=>{
  const {ids}=page(null,true,false,'/simulation');
 await chooseFourSeats(ids);
  await ids.get('player-less').onclick();
  await ids.get('player-less').onclick();
  assert.equal(ids.get('player-less').disabled,true);
  await ids.get('sim-deal').onclick();
  assert.match(ids.get('betting-panel').innerHTML,/sim-acting-cards.*data-suit=.*data-suit=/);
  ids.get('raise-to-more').onclick();
  const value=ids.get('raise-to').value;
  ids.get('sim-pause').onclick();
  assert.equal(ids.get('simulation').dataset.paused,'true');
  ids.get('sim-pause').onclick();
  assert.equal(ids.get('raise-to').value,value);
  ids.get('fold').onclick();ids.get('sim-confirm-yes').onclick();
  assert.equal(ids.get('sim-again').hidden,false);
  ids.get('sim-winner-close').onclick();
  await ids.get('sim-fresh').onclick();
  assert.equal(ids.get('sim-again').hidden,true);
  assert.equal(ids.get('remaining').textContent,52);
});

test('equity picker names the last pick and distinguishes board cards from each seat',()=>{
 const p=equityPage(),{ids}=p,picker=ids.get('equity-picker');
 p.pick('p:0:0',['Ah']);
 assert.match(picker.innerHTML,/Last pick · <\/span>Ace of hearts/);
 assert.match(picker.innerHTML,/picker-preview.*data-suit="h".*>A<\/span>/);
 picker.querySelectorAll('[data-eq-card]').find(e=>e.dataset.eqCard==='Kd').onclick();
 assert.match(ids.get('pocket-app').innerHTML,/P1 · King of diamonds/);
 p.pick('p:1:0',['Tc','2c']);
 p.stage(3);p.pick('b:0',['Js']);
 assert.match(picker.innerHTML,/data-eq-card="Ah" disabled[^>]+aria-label="Ace of hearts, Player 1"/);
 assert.match(picker.innerHTML,/data-eq-card="Tc" disabled[^>]+aria-label="Ten of clubs, Player 2"/);
 assert.match(picker.innerHTML,/data-eq-card="Js" disabled[^>]+aria-label="Jack of spades, Community board"/);
 ids.get('eq-picker-close').onclick();
 p.pick('b:0',[]);
 assert.match(picker.innerHTML,/Selected · <\/span>Jack of spades/);
 assert.match(picker.innerHTML,/picker-preview.*data-suit="s".*>J<\/span>/);
 assert.match(picker.innerHTML,/data-eq-card="Js" (?!disabled)[^>]+aria-pressed="true"/);
 ids.get('eq-picker-clear').onclick();
 p.pick('b:0',[]);
 assert.doesNotMatch(picker.innerHTML,/data-eq-card="Js" disabled|Selected · /);
});
test('matching names identify their original seat before a private turn and on confirmations',()=>{
 const saved=JSON.parse(savedFlop());saved.names=['Alex',' alex '];
 const {ids}=page(JSON.stringify(saved)),app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 assert.match(app.innerHTML,/Pass to alex · Seat 2/);
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.match(app.innerHTML,/Your turn<\/span>alex · Seat 2/);
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();
 assert.match(ids.get('action-description').textContent,/alex · Seat 2/);
 assert.match(ids.get('action-description').textContent,/2 chips stay in the pot/);
});
function setupTab(){
 const values=new Map();
 return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
test('draft survives mid-name reload and preserves temporarily hidden seats independently of the save',()=>{
 const tab=setupTab(),save=savedFlop(),open=()=>page(save,true,false,'/new-game',null,tab);
 const {ids}=open(),count=ids.get('mp-count');ids.get('mp-reveal').value='hold';ids.get('mp-guidance').value='on';
 count.value='8';count.onchange();ids.get('mp-name-7').value='Dan';ids.get('setup-names').oninput();
 count.value='6';count.onchange();ids.get('mp-name-0').value='Jo';ids.get('setup-names').oninput();
 const next=open();assert.equal(next.ids.get('mp-name-0').value,'Jo');
 const size=next.ids.get('mp-count');size.value='8';size.onchange();
 assert.equal(next.ids.get('mp-name-7').value,'Dan');assert.equal(next.saved,save);
});
test('reset draft asks first and keeps the saved hand',()=>{
 const tab=setupTab(),save=savedFlop(),p=page(save,true,false,'/new-game',null,tab),{ids}=p;
 ids.get('mp-name-0').value='Lin';ids.get('setup-names').oninput();ids.get('reset-setup').onclick();
 assert.equal(ids.get('reset-draft').open,true);ids.get('reset-cancel').onclick();
 assert.equal(ids.get('mp-name-0').value,'Lin');ids.get('reset-setup').onclick();ids.get('reset-confirm').onclick();
 assert.equal(ids.get('mp-name-0').value,'Player 1');assert.equal(p.saved,save);
});
test('current street context explains a bet without repeating preflop history',()=>{
 for(const [stage,expected] of [['flop',/first to act/i],['call',/Blair bet 6/]]){
  const {ids}=page(savedFlop('hold',true,stage)),app=ids.get('pocket-app');
  ids.get('resume-game').onclick();app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  const context=app.innerHTML.match(/class="turn-context">([^<]+)/)?.[1]||'';
  assert.match(context,expected);assert.doesNotMatch(context,/blind/i);
 }
});

test('an unopened flop at tournament blinds 2/4 confirms a bet, not a raise',()=>{
 const raw=JSON.parse(savedFlop());
 raw.seed.smallBlind=2;raw.seed.bigBlind=4;raw.config.format='tournament';
 const {ids}=page(JSON.stringify(raw)),app=ids.get('pocket-app');
 ids.get('resume-game').onclick();
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.equal(ids.get('raise-action').textContent,'Bet 4');
 ids.get('raise-action').onclick();
 assert.equal(ids.get('action-title').textContent,'Place bet?');
});

test('resetting setup uses default names even after editing a Simulation player',()=>{
 const {ids,document}=page(null,true,false,'/simulation');
 const simName=document.querySelectorAll('[data-name]')[0];
 simName.value='Sim name';simName.onchange();
 ids.get('simulation-menu').onclick();
 const app=ids.get('pocket-app'),go=screen=>app.querySelectorAll('[data-nav]').find(e=>e.dataset.nav===screen).onclick();
 go('home');go('setup');ids.get('reset-setup').onclick();
 assert.equal(ids.get('mp-name-0').value,'Player 1');
});

test('RemovalIdentity shows the exact name, seat and stack, and allows a safe return',()=>{
 const s=JSON.parse(savedFlop());s.names=['Alex','Alex'];
 const {ids}=page(JSON.stringify(s),true,false,'/play');
 ids.get('settings-open').onclick();
 ids.get('settings-content').querySelectorAll('[data-remove-player]')[1].onclick();
 assert.equal(ids.get('action-title').textContent,'Remove Alex?');
 assert.match(ids.get('action-description').textContent,/Seat 2 · 18 chips/);
 ids.get('action-cancel').onclick();
 assert.ok(ids.get('settings-panel').open);
});

test('RetryLeave keeps failed saves visible and never navigates after a failed retry',()=>{
 const {ids,browser}=page(savedFlop(),true,true,'/play');
 ids.get('game-home').onclick();
 assert.match(ids.get('home-save').textContent,/Retry save/);
 ids.get('home-save').onclick();
 assert.ok(ids.get('home-confirm').open);
 assert.match(ids.get('home-description').textContent,/could not be saved/);
 ids.get('home-cancel').onclick();
 assert.equal(browser.location.pathname,'/play');
});

test('WagerDraft survives table review on the same decision without revealing cards',()=>{
 const {ids}=page(savedFlop('tap'),true,false,'/play'),app=ids.get('pocket-app');
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 ids.get('peek-button').onclick();
 for(const amount of [12,18]){
   const slider=ids.get('mp-amount');slider.value=String(amount);slider.oninput();
   const label=ids.get('raise-action').textContent;
   ids.get('view-table').onclick();ids.get('return-turn').onclick();
   assert.equal(ids.get('raise-action').textContent,label);
   assert.doesNotMatch(ids.get('private-cards').innerHTML,/of hearts/);
 }
});

test('DialogBack closes a pending fold before leave and restores the direct turn route',async()=>{
 const {ids,browser}=page(savedFlop(),true,false,'/play');
 const app=ids.get('pocket-app');
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();
 const back=async()=>{browser.history.go(-1);await new Promise(setImmediate);};
 await back();
 assert.equal(ids.get('confirm-action').open,false);
 assert.ok(!ids.get('home-confirm').open);
 assert.equal(browser.location.pathname,'/play');
 await back();assert.ok(ids.get('home-confirm').open);
 await back();assert.equal(ids.get('home-confirm').open,false);
});

test('PrivateHint explains how to reveal details without showing the hand',()=>{
 for(const method of ['tap','hold']){
   const {ids}=page(savedFlop(method),true,false,'/play');
   ids.get('pocket-app').querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
   ids.get('details-toggle').onclick();
   assert.match(ids.get('guidance-hint').textContent,method==='tap'?/Tap Reveal cards/:/Hold .*peek/i);
   assert.equal(ids.get('private-guidance').innerHTML,'');
   if(method==='tap'){ids.get('peek-button').onclick();assert.ok(ids.get('guidance-hint').hidden);}
   ids.get('view-table').onclick();ids.get('return-turn').onclick();
   assert.match(ids.get('guidance-hint').textContent,/see your hand/);
   assert.equal(ids.get('guidance-hint').hidden,false);
   assert.equal(ids.get('private-guidance').innerHTML,'');
 }
});

test('BriefNames keeps seat numbers in collapsed payouts when names match',async()=>{
 const s=JSON.parse(savedFlop('tap',true,'allin'));s.names=['Christopher Williams','Christopher Williams'];
 const {ids}=page(JSON.stringify(s),true,false,'/play'),app=ids.get('pocket-app');
 const command=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
 for(let i=0;i<2;i++){command('ready');app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='3').onclick();}
 for(let i=0;i<6;i++){command('continue');await new Promise(setImmediate);}
 const summaries=[...app.innerHTML.matchAll(/class="board-brief">([^<]+)/g)].map(m=>m[1]);
 assert.equal(summaries.length,3);
 for(const brief of summaries)assert.match(brief,/^Seat [12]/);
});

test('ScreenTitles reflect the visible page across Back and Forward and a missing save',async()=>{
 const {ids,document,browser}=page(null,true,false,'/study');
 const go=screen=>ids.get('pocket-app').querySelectorAll('[data-nav]').find(el=>el.dataset.nav===screen).onclick();
 assert.equal(document.title,'Study · Pocket Poker');
 go('equity');assert.equal(document.title,'Equity calculator · Pocket Poker');
 browser.history.go(-1);await new Promise(setImmediate);assert.equal(document.title,'Study · Pocket Poker');
 browser.history.go(1);await new Promise(setImmediate);assert.equal(document.title,'Equity calculator · Pocket Poker');
 assert.equal(page(null,true,false,'/play').document.title,'New game · Pocket Poker');
});

test('DecisionHint explains the available price without giving advice',()=>{
 for(const [situation,hint] of [['flop',/Check to stay in for free/],['call',/Call 6 to match the bet/]]){
   const {ids}=page(savedFlop('hold',true,situation),true,false,'/play');
   const app=ids.get('pocket-app');
   app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
   assert.ok(hint.test(app.innerHTML),situation);
 }
});

function reviewRiver(cards){
 const {ids}=page(savedFlop('hold',false,'river',cards),true,false,'/play'),app=ids.get('pocket-app');
 const command=type=>app.querySelectorAll('[data-command]').find(el=>el.dataset.command===type).onclick();
 command('ready');
 app.querySelectorAll('[data-bet]').find(el=>el.dataset.bet==='check').onclick();
 ids.get('action-confirm').onclick();command('showdown');
 return {summary:ids.get('winner-summary').innerHTML,review:app.innerHTML};
}
test('WhyWon compares the actual deciding kicker and explains a shared board tie',()=>{
 const pair=reviewRiver('Kh Ah 5c 4c 6d Jc Jd 8h 7d 9s 2d 2c');
 assert.match(pair.summary,/Alex’s ace kicker beat Blair’s king/);
 assert.match(pair.review,/ace kicker beat Blair’s king/);
 const tie=reviewRiver('2d 3d 4h 5h 6d Ac Kc Qc 7d Jc 8d Tc');
 assert.match(tie.summary,/best five cards are on the board/);
});

function sidePotSave(){
 const s=JSON.parse(finishedGroup());
 const prefix='Ac Kc Qc Ah Kh Qh 3s 2d 4h 7s 5c 9d 6c Js'.split(' ');
 s.config.format='casual';s.seed={button:0,sb:1,bb:2,stacks:[43,5,12],deck:prefix.concat(s.seed.deck.filter(c=>!prefix.includes(c)))};
 s.moves=[...Array(6).fill({type:'deal'}),{type:'bet',action:'raise',amount:43},{type:'bet',action:'call'},{type:'bet',action:'call'},...Array(8).fill({type:'deal'}),{type:'showdown'}];
 return JSON.stringify(s);
}
test('PotReason compares only eligible hands for each pot',()=>{
 const {ids}=page(sidePotSave(),true,false,'/play');
 const review=ids.get('pocket-app').innerHTML;
 assert.ok(/Main pot[^]*Blair’s pair of aces beat Casey’s kings/.test(review));
 assert.ok(/Side pot 1[^]*Casey’s pair of kings beat Alex’s queens/.test(review));
});

test('ReviewRecap preserves seat order and separates returns and next-hand changes',()=>{
 const p=page(sidePotSave(),true,false,'/play'),{ids}=p,app=ids.get('pocket-app');
 const recap=()=>app.innerHTML.split('Hand recap')[1]?.split('</section>')[0]?.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
 assert.match(recap()||'',/Alex 31 −12 .*Blair 15 \+10 .*Casey 14 \+2 .*Next dealer · Blair/);
 ids.get('settings-open').onclick();
 ids.get('settings-content').querySelectorAll('[data-remove-player]')[1].onclick();ids.get('action-confirm').onclick();
 assert.match(recap(),/Blair 15 \+10 .*Next dealer · Casey/);
 assert.match(recap(),/Blair.*left with 15 chips/);
 ids.get('settings-open').onclick();
 ids.get('settings-content').querySelectorAll('[data-add-chips]')[0].onclick();ids.get('action-confirm').onclick();
 assert.match(recap(),/Alex 31 −12 .*Alex.*\+20 chips next hand/);
});

test('Long winner names keep seat identity on collapsed boards and full names in accessible labels',async()=>{
 const s=JSON.parse(savedFlop('tap',true,'allin'));s.names=['Alexandra Montgomery','Alexandra Montero'];
 const {ids}=page(JSON.stringify(s),true,false,'/play'),app=ids.get('pocket-app');
 const command=type=>app.querySelectorAll('[data-command]').find(e=>e.dataset.command===type).onclick();
 for(let i=0;i<2;i++){command('ready');app.querySelectorAll('[data-vote]').find(e=>e.dataset.vote==='3').onclick();}
 for(let i=0;i<6;i++){command('continue');await new Promise(setImmediate);}
 const summaries=[...app.innerHTML.matchAll(/class="board-brief">([^<]+)/g)].map(m=>m[1]);
 assert.equal(summaries.length,3);
 for(const brief of summaries)assert.match(brief,/^Seat [12]/);
 assert.match(app.innerHTML,/aria-label="Board A, [^"]*Alexandra Mon/);
});

test('A Simulation fold win explains the result without forecasting another street or counting boards',async()=>{
 for(const flop of [false,true]){
   const {ids}=page(null,true,false,'/simulation');
   await ids.get('sim-deal').onclick();
   if(flop){
     for(let i=0;i<2;i++){ids.get('call-check').onclick();ids.get('sim-confirm-yes').onclick();}
     await ids.get('sim-deal').onclick();
   }
   ids.get('fold').onclick();ids.get('sim-confirm-yes').onclick();ids.get('sim-winner-close').onclick();
   const result=ids.get('results').innerHTML;
   assert.match(result,/Pot breakdown/);
   assert.doesNotMatch(result,/Best five cards appear/);
   assert.match(ids.get('sim-equity-status').innerHTML,/Everyone else folded. No showdown/);
   assert.doesNotMatch(ids.get('sim-equity-status').innerHTML,/Exact/);
 }
});

test('A restored new-game draft is identified separately from a saved game',()=>{
 const tab=setupTab(),save=savedFlop(),open=()=>page(save,true,false,'/new-game',null,tab);
 const first=open().ids;
 assert.doesNotMatch(first.get('pocket-app').innerHTML,/Setup restored/);
 first.get('mp-reveal').value='hold';first.get('mp-guidance').value='on';
 first.get('mp-name-0').value='Anya';first.get('setup-names').oninput();
 const restored=open(),ids=restored.ids;
 assert.match(ids.get('pocket-app').innerHTML,/Setup restored/);
 ids.get('reset-setup').onclick();ids.get('reset-confirm').onclick();
 assert.doesNotMatch(ids.get('pocket-app').innerHTML,/Setup restored/);
 assert.equal(restored.saved,save);
});

test('Simulation confirms a call with the correct chip unit and number preference',async()=>{
 for(const quoteChips of [false,true]){
   const {ids}=page(null,true,false,'/simulation',JSON.stringify({quoteChips}));
   await ids.get('sim-deal').onclick();
   ids.get('call-check').onclick();
   const call=quoteChips?"Call '1' chip":"Call 1 chip";
   assert.equal(ids.get('sim-confirm-yes').textContent,call);
   assert.ok(ids.get('sim-confirm-text').textContent.includes(call+'.'));
   ids.get('sim-confirm-no').onclick();
   ids.get('raise-to').value='20';ids.get('raise-to').oninput();ids.get('raise').onclick();ids.get('sim-confirm-yes').onclick();
   ids.get('call-check').onclick();
   assert.equal(ids.get('sim-confirm-yes').textContent,quoteChips?"Go all-in · '18' chips":"Go all-in · 18 chips");
 }
});

test('Opening blind counts toward both the call and the raise',()=>{
 const s=JSON.parse(savedFlop());s.moves=s.moves.slice(0,4);s.phase='handoff';
 const {ids}=page(JSON.stringify(s),true,false,'/play'),app=ids.get('pocket-app');
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 assert.ok(app.innerHTML.includes('You’ve put in 1. Add 1 to match 2.'));
 assert.equal(ids.get('raise-action').textContent,'Raise to 4');
 assert.match(ids.get('raise-selection').innerHTML,/Add 3 chips/);
 ids.get('raise-action').onclick();
 assert.match(ids.get('action-description').textContent,/3 chips.*4 this round/);
});

test('Fold confirmation mentions a free check only when it is legal',()=>{
 for(const situation of ['flop','call']){
  const {ids}=page(savedFlop('hold',true,situation),true,false,'/play'),app=ids.get('pocket-app');
  app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
  app.querySelectorAll('[data-bet]').find(e=>e.dataset.bet==='fold').onclick();
  const text=ids.get('action-description').textContent;
  assert.equal(text.includes('You can check for free.'),situation==='flop');
  assert.match(text,/give up this hand/);
 }
});

test('Street pauses explain what will be dealt and when betting ends',()=>{
 const {ids}=page(savedFlop(),true,false,'/play'),app=ids.get('pocket-app');
 const command=type=>app.querySelectorAll('[data-command]').find(el=>el.dataset.command===type).onclick();
 for(let i=0;i<2;i++){
   command('ready');app.querySelectorAll('[data-bet]').find(el=>el.dataset.bet==='check').onclick();ids.get('action-confirm').onclick();
 }
 assert.ok(app.innerHTML.includes('The turn adds one shared card. Then betting starts again.'));
 const game=page(savedFlop('hold',true,'allin'),true,false,'/play').ids.get('pocket-app');
 game.querySelectorAll('[data-command]').find(el=>el.dataset.command==='ready').onclick();
 game.querySelectorAll('[data-vote]')[0].onclick();
 assert.ok(game.innerHTML.includes('The turn adds one shared card. No more betting.'));
});

test('Vote amounts show actual board shares including the odd chip',()=>{
 const {ids}=page(savedFlop('tap',true,'allin'),true,false,'/play'),app=ids.get('pocket-app');
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const vote=app.innerHTML.split('class="run-options"')[1].split('</div>')[0].replace(/<[^>]*>/g,' ');
 assert.match(vote,/1 run\s+40 chips/);
 assert.match(vote,/2 runs\s+20 each/);
 assert.match(vote,/3 runs\s+14 · 13 · 13/);
});

test('Deciding cards identify the winning kicker, both cards of a higher pair and no false tiebreak',()=>{
 const pair=reviewRiver('Kh Ah 5c 4c 6d Jc Jd 8h 7d 9s 2d 2c');
 assert.match(pair.summary,/aria-label="A of hearts, deciding card"/);
 assert.match(pair.review,/aria-label="A of hearts, deciding card"/);
 assert.equal((pair.summary.match(/deciding card/g)||[]).length,1);
 const higher=reviewRiver('Kh Ah Kc Ac 6d Jc 5d 8h 7d 9s 2d 2c');
 assert.equal((higher.summary.match(/deciding card/g)||[]).length,2);
 const tie=reviewRiver('2d 3d 4h 5h 6d Ac Kc Qc 7d Jc 8d Tc');
 assert.doesNotMatch(tie.summary,/deciding card/);
});

test('Big blind sees their own contribution and the caller without a repeated check hint',()=>{
 const s=JSON.parse(savedFlop());s.moves=s.moves.slice(0,5);s.phase='handoff';
 const {ids}=page(JSON.stringify(s),true,false,'/play'),app=ids.get('pocket-app');
 app.querySelectorAll('[data-command]').find(e=>e.dataset.command==='ready').onclick();
 const context=app.innerHTML.match(/class="turn-context">([^<]+)/)[1];
 assert.equal(context,'Blinds go in automatically. You put in 2 · Alex called');
});
