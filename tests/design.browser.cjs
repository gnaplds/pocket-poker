const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('../server/server.cjs');

async function screen(t,path,width=320,height=640,dark=false){
 const server=await createServer({port:0,cardDelay:10});
 t.after(()=>server.close());
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
 page.setDefaultTimeout(3500);
 if(dark)await page.addInitScript(()=>localStorage.setItem('pocket-poker-preferences-v1',JSON.stringify({dark:true})));
 await page.goto(server.url+path);
 return page;
}

test('New game and Simulation open with two seats and setup reset restores two',async t=>{
 const p=await screen(t,'/new-game');
 assert.equal(await p.inputValue('#mp-count'),'2');
 assert.equal(await p.locator('#setup-names input').count(),2);
 await p.selectOption('#mp-count','5');await p.reload();
 assert.equal(await p.inputValue('#mp-count'),'5');
 await p.click('#reset-setup');await p.click('#reset-confirm');
 assert.equal(await p.inputValue('#mp-count'),'2');
 await p.goto(new URL('/simulation',p.url()).href);
 assert.equal(await p.inputValue('#player-count'),'2');
 assert.ok(await p.isDisabled('#player-less'));
 await p.click('#sim-deal');await p.waitForSelector('#fold');
 assert.equal(await p.locator('#players .seat').count(),2);
});

test('KeepCards is the default keyboard action after Reset',async t=>{
 const p=await screen(t,'/equity');
 const first=p.locator('[data-eq-slot="p:0:0"]');
 await first.click();await p.click('[data-eq-card="Ac"]');await p.click('#eq-picker-close');
 await p.click('#eq-reset');
 await p.keyboard.press('Enter');
 assert.match(await first.getAttribute('aria-label'),/A of clubs/i);
});

async function localGame(t){
 const p=await screen(t,'/new-game',360,720,true);
 await p.selectOption('#mp-count','2');await p.click('.setup-start button');
 return p;
}

test('CardContrast keeps dark-mode guidance captions legible',async t=>{
 const p=await localGame(t);
 for(let i=0;i<15;i++){
   const command=p.locator('[data-command=continue],[data-command=ready],[data-bet=call],[data-bet=check]').first();
   await command.waitFor();
   if(await p.locator('.mp-board .card[data-suit]').count()===3&&await p.locator('#details-toggle').isVisible())break;
   const bet=await command.getAttribute('data-bet');await command.click();
   if(bet)await p.click('#action-confirm');
 }
 await p.click('#details-toggle');await p.focus('#peek-button');await p.keyboard.down('Space');
 const ratio=await p.locator('#private-guidance .guide-source').first().evaluate(el=>{
   const ctx=document.createElement('canvas').getContext('2d');
   function light(color){
     ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
     const [r,g,b]=Array.from(ctx.getImageData(0,0,1,1).data,n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
     return .2126*r+.7152*g+.0722*b;
   }
   let bg=el;
   while(getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
   return (light(getComputedStyle(el).color)+.05)/(light(getComputedStyle(bg).backgroundColor)+.05);
 });
 assert.ok(ratio>=4.5,'Measured contrast '+ratio);
});

test('CompactTurn keeps Raise and the acting seat visible with a long name',async t=>{
 const p=await screen(t,'/simulation');
 await p.selectOption('#player-count','4');
 await p.click('#sim-names summary');
 await p.fill('[data-name="3"]','AlexandraMontgomeryX');
 await p.press('[data-name="3"]','Tab');await p.click('#sim-deal');await p.waitForSelector('#raise');
 const bounds=await p.evaluate(()=>Object.fromEntries(['#raise','.sim-actor h2','.sim-turn-panel','.mp-seat.acting','.mp-board'].map(s=>{
   const e=document.querySelector(s);return [s,e?[e.getBoundingClientRect().top,e.getBoundingClientRect().bottom]:null];
 })));
 assert.ok(bounds['#raise'][1]<=640,JSON.stringify(bounds));
 assert.ok(bounds['.mp-seat.acting'][1]<=bounds['.sim-turn-panel'][0]+1,JSON.stringify(bounds));
 assert.ok(bounds['.mp-seat.acting'][0]>=bounds['.mp-board'][1]-1,JSON.stringify(bounds));
});

test('SetupReasons shows missing-save and ten-seat errors in the current viewport',async t=>{
 const p=await screen(t,'/play');
 await p.waitForURL('**/new-game');
 const resume=p.getByText(/No valid saved game/);
 await resume.waitFor();
 const visible=async el=>{const b=await el.boundingBox();return b.y>=0&&b.y+b.height<640;};
 assert.ok(await visible(resume),'No save explanation');
 await p.selectOption('#mp-count','10');
 for(const n of [0,9]){
   const field=p.locator('#mp-name-'+n);
   await field.fill('');await p.click('.setup-start button');
   assert.ok(await visible(field)&&await visible(p.locator('#name-error')),'Name error at '+n);
   assert.ok(await field.evaluate(el=>el===document.activeElement));
   assert.ok(await p.locator('#setup-names .setup-row').evaluateAll(rows=>rows.every(row=>{
     const input=row.querySelector('input').getBoundingClientRect();
     const number=row.querySelector('.seat-number').getBoundingClientRect();
     return Math.abs(number.top+number.height/2-input.top-input.height/2)<1;
   })),'Seat badges stay centered on the input even when an error wraps');
   await field.fill('Player '+(n+1));
 }
});

test('NetLesson explains the first hand gain and treats betting as optional',async t=>{
 const p=await screen(t,'/tutorial');
 await p.click('[data-lesson="first"]');
 for(let i=0;i<10&&!await p.locator('#tutorial-all').count();i++){
   const kind=await p.locator('#tutorial-turn').getAttribute('data-kind');
   if(kind==='peek'){await p.click('#peek-button');await p.click('#tutorial-next');}
   else if(['call','check'].includes(kind)){await p.click('#tutorial-turn [data-bet]:not([inert])');await p.click('#action-confirm');}
   else if(['ready','showdown'].includes(kind))await p.click('[data-command="'+kind+'"]');
   else await p.click('#tutorial-next');
 }
 assert.match(await p.innerText('body'),/You gained 2 chips[\s\S]*put in 2 and collected 4/);
 await p.goto(new URL('/study',p.url()).href);
 assert.match(await p.innerText('body'),/You can bet before the flop/);
});

test('BackLayers dismisses the topmost dialog before leaving a direct link or in-app route',async t=>{
 const p=await screen(t,'/equity');
 const back=async selector=>{
   await p.evaluate(()=>history.back());
   await p.locator(selector).waitFor({state:'hidden'});
 };
 await p.click('[data-eq-slot="p:0:0"]');
 await back('#equity-picker');
 assert.equal(new URL(p.url()).pathname,'/equity');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.eqSlot),'p:0:0');
 await p.evaluate(()=>history.back());await p.waitForURL('**/study');
 await p.click('[data-nav=equity]');await p.click('[data-eq-slot="p:0:1"]');
 await back('#equity-picker');
 assert.equal(new URL(p.url()).pathname,'/equity');
 await p.goto(new URL('/new-game',p.url()).href);await p.selectOption('#mp-count','2');
 await p.click('.setup-start button');await p.click('[data-command=ready]');
 await p.click('[data-bet=fold]');await back('#confirm-action');
 assert.equal(await p.locator('dialog[open]').count(),0);
 await p.click('#settings-open');
 const row=p.locator('.local-player-management').last();
 await row.locator('summary').click();await row.locator('[data-remove-player]').click();
 await back('#confirm-action');
 assert.ok(await row.locator('[data-remove-player]').isVisible());
 assert.ok(await row.locator('[data-remove-player]').evaluate(el=>el===document.activeElement));
 await back('#settings-panel');assert.ok(await p.isVisible('#peek-button'));
});

test('HostRoundTrip handles a timed break, a host departure and replacement before next deal',async t=>{
 const host=await screen(t,'/online',360,720);
 const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
 const guest=await host.context().browser().newPage({viewport:{width:320,height:640},reducedMotion:'reduce'});
 guest.setDefaultTimeout(3500);
 await host.fill('#online-name','Ivy');await click(host,'Create room');
 const code=(await host.innerText('.room-invite strong')).split(' ')[1];
 async function join(h,g,name){
   await g.goto(new URL('/online?room='+code,h.url()).href);
   await g.fill('#online-name',name);await click(g,'Join room');
   await click(h,'Requests · 1');await click(h,'Approve player');await h.keyboard.press('Escape');
   await click(g,'Ready');
 }
 await join(host,guest,'Sam');
 await click(host,'Ready');await click(host,'Start game');await click(host,'Deal hole cards');
 const first=await Promise.any([host,guest].map(p=>p.waitForSelector('[data-bet=fold]').then(()=>p)));
 if(first===guest){await guest.click('[data-bet=call]');await guest.click('#confirm-action .primary, #confirm-action .action-row button:first-child');}
 await host.waitForSelector('[data-bet=fold]');
 await click(guest,'Request break');await host.click('#break-shortcut');
 await click(host,'Cancel');await host.keyboard.press('Escape');
 await host.evaluate(()=>history.back());
 await host.click('#confirm-action .action-row button:first-child');
 const popup=guest.locator('#winner-popup');
 await popup.waitFor();
 assert.equal(await popup.getByText('Next hand').count(),0);
 assert.ok(await popup.getByText('Invite player').isVisible());
 await guest.evaluate(()=>history.back());
 await guest.waitForFunction(()=>!document.querySelector('#winner-popup').open||document.querySelector('#confirm-action').open);
 assert.deepEqual(await guest.locator('dialog[open]').evaluateAll(ds=>ds.map(d=>d.id)),[]);
 await click(guest,'Invite player');
 await guest.keyboard.press('Escape');
 await join(guest,host,'Jo');
 await click(guest,'Next hand');await guest.waitForSelector('text=Deal hole cards');
});

test('SaveRecovery retries the latest hand and resumes with private cards hidden',async t=>{
 const p=await localGame(t);
 await p.click('[data-command=ready]');
 await p.evaluate(()=>{
   window.restoreWrites=Storage.prototype.setItem;
   Storage.prototype.setItem=()=>{throw new Error('storage blocked');};
 });
 await p.click('#game-home');
 await p.click('#home-save');
 assert.ok(await p.isVisible('#home-confirm'));
 assert.match(await p.innerText('#home-description'),/could not be saved/);
 await p.evaluate(()=>{Storage.prototype.setItem=window.restoreWrites;});
 await p.click('#home-save');await p.waitForURL(new URL('/',p.url()).href);
 await p.reload();await p.click('#resume-game');await p.waitForSelector('[data-command=ready]');
 assert.equal(await p.locator('#private-cards .card').count(),0);
});

test('CrowdedTurn keeps Raise usable after multiple calls with ten long names',async t=>{
 const p=await screen(t,'/simulation');
 await p.selectOption('#player-count','10');
 await p.click('#sim-names summary');
 for(let i=0;i<10;i++)await p.fill('[data-name="'+i+'"]','AlexandraMontgomery'+i);
 await p.press('[data-name="9"]','Tab');await p.click('#sim-deal');
 for(let i=0;i<2;i++){
   await p.click('#call-check');await p.click('#sim-confirm-yes');
 }
 const box=await p.locator('#raise').boundingBox();
 assert.ok(box.height>=48&&box.y+box.height<=640,JSON.stringify(box));
});

test('CloseTestRoom removes the invitation from the guest after deleting a disposable room',async t=>{
 const host=await screen(t,'/online');
 const guest=await host.context().browser().newPage({viewport:{width:320,height:640},reducedMotion:'reduce'});
 guest.setDefaultTimeout(3500);
 const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
 await host.fill('#online-name','Test host');await click(host,'Create room');
 const code=(await host.innerText('.room-invite strong')).split(' ')[1];
 await guest.goto(new URL('/online?room='+code,host.url()).href);
 await guest.fill('#online-name','Test guest');await click(guest,'Join room');
 await click(host,'Requests · 1');await click(host,'Approve player');await host.keyboard.press('Escape');
 await guest.waitForSelector('.room-invite');
 await host.click('#online-settings');await click(host,'Delete room');await host.click('#confirm-action .danger');
 await guest.getByRole('heading',{name:'Room closed'}).waitFor();
 assert.equal(new URL(guest.url()).search,'');
 assert.equal(await guest.inputValue('#online-code'),'');
 assert.equal(await guest.inputValue('#online-name'),'Test guest');
 assert.equal(await guest.innerText('.entry-form .primary'),'Create room');
});

test('ManualSeats starts clockwise with the chosen first dealer and no preview',async t=>{
 const p=await screen(t,'/new-game');
 await p.selectOption('#mp-count','2');
 assert.equal(await p.getByRole('checkbox',{name:'Shuffle seats'}).isChecked(),false);
 assert.equal(await p.locator('.setup-row').first().innerText().then(s=>s.includes('Dealer')),true);
 await p.fill('#mp-name-0','Lee');await p.fill('#mp-name-1','Sam');
 await p.click('.setup-start button');
 await p.waitForSelector('[data-command=ready]');
 const dealer=p.locator('#shared-table .mp-seat').filter({has:p.locator('.dealer')});
 assert.match(await dealer.innerText(),/Lee/);
 assert.match(await dealer.innerText(),/BTN \/ SB/);
});

test('FixedSeats keeps numbers stationary and supports keyboard moves from the drag handles',async t=>{
 const p=await screen(t,'/new-game');
 await p.selectOption('#mp-count','4');
 const names=()=>p.locator('#setup-names input').evaluateAll(list=>list.map(x=>x.value));
 const order=['Alex','Blair','Casey','Drew'];
 for(const [i,n] of order.entries())await p.fill('#mp-name-'+i,n);
 assert.equal(await p.locator('#setup-names select').count(),0);
 const handles=p.locator('.seat-handle');
 await handles.nth(3).focus();
 await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowUp');
 assert.deepEqual(await names(),['Alex','Drew','Blair','Casey']);
 await handles.first().press('End');
 await p.reload();
 assert.deepEqual(await names(),['Drew','Blair','Casey','Alex']);
 await p.click('.setup-start button');await p.waitForSelector('[data-command=ready]');
 assert.match(await p.locator('#shared-table .mp-seat:has(.dealer)').innerText(),/Drew/);
});

test('DragSeats moves in both directions, supports cancel and leaves input editing alone',async t=>{
 const p=await screen(t,'/new-game',390,844);
 await p.selectOption('#mp-count','4');
 const names=()=>p.locator('#setup-names input').evaluateAll(list=>list.map(x=>x.value));
 const handle=i=>p.locator('.seat-handle').nth(i-1);
 assert.equal(await handle(4).count(),1);
 await p.fill('#mp-name-3','Drew');
 await handle(4).dragTo(handle(2),{steps:8});
 assert.deepEqual(await names(),['Player 1','Drew','Player 2','Player 3']);
 await handle(1).dragTo(handle(4),{steps:8});
 assert.deepEqual(await names(),['Drew','Player 2','Player 3','Player 1']);
 const start=await handle(1).boundingBox(),end=await handle(2).boundingBox();
 await p.mouse.move(start.x+15,start.y+15);await p.mouse.down();await p.mouse.move(end.x+15,end.y+15);
 await p.keyboard.press('Escape');await p.mouse.up();
 assert.equal(await p.inputValue('#mp-name-0'),'Drew');
});

test('LiftSeat keeps the name and dots under the pointer while seat numbers stay fixed',async t=>{
 const p=await screen(t,'/new-game',390,844,true);
 await p.selectOption('#mp-count','4');
 await p.fill('#mp-name-1','Drew');
 const row=p.locator('.setup-row').nth(1);
 const input=row.locator('input'),dots=row.locator('.seat-handle svg');
 const numbers=()=>p.locator('.seat-number').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().y));
 const fixed=await numbers(),field=await input.boundingBox(),grip=await dots.boundingBox();
 await p.mouse.move(grip.x+8,grip.y+10);await p.mouse.down();
 for(const dy of [19,77]){
   await p.mouse.move(grip.x+8,grip.y+10+dy);
   assert.ok(Math.abs((await input.boundingBox()).y-field.y-dy)<1,'Name follows the pointer');
   assert.ok(Math.abs((await dots.boundingBox()).y-grip.y-dy)<1,'Dots move with the name');
   assert.equal(await input.inputValue(),'Drew');
   assert.deepEqual(await numbers(),fixed);
 }
 await p.mouse.up();
 assert.equal(await p.inputValue('#mp-name-2'),'Drew');
 assert.equal(await p.locator('.seat-handle:focus').count(),0);
 assert.deepEqual(await numbers(),fixed);
});

test('TouchSeats scrolls the list during a long drag from seat one to ten',async t=>{
 const p=await screen(t,'/new-game');
 await p.selectOption('#mp-count','10');
 const handle=p.locator('.seat-handle').first();
 await handle.evaluate(el=>el.scrollIntoView({block:'center'}));
 const box=await handle.boundingBox();
 const cdp=await p.context().newCDPSession(p);
 const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:box.x+15,y}]:[]});
 await touch('touchStart',box.y+20);await touch('touchMove',563);
 await p.locator('.setup-row.drag-target:last-child').waitFor({timeout:1500});
 await touch('touchEnd');
 assert.equal(await p.inputValue('#mp-name-9'),'Player 1');
 await p.reload();
 assert.equal(await p.inputValue('#mp-name-0'),'Player 2');
});

test('ShuffleDraft preserves names, checkbox and hidden seats while Reset returns to manual order',async t=>{
 const p=await screen(t,'/new-game');
 await p.selectOption('#mp-count','4');
 await p.locator('.seat-handle').last().press('Home');
 const shuffle=p.getByRole('checkbox',{name:'Shuffle seats'});
 await shuffle.check();
 assert.equal(await p.locator('.seat-number,.seat-handle,.first-dealer').count(),0);
 await p.fill('#mp-name-2','Taylor');await p.selectOption('#mp-count','2');
 await p.reload();assert.ok(await shuffle.isChecked());
 assert.equal(await p.inputValue('#mp-name-0'),'Player 4');
 await p.selectOption('#mp-count','4');await shuffle.uncheck();
 assert.equal(await p.inputValue('#mp-name-2'),'Taylor');
 assert.equal(await p.locator('.seat-handle').count(),4);
 await shuffle.check();await p.click('#reset-setup');await p.click('#reset-confirm');
 assert.equal(await shuffle.isChecked(),false);
 assert.equal(await p.inputValue('#mp-name-0'),'Player 1');
});

test('SeatDraw commits the shuffled order once and waits for the first deal through reload and Save & leave',async t=>{
 const p=await screen(t,'/new-game',320,640,true);
 await p.selectOption('#mp-count','4');
 await p.click('label:has(input[value="tournament"])');
 await p.check('#shuffle-seats');
 const names=['Ana','Ben','Chris','Dev'];
 for(const [i,n] of names.entries())await p.fill('#mp-name-'+i,n);
 // A reproducible source at the browser boundary. Seat 1 is never swapped back.
 await p.evaluate(()=>{crypto.getRandomValues=arr=>arr.fill(0);});
 await p.click('.setup-start button');
 const order=()=>p.locator('.seat-draw li strong').allTextContents();
 const expected=['Ben','Chris','Dev','Ana'];
 assert.deepEqual(await order(),expected);
 assert.match(await p.locator('.seat-draw li').first().innerText(),/Dealer/);
 assert.match(await p.locator('.seat-draw li').nth(1).innerText(),/Small blind/);
 assert.match(await p.locator('.seat-draw li').nth(2).innerText(),/Big blind/);
 await p.reload();
 assert.deepEqual(await order(),expected);
 await p.click('#settings-open');await p.click('#save-leave');await p.click('#home-save');
 await p.click('#resume-game');
 assert.deepEqual(await order(),expected);
 assert.equal(await p.locator('#pocket-app .mini-holes').count(),0);
 await p.getByRole('button',{name:'Deal first hand'}).click();
 await p.waitForSelector('[data-command=ready]');
 const seats=p.locator('#shared-table .mp-seat');
 assert.deepEqual(await seats.evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label'))),expected.map((n,i)=>'Seat '+(i+1)+': '+n));
 assert.match(await seats.first().innerText(),/BTN/);
});

test('SeatLayout gives all ten names equal space and keeps the shuffled list readable at 320px',async t=>{
 const p=await screen(t,'/new-game',320,640,true);
 await p.selectOption('#mp-count','10');
 const widths=await p.locator('.setup-row input').evaluateAll(xs=>xs.map(x=>x.clientWidth));
 assert.equal(new Set(widths).size,1);
 assert.ok(widths[0]>=160);
 const names=Array.from({length:10},(_,i)=>i<2?'Sam':'AlexandraMontgomery'+i);
 for(const [i,n] of names.entries())await p.fill('#mp-name-'+i,n);
 await p.check('#shuffle-seats');await p.click('.setup-start button');
 assert.deepEqual((await p.locator('.seat-draw strong').allTextContents()).sort(),names.sort());
 assert.deepEqual(await p.locator('.draw-number').allTextContents(),['1','2','3','4','5','6','7','8','9','10']);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const deal=p.locator('[data-command="dealFirst"]');
 assert.ok((await deal.boundingBox()).width>=280);
 await p.locator('.seat-draw li').last().evaluate(el=>el.scrollIntoView({block:'center'}));
 const last=await p.locator('.seat-draw li').last().boundingBox();
 assert.ok(last.y+last.height<=(await deal.boundingBox()).y);
});

test('SeatRetention preserves a valid unchanged draw, protects it on cancellation, then rotates the button normally',async t=>{
 const p=await screen(t,'/new-game',390,844);
 await p.selectOption('#mp-count','2');await p.check('#shuffle-seats');
 await p.fill('#mp-name-0','Jo');await p.fill('#mp-name-1','Kai');
 await p.evaluate(()=>{crypto.getRandomValues=arr=>arr.fill(1);});
 await p.click('.setup-start button');
 assert.deepEqual(await p.locator('.seat-draw strong').allTextContents(),['Jo','Kai']);
 assert.match(await p.locator('.seat-draw li').first().textContent(),/Dealer · Small blind/);
 await p.goto(new URL('/new-game',p.url()).href);
 await p.check('#shuffle-seats');await p.click('.setup-start button');await p.click('#replace-cancel');
 await p.goto(new URL('/play',p.url()).href);
 assert.deepEqual(await p.locator('.seat-draw strong').allTextContents(),['Jo','Kai']);
 await p.click('[data-command=dealFirst]');await p.click('[data-command=ready]');
 await p.click('#turn-surface [data-bet=fold]');await p.click('#action-confirm');await p.click('#winner-continue');
 await p.waitForSelector('[data-command=ready]');
 assert.ok(await p.locator('[aria-label="Seat 2: Kai"] .dealer').isVisible());
 assert.equal(await p.locator('.seat-draw').count(),0);
});

test('ShuffleIdentity keeps original player numbers for matching names through reload',async t=>{
 const p=await screen(t,'/new-game');
 await p.selectOption('#mp-count','4');
 await p.check('#shuffle-seats');
 await p.fill('#mp-name-0','Jo  Lee');await p.fill('#mp-name-2',' jo lee ');
 const rows=p.locator('.setup-row');
 assert.match(await rows.nth(0).innerText(),/Player 1/);
 assert.match(await rows.nth(2).innerText(),/Player 3/);
 await p.evaluate(()=>{crypto.getRandomValues=arr=>arr.fill(0);});
 await p.click('.setup-start button');
 const draw=p.locator('.seat-draw li');
 for(let i=0;i<2;i++){
   assert.match(await draw.nth(1).innerText(),/jo lee\s*· Player 3/);
   assert.match(await draw.nth(3).innerText(),/Jo Lee\s*· Player 1/);
   if(!i)await p.reload();
 }
});

async function headsUpTurn(t,height=568,seed=42){
 const p=await screen(t,'/new-game',320,height);
 await p.selectOption('#mp-count','2');
 await p.evaluate(n=>{crypto.getRandomValues=arr=>arr.fill(n=n*16807%2147483647);},seed);
 await p.click('.setup-start button');
 while(!await p.locator('#peek-button').count()){
   await p.click('[data-command=continue],[data-command=ready]');
 }
 return p;
}
test('ShortPhone shows all legal actions without scrolling the turn',async t=>{
 const p=await headsUpTurn(t);
 for(const s of ['[data-bet=fold]','[data-bet=call]','#raise-action']){
   const b=await p.locator(s).boundingBox();
   assert.ok(b.height>=44&&b.y>=0&&b.y+b.height<=568,JSON.stringify(b));
 }
});

async function runThree(t,height=640){
 const p=await headsUpTurn(t,height);
 await p.press('#mp-amount','End');await p.click('#raise-action');await p.click('#action-confirm');
 await p.click('[data-command=ready]');await p.click('[data-bet=call]');await p.click('#action-confirm');
 for(let i=0;i<2;i++){await p.click('[data-command=ready]');await p.click('[data-vote="3"]');}
 for(let i=0;i<9;i++)await p.click('[data-command=continue]');
 await p.waitForSelector('#winner-popup[open]');
 return p;
}
test('ThreeRuns shows all three winners before scrolling the dialog',async t=>{
 const p=await runThree(t);
 const box=await p.locator('#winner-summary').boundingBox();
 for(const letter of 'ABC'){
   const line=await p.locator('#winner-summary').getByText('Board '+letter,{exact:true}).first().boundingBox();
   assert.ok(line.y+line.height<=box.y+box.height,letter+' outside summary');
 }
});

test('LandscapeReview keeps the pot visible and scrolls past expanded boards',async t=>{
 const p=await runThree(t);await p.click('#winner-review');
 await p.setViewportSize({width:640,height:320});
 for(const toggle of await p.locator('#mp-community [data-board-toggle]').all())
   if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
 await p.locator('#hand-result-title').evaluate(el=>el.scrollIntoView({block:'center'}));
 const pot=await p.locator('.game-screen .pot-strip').boundingBox();
 const target=await p.locator('#hand-result-title').boundingBox();
 assert.ok(pot.y>=-1&&pot.y+pot.height<target.y&&target.y<320);
 assert.ok(await p.locator('#hand-result-title').evaluate(el=>{
   const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+5,r.y+5));
 }));
 await p.click('#turn-surface .history-jump');
 const history=await p.locator('.game-screen .public-history h2').boundingBox();
 assert.ok(history.y>=pot.y+pot.height,'History starts at '+history.y+', pot ends at '+(pot.y+pot.height));
});

test('SetupFirstSeat shows a full name field above Start and signals ten seats',async t=>{
 const p=await screen(t,'/new-game');
 const field=await p.locator('#mp-name-0').boundingBox();
 assert.ok(field.y+field.height<=(await p.locator('.setup-start').boundingBox()).y);
 await p.selectOption('#mp-count','10');await p.check('#shuffle-seats');await p.click('.setup-start button');
 assert.match(await p.locator('.seat-preview .subtle').innerText(),/scroll.*10/i);
});

test('LargeDeal names the destination during a locked face-down deal',async t=>{
 const p=await screen(t,'/new-game');
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.selectOption('#mp-count','10');await p.fill('#mp-name-1','Lou');
 await p.click('.setup-start button');
 await p.getByText(/Dealing to Lou · 1 of 20/).waitFor();
 assert.equal(await p.locator('.mini-holes [data-suit],.mp-flight[data-suit]').count(),0);
 await p.getByText(/Dealing to Player 3 · 2 of 20/).waitFor();
 const deck=await p.locator('#mp-deck').boundingBox();
 assert.ok(deck.y+deck.height<=640);
});

test('NamedReady reaches a four-player showdown in 52 taps with every decision confirmed',async t=>{
 const p=await screen(t,'/new-game',360,740);
 await p.selectOption('#mp-count','4');
 await p.click('.setup-start button');
 let taps=0;
 const tap=async s=>{await p.click(s);taps++;};
 for(let street=0;street<4;street++){
   if(street)await tap('[data-command=continue]');
   await p.waitForSelector('[data-command=continue],[data-command=ready]');
   const actor=street?2:4;
   assert.match(await p.locator('#turn-surface').innerText(),new RegExp('Pass to Player '+actor+'.*I’m Player '+actor+' · Ready','s'));
   for(let i=0;i<4;i++){
     if(i)assert.ok(await p.locator('.turn-handoff').isVisible());
     await tap('[data-command=ready]');
     assert.equal(await p.locator('#private-cards [data-suit]').count(),0);
     await tap('[data-bet=check],[data-bet=call]');
     await tap('#action-confirm');
   }
 }
 await tap('[data-command=showdown]');
 assert.equal(taps,52);await p.waitForSelector('#winner-popup[open]');
});

test('VoteHint explains one vote and links to eligible hands on a short phone',async t=>{
 const p=await headsUpTurn(t);
 await p.press('#mp-amount','End');await p.click('#raise-action');await p.click('#action-confirm');
 await p.click('[data-command=ready]');await p.click('[data-bet=call]');await p.click('#action-confirm');
 await p.click('[data-command=ready]');
 assert.match(await p.locator('#turn-surface').innerText(),/share of the pot.*vote for 1 ends voting/s);
 await p.getByText('View hands (1)').click();
 const hands=await p.locator('.vote-hands').boundingBox();
 assert.ok(hands.y+hands.height<=569);
 await p.click('[data-vote="1"]');await p.getByText('Deal flop').first().waitFor();
});

test('PickerOwner shows the last pick separately from the next slot, including P10 and board',async t=>{
 const p=await screen(t,'/equity',320,568,true);
 await p.selectOption('#eq-count','10');
 await p.fill('#eq-name-1','Jen');await p.press('#eq-name-1','Tab');
 for(const [key,owner,card,description] of [['p:1','P2 Jen','Ac','Ace of clubs'],['p:9','P10 Player 10','Kh','King of hearts'],['b','Board','7d','Seven of diamonds']]){
   if(key==='b')await p.click('[data-eq-stage="3"]');
   await p.click('[data-eq-slot="'+key+':0"]');
   await p.click('[data-eq-card="'+card+'"]');
   assert.match(await p.innerText('#eq-picker-title'),/Choose card 2/);
   assert.ok((await p.innerText('#eq-picked')).includes('Last pick · '+description));
   assert.ok((await p.locator('.picker-prefix').boundingBox()).width>30);
   assert.ok((await p.innerText('.picker-key')).replace(/\s+/g,' ').includes(owner));
   assert.ok(await p.isDisabled('#eq-picker-clear'));await p.click('#eq-picker-close');
   await p.click('[data-eq-slot="'+key+':0"]');
   assert.match(await p.innerText('#eq-picked'),/Selected/);
   await p.click('[data-eq-card="2s"]');await p.click('#eq-picker-close');
   await p.click('[data-eq-slot="'+key+':0"]');await p.click('#eq-picker-clear');
   assert.match(await p.getAttribute('[data-eq-slot="'+key+':0"]','aria-label'),/Choose card/i);
 }
});

test('ShortSetup leaves room for the first player at 320 by 568',async t=>{
 const p=await screen(t,'/new-game',320,568);
 const row=await p.locator('#mp-name-0').boundingBox();
 assert.ok(row.y+row.height<=(await p.locator('.setup-start').boundingBox()).y);
});

test('RunChanges keeps both players’ net results visible on a short phone',async t=>{
 const p=await runThree(t,568);
 const summary=p.locator('#winner-summary');
 const text=await summary.innerText();
 assert.ok(text.includes('−')&&text.includes('+'),text);
 assert.ok(await summary.evaluate(el=>el.scrollHeight===el.clientHeight),text);
});

test('TournamentTurn shows the full raise button after calls on a small phone',async t=>{
 const p=await screen(t,'/new-game',320,568);
 await p.selectOption('#mp-count','4');
 await p.click('label:has(input[value="tournament"])');
 await p.fill('#mp-name-3','AlexandraMontgomeryX');
 await p.click('.setup-start button');
 for(let i=0;i<4;i++){
   await p.click('[data-command=ready]');
   const raise=await p.locator('#raise-action').boundingBox();
   assert.ok(raise.y+raise.height<=568,'preflop action '+i+' ends at '+(raise.y+raise.height));
   await p.click('[data-bet=call],[data-bet=check]');await p.click('#action-confirm');
 }
 await p.click('[data-command=continue]');await p.click('[data-command=ready]');
 assert.equal(await p.locator('#mp-community .card[data-suit]:visible').count(),3);
 for(let i=0;i<2;i++){
   await p.click('[data-bet=check]');await p.click('#action-confirm');await p.click('[data-command=ready]');
 }
 const bet=await p.locator('#raise-action').boundingBox();
 assert.ok(bet.y+bet.height<=568,'flop bet ends at '+(bet.y+bet.height));
});

async function soundSettings(p) {
 await p.click('#settings-open:visible, #simulation-settings:visible');
 await p.click('#tab-play');
}

test('GameSound starts at 100% and keeps a chosen level across mute and reload',async t=>{
 const p=await screen(t,'/',320,568);
 await p.addInitScript(()=>{
   const connect=GainNode.prototype.connect;
   GainNode.prototype.connect=function(target){
     if(target instanceof AudioDestinationNode)window.outputLevel=this.gain;
     return connect.apply(this,arguments);
   };
 });
 await p.reload();
 const response=p.waitForResponse(r=>r.url().includes('/sounds/'));
 await soundSettings(p);
 const sound=p.locator('#setting-sound'),volume=p.getByRole('slider',{name:'Volume',exact:true});
 assert.equal(await sound.isChecked(),true);
 assert.equal(await volume.count(),1);
 assert.equal(await volume.inputValue(),'100');
 assert.equal((await response).headers()['content-type'],'audio/wav');
 assert.equal(await p.evaluate(()=>window.outputLevel.value),1);
 await volume.press('Home');
 assert.equal(await p.locator('#sound-preview').isDisabled(),true);
 await volume.press('PageUp');
 assert.equal(await p.textContent('#setting-volume-value'),'10%');
 await p.waitForFunction(()=>Math.abs(window.outputLevel.value-.1)<.001);
 await sound.uncheck();
 await p.reload();await soundSettings(p);
 assert.equal(await sound.isChecked(),false);
 assert.match(await p.locator('label[for=setting-sound]').innerText(),/Muted/);
 assert.equal(await p.locator('#sound-preview').isDisabled(),true);
 await sound.check();
 assert.equal(await volume.inputValue(),'10');
 await p.waitForFunction(()=>Math.abs(window.outputLevel.value-.1)<.001);
 await volume.press('End');await p.reload();await soundSettings(p);
 assert.equal(await volume.inputValue(),'100');
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),320);
});

// Observe what actually reaches Web Audio, including the selected sample, not game state.
async function listen(p){
 await p.addInitScript(()=>{
   window.played=[];
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(when,from,duration){
     const rate=this.buffer.sampleRate;
     const samples=this.buffer.getChannelData(0).slice(Math.round(from*rate),Math.round((from+duration)*rate));
     start.apply(this,arguments);
     window.played.push(samples.some(v=>Math.abs(v)>.002)?Math.round(1000*from):'silent');
   };
 });
 await p.reload();
 await soundSettings(p);
 await p.check('#setting-sound');
 // Isolate the preview at click time, after any cold-start Settings taps.
 await p.locator('#sound-preview').evaluate(button=>button.addEventListener('click',()=>{
   window.played.length=0;
 },{capture:true,once:true}));
 await p.click('#sound-preview');
 await p.waitForFunction(()=>window.played.length>=3);
 assert.deepEqual(await p.evaluate(()=>window.played.splice(0)),[0,1210,7030]);
 await p.click('#settings-close');
 assert.deepEqual(await p.evaluate(()=>window.played.splice(0)),[4520]);
 return ()=>p.evaluate(()=>window.played.splice(0));
}

test('Button sounds can be auditioned, persist for navigation, and respect mute',async t=>{
 const p=await screen(t,'/');
 const heard=await listen(p);
 await soundSettings(p);
 assert.deepEqual(await heard(),[4520,4520]);
 for(const [style,offset] of [['table',6744],['card',4520],['chip',7281]]){
   await p.click('#setting-buttonSound input[value='+style+']');
   assert.deepEqual(await heard(),[offset]);
 }
 await p.reload();
 await p.click('[data-nav=modes]');
 await p.waitForFunction(()=>window.played.length);
 assert.deepEqual(await heard(),[7281]);
 await soundSettings(p);
 assert.equal(await p.isChecked('#setting-buttonSound input[value=chip]'),true);
 await heard();await p.uncheck('#setting-sound');
 await p.click('#settings-close');await p.click('[data-nav=home]');
 assert.deepEqual(await heard(),[]);
});

test('GameSound plays only confirmed actions and one public reveal, with no Peek, vote or restored audio',async t=>{
 const p=await screen(t,'/new-game',360,740);
 const heard=await listen(p);
 await p.selectOption('#mp-count','2');await p.click('.setup-start button');
 await p.click('[data-command=ready]');
 assert.deepEqual(await heard(),[1210,1670,2130,2590]);
 await p.press('#peek-button','Space');await p.click('#details-toggle');
 assert.deepEqual(await heard(),[]);
 await p.click('[data-bet=fold]');await p.click('#action-cancel');
 assert.deepEqual(await heard(),[4520]);
 await p.press('#mp-amount','End');await p.click('#raise-action');await p.click('#action-confirm');
 assert.deepEqual(await heard(),[4520,8010]);
 await p.click('[data-command=ready]');await p.click('[data-bet=call]');await p.click('#action-confirm');
 assert.deepEqual(await heard(),[4520,8010,8760]);
 await p.click('[data-command=ready]');await p.click('[data-vote="1"]');
 assert.deepEqual(await heard(),[]);
 for(let i=0;i<3;i++)await p.click('[data-command=continue]');
 await p.waitForSelector('#winner-popup[open]');
 assert.deepEqual(await heard(),[6260,3970,4420,4870,6260,5320,6260,5770,10080]);
 await p.click('#winner-review');
 await p.reload();
 assert.deepEqual(await heard(),[]);
});

test('GameSound uses recorded cards in Simulation and skips chip payouts in deal-only mode',async t=>{
 const p=await screen(t,'/simulation',390,820);
 const heard=await listen(p);
 await p.selectOption('#player-count','4');
 await p.click('#sim-deal');
 await p.waitForSelector('#fold');
 assert.deepEqual(await heard(),[1210,1670,2130,2590,3050,3510,1210,1670]);
 await p.click('#fold');await p.click('#sim-confirm-no');
 assert.deepEqual(await heard(),[4520]);
 await p.click('#fold');await p.click('#sim-confirm-yes');
 assert.deepEqual(await heard(),[4520,6260]);
 await p.click('label:has(#deal-only)');await p.click('#sim-confirm-yes');
 for(let i=0;i<4;i++)await p.click('#sim-deal');
 await p.waitForSelector('#sim-winner[open]');
 assert.deepEqual(await heard(),[1210,1670,2130,2590,3050,3510,1210,1670,6260,3970,4420,4870,6260,5320,6260,5770,14130]);
 await p.click('#sim-winner-close');
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('#sim-repeat');
 await p.waitForSelector('.fx-shuffle');
 assert.deepEqual(await heard(),[0]);
 await p.click('.fx-shuffle button');
 await p.click('#sim-pause');
 await p.click('#study-tools summary');
 await p.click('#next');
 await p.waitForSelector('#next:enabled');
 assert.deepEqual(await heard(),[1210]);
});

test('GameSound plays the real shuffle, varied slides and chips only for a fold win',async t=>{
 const p=await screen(t,'/new-game',390,844);
 const heard=await listen(p);
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.selectOption('#mp-count','2');await p.click('.setup-start button');
 await p.waitForSelector('[data-command=ready]',{timeout:10000});
 assert.deepEqual(await heard(),[0,1210,1670,2130,2590]);
 await p.click('[data-command=ready]');await p.click('[data-bet=fold]');
 await p.click('#action-confirm');
 assert.deepEqual(await heard(),[4520,6260,9260]);
});

test('GameSound plays a single reveal and win after manual Showdown and keeps a checked street quiet until confirmed',async t=>{
 const p=await screen(t,'/new-game',360,720);
 const heard=await listen(p);
 await p.selectOption('#mp-count','2');await p.click('.setup-start button');
 for(let street=0;street<4;street++){
   if(street)await p.click('[data-command=continue]');
   for(let i=0;i<2;i++){
     await p.click('[data-command=ready]');
     await p.click('[data-bet=call],[data-bet=check]');
     await p.click('#action-confirm');
   }
 }
 assert.deepEqual(await heard(),[1210,1670,2130,2590,4520,7030,4520,6720,6260,3970,4420,4870,4520,6720,4520,6720,6260,5320,4520,6720,4520,6720,6260,5770,4520,6720,4520,6720]);
 await p.click('[data-command=showdown]');
 assert.deepEqual(await heard(),[8760,10080]);
});

test('GameSound can fail to load without preventing play',async t=>{
 const p=await screen(t,'/new-game');
 let requests=0;
 await p.route('**/sounds/*',r=>{requests++;return r.abort();});
 await soundSettings(p);await p.check('#setting-sound');await p.click('#sound-preview');
 await p.waitForSelector('#sound-status:not(:empty)');
 await p.click('#settings-close');await p.click('.setup-start button');
 await p.click('[data-command=ready]');await p.click('[data-bet=call]');await p.click('#action-confirm');
 assert.ok(await p.locator('.turn-handoff').isVisible());
 assert.ok(requests<=2,'Do not retry the failed sound file on every tap');
});

test('GameSound loads on demand and turning it off stops the entire preview',async t=>{
 const p=await screen(t,'/new-game',390,844);
 const requests=[];
 p.on('request',req=>{if(req.url().includes('/sounds/'))requests.push(req.url());});
 await p.addInitScript(()=>{
   window.liveSources=new Set();
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
     start.apply(this,args);window.liveSources.add(this);
     this.addEventListener('ended',()=>window.liveSources.delete(this));
   };
 });
 await p.reload();
 assert.equal(requests.length,0);
 await p.click('.setup-start button');await p.click('[data-command=ready]');
 assert.equal(requests.length,1);
 await soundSettings(p);
 await p.check('#setting-sound');await p.click('#sound-preview');
 await p.waitForFunction(()=>window.liveSources.size===3);
 await p.uncheck('#setting-sound');
 await p.waitForFunction(()=>window.liveSources.size===0,null,{timeout:750});
 assert.equal(requests.length,1);
 await p.click('#settings-close');
 await p.click('[data-bet=call]');await p.click('#action-confirm');
 assert.equal(await p.evaluate(()=>window.liveSources.size),0);
});

async function checkDeckAlignment(p,deckId,burnId){
 const deck=await p.locator(deckId).boundingBox();
 const burn=await p.locator(burnId).boundingBox();
 const center=await p.locator('.mp-center:visible').boundingBox();
 assert.ok(Math.abs(deck.y-burn.y)<1,'Deck and burn tops at '+deck.y+' and '+burn.y);
 assert.equal(deck.height,burn.height);
 assert.equal(deck.width,burn.width);
 assert.ok(Math.abs((deck.x+burn.x+burn.width)/2-(center.x+center.width/2))<1);
}

test('Dealer flop stages three backs right to left, collects them and spreads in deck order',async t=>{
 const p=await screen(t,'/simulation',320,568,true);
 const heard=await listen(p);
 await p.check('#deal-only');await p.click('#sim-deal');
 await p.waitForSelector('#sim-deal:enabled');await heard();
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('#sim-deal');
 await p.waitForSelector('.flop-card');
 await p.waitForFunction(()=>document.querySelectorAll('.flop-card').length===3);
 const row=await p.waitForFunction(()=>{
   const [left,mid,right]=[...document.querySelectorAll('.flop-card')].map(e=>e.getBoundingClientRect());
   if(left&&mid&&right&&Math.abs(left.right-mid.left)<1&&Math.abs(mid.right-right.left)<1&&Math.abs(left.y-right.y)<1)
     return left.x;
 });
 const start=await row.jsonValue();
 await checkDeckAlignment(p,'#deck-source','#burn-target');
 assert.equal(await p.locator('#sim-community .card[data-suit]').count(),0);
 assert.ok(await p.locator('.dealing-shield').isVisible());
 // The right back slides underneath the middle before the pair moves left.
 for(const pairMoving of [false,true])await p.waitForFunction(({start,pairMoving})=>{
   const cards=[...document.querySelectorAll('.flop-card')];
   if(cards.length!==3)return false;
   const [left,mid,right]=cards.map(el=>el.getBoundingClientRect());
   const [top,middle,bottom]=cards.map(el=>Number(getComputedStyle(el).zIndex));
   if(Math.abs(left.x-start)>1||top<=middle||middle<=bottom)return false;
   return pairMoving
     ?mid.x<left.right-3&&mid.x>left.x+3&&Math.abs(right.x-mid.x)<2
     :Math.abs(mid.x-left.right)<1&&right.x<mid.right-3&&right.x>mid.x+3;
 },{start,pairMoving});
 await p.waitForFunction(()=>document.querySelectorAll('.flop-card .public-flip-face').length===3);
 const faces=await p.locator('.flop-card .public-flip-face').evaluateAll(cards=>cards.map(c=>c.ariaLabel));
 // During the spread the top card leads, uncovering the middle card
 // and then the bottom card at the leftmost community slot.
 const spread=await p.waitForFunction(()=>{
   const cards=[...document.querySelectorAll('.flop-card')];
   if(cards.length!==3)return;
   const [left,mid,right]=cards.map(e=>e.getBoundingClientRect());
   if(left.x+1<mid.x&&right.x<mid.right){
     return {
       layers:cards.map(el=>Number(getComputedStyle(el).zIndex)),
       lead:right.x-mid.x,
       anchor:left.x-document.querySelector('#board-0-0').getBoundingClientRect().x
     };
   }
 });
 const {layers,lead,anchor}=await spread.jsonValue();
 assert.ok(layers[2]>layers[1]&&layers[1]>layers[0],'The rightmost card must slide over the other two');
 assert.ok(lead>1,'The top card leads the spread');
 assert.ok(Math.abs(anchor)<=1,'The bottom card stays in the first slot');
 // The middle card has stopped, while the top card is still sliding off it.
 await p.waitForFunction(()=>{
   const cards=document.querySelectorAll('.flop-card');
   if(cards.length!==3)return false;
   const mid=cards[1].getBoundingClientRect(),right=cards[2].getBoundingClientRect();
   const slot=i=>document.getElementById('board-0-'+i).getBoundingClientRect();
   return Math.abs(mid.x-slot(1).x)<.5&&right.x<slot(2).x-5&&right.x>mid.x;
 });
 await p.waitForSelector('#sim-deal:enabled');
 assert.deepEqual(await p.locator('#sim-community .card[data-suit]').evaluateAll(cards=>cards.map(c=>c.ariaLabel)),faces);
 assert.equal(faces.length,3);
 assert.deepEqual(await heard(),[6260,3970,4420,4870]);
 assert.equal(await p.locator('.flop-card,.dealing-shield').count(),0);
});

test('Pass & Play finishes one public flop after interruption and never repeats its burn',async t=>{
 const p=await localGame(t);
 for(let i=0;i<2;i++){
   await p.click('[data-command=ready]');
   await p.click('[data-bet=call],[data-bet=check]');
   await p.click('#action-confirm');
 }
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('[data-command=continue]');
 await p.waitForSelector('.flop-card');
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await p.waitForSelector('[data-command=ready]');
 assert.equal(await p.locator('.flop-card,.dealing-shield').count(),0);
 assert.equal(await p.locator('#mp-community .card[data-suit]').count(),3);
 assert.equal(await p.textContent('#mp-burn'),'1');
 const faces=await p.locator('#mp-community .card[data-suit]').allTextContents();
 await p.reload();
 await p.waitForSelector('[data-command=ready]');
 assert.deepEqual(await p.locator('#mp-community .card[data-suit]').allTextContents(),faces);
 assert.equal(await p.textContent('#mp-burn'),'1');
 assert.equal(await p.locator('.flop-card,.dealing-shield').count(),0);
});

test('Simulation spreads each new flop on its own board at 4× speed',async t=>{
 const p=await screen(t,'/simulation',360,640);
 const heard=await listen(p);
 await p.check('#deal-only');await p.click('#sim-deal');
 await p.click('#thrice');
 await soundSettings(p);await p.press('#setting-speed','End');await p.click('#settings-close');
 for(let i=0;i<3;i++){
   await heard();
   await p.emulateMedia({reducedMotion:'no-preference'});
   await p.click('#sim-deal');
   await p.waitForSelector('.flop-card');
   await p.waitForSelector('#sim-deal:enabled');
   assert.deepEqual(await heard(),[6260,3970,4420,4870]);
   assert.equal(await p.locator('#sim-board-cards-'+i+' .card[data-suit]:visible').count(),3);
   assert.equal(await p.textContent('#burn-target'),String(3*i+1));
   await p.emulateMedia({reducedMotion:'reduce'});
   for(let j=0;j<2;j++)await p.click('#sim-deal');
 }
 await p.waitForSelector('#sim-winner[open]');
});

test('Simulation brings the flop back into view after a manual burn from Study Tools',async t=>{
 const p=await screen(t,'/simulation',320,568);
 await p.check('#deal-only');await p.click('#sim-deal');
 await p.click('#study-tools summary');await p.click('#next');
 assert.equal(await p.textContent('#burn-target'),'1');
 assert.equal(await p.locator('#sim-community .card[data-suit]').count(),0);
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('#play');
 await p.waitForFunction(()=>document.querySelectorAll('.flop-card').length===3);
 const board=await p.locator('#sim-community').boundingBox();
 for(const el of await p.locator('.flop-card').all()){
   const card=await el.boundingBox();
   assert.ok(card.y>=board.y+board.height&&card.y+card.height<=568,'Card top at '+card.y);
 }
 await p.waitForSelector('#sim-deal:enabled');
 assert.equal(await p.textContent('#burn-target'),'1');
});

test('Pass & Play keeps the flop in its landing position when Ready returns',async t=>{
 const p=await screen(t,'/new-game',390,844);
 await p.selectOption('#mp-count','2');await p.click('.setup-start button');
 for(let i=0;i<2;i++){
   await p.click('[data-command=ready]');
   await p.click('[data-bet=call],[data-bet=check]');
   await p.click('#action-confirm');
 }
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('[data-command=continue]');
 await p.waitForSelector('.flop-card');
 await checkDeckAlignment(p,'#mp-deck','#mp-burn');
 assert.equal(await p.textContent('#mp-community .board-stage'),'Flop');
 const slot=p.locator('#mp-board-0-0'),target=await slot.boundingBox();
 await p.waitForSelector('[data-command=ready]',{timeout:5000});
 const settled=await slot.boundingBox();
 await checkDeckAlignment(p,'#mp-deck','#mp-burn');
 assert.ok(Math.abs(target.y-settled.y)<=1,'Board moved from '+target.y+' to '+settled.y);
 assert.ok(await slot.getAttribute('data-suit'));
});

test('Shuffle matches the recorded riffle, catches up late audio and squares the deck on the tap',async t=>{
 const p=await screen(t,'/simulation',320,568);
 await p.addInitScript(()=>{
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(when,from,length){
     const clock=document.querySelector('.fx-stacks i')?.getAnimations()[0];
     if(clock)window.shufflePlayback={elapsed:clock.currentTime,from:from*1000,length:length*1000};
     return start.apply(this,arguments);
   };
 });
 await p.reload();
 await soundSettings(p);await p.check('#setting-sound');await p.click('#settings-close');
 // Start on a fresh document with persisted sound, then let the audio load late.
 await p.route('**/sounds/*',async route=>{
   await new Promise(resolve=>setTimeout(resolve,170));await route.continue();
 });
 await p.reload();
 await p.emulateMedia({reducedMotion:'no-preference'});
 await p.click('#sim-deal');
 await p.waitForFunction(()=>window.shufflePlayback);
 const audio=await p.evaluate(()=>window.shufflePlayback);
 assert.ok(audio.elapsed>80&&Math.abs(audio.from-audio.elapsed)<25,JSON.stringify(audio));
 assert.ok(Math.abs(audio.from+audio.length-1210)<1);
 const frames=await p.evaluate(()=>{
   const cards=[...document.querySelectorAll('.fx-stacks i')];
   const animations=cards.map(c=>c.getAnimations()[0]);
   animations.forEach(a=>a.pause());
   const at=ms=>{
     animations.forEach(a=>a.currentTime=ms);
     const rects=cards.map(c=>c.getBoundingClientRect());
     return {width:Math.max(...rects.map(r=>r.right))-Math.min(...rects.map(r=>r.left)),top:rects.at(-1).top};
   };
   return [at(130),at(680),at(910),at(970),at(1150)];
 });
 const [split,interleaved,lift,tap,rest]=frames;
 assert.ok(split.width>interleaved.width&&interleaved.width>rest.width+20);
 assert.ok(lift.top<tap.top-5&&Math.abs(tap.top-rest.top)<4);
 await p.click('.fx-shuffle button');
 assert.equal(await p.locator('.fx-shuffle').count(),0);
 await p.waitForSelector('#sim-pause:visible');
});

test('Review01 Ready requires a fresh activation for private cards',async t=>{
 for(const mode of ['hold','tap']){
   const p=await screen(t,'/new-game',390,844);
   await p.click('#setup-options summary');await p.selectOption('#mp-reveal',mode);
   await p.click('.setup-start button');await p.focus('[data-command=ready]');
   await p.keyboard.down('Enter');await p.waitForSelector('#peek-button');
   const faces=p.locator('#private-cards [data-suit]');
   await p.keyboard.down('Enter');assert.equal(await faces.count(),0);
   await p.keyboard.up('Enter');assert.equal(await faces.count(),0);
   await p.focus('#peek-button');await p.keyboard.down('Enter');
   assert.equal(await faces.count(),2);await p.keyboard.up('Enter');

 }
});

test('Review02 Walkthroughs offer one next step at the table',async t=>{
 for(const [example,count] of [['normal',5],['twice',8]]){
   const p=await screen(t,'/simulation',390,844);
   await p.click('#study-tools summary');await p.click('[data-guide='+example+']');
   await p.click('#guide-next');
   assert.equal(await p.getByRole('button',{name:/^Deal hole cards$/i}).count(),1);
   for(let step=2;step<=count;step++){
     const progress=p.getByText('Step '+step+' of '+count,{exact:true});
     await progress.waitFor();assert.ok((await progress.boundingBox()).y<844);
     await p.click('#sim-deal');
   }
   await p.waitForSelector('#sim-winner[open]');
   await p.click('#sim-winner-close');
   assert.ok(await p.getByText('Walkthrough complete',{exact:true}).isVisible());
 }
});

test('Review03 Simulation keeps the chosen payment for the same decision only',async t=>{
 const p=await screen(t,'/simulation',390,844);
 await p.click('#sim-deal');await p.press('#raise-to','End');
 await p.click('#simulation-settings');await p.click('#tab-play');
 await p.press('#setting-speed','End');await p.click('#settings-close');
 assert.match(await p.innerText('#raise'),/All-in 19/);
 await p.press('#raise-to','ArrowLeft');
 await p.click('#simulation-menu');await p.click('[data-nav=simulation]');
 assert.match(await p.innerText('#sim-raise-selection'),/Pay 18 chips/);
 await p.click('#call-check');await p.click('#sim-confirm-yes');
 assert.match(await p.innerText('#raise'),/Raise to 4/);
});

test('Review04 Restoring a seat remembers its name without restoring discarded cards',async t=>{
 const p=await screen(t,'/equity');
 await p.click('#eq-more');await p.fill('#eq-name-2','Lou');
 const card='[data-eq-slot="p:2:0"]';
 for(const entered of [false,true]){
   if(entered){await p.click(card);await p.click('[data-eq-card="Ac"]');await p.click('#eq-picker-close');}
   await p.click('#eq-less');
   if(entered)await p.click('#eq-remove-confirm');
   await p.click('#eq-more');
   assert.equal(await p.inputValue('#eq-name-2'),'Lou');
   assert.match(await p.getAttribute(card,'aria-label'),/Choose card/);
 }
});

test('Review05 Opening a private hand keeps the betting targets steady',async t=>{
 const p=await headsUpTurn(t);
 for(const action of ['call','check']){
   await p.click('[data-bet='+action+']');await p.click('#action-confirm');
   if(action==='check')await p.click('[data-command=continue]');
   await p.click('[data-command=ready]');
 }
 await p.click('#details-toggle');
 for(const [width,height] of [[320,568],[375,667]]){
   await p.setViewportSize({width,height});
   const top=async()=> (await p.locator('[data-bet=check]').boundingBox()).y;
   await p.focus('#peek-button');const before=await top();
   await p.keyboard.down('Space');assert.ok(await p.isVisible('#private-guidance h3'));
   assert.equal(await top(),before);
   await p.keyboard.up('Space');assert.equal(await top(),before);
   assert.equal(await p.textContent('#private-guidance'),'');
   await p.keyboard.down('Space');
   await p.locator('#turn-surface').evaluate(el=>el.scrollTop=160);
   const scrolled=await top();
   await p.keyboard.up('Space');
   assert.equal(await top(),scrolled);
   assert.equal(await p.textContent('#private-guidance'),'');
   await p.locator('#turn-surface').evaluate(el=>el.scrollTop=0);
 }
});

test('Review06 A single-board result fits with its explanation and both actions',async t=>{
 const p=await headsUpTurn(t);
 await p.press('#mp-amount','End');await p.click('#raise-action');await p.click('#action-confirm');
 await p.click('[data-command=ready]');await p.click('[data-bet=call]');await p.click('#action-confirm');
 await p.click('[data-command=ready]');await p.click('[data-vote="1"]');
 for(let i=0;i<3;i++)await p.click('[data-command=continue]');
 await p.waitForSelector('#winner-popup[open]');
 assert.ok(await p.locator('#winner-summary').evaluate(el=>el.scrollHeight===el.clientHeight));
 const review=await p.locator('#winner-review').boundingBox();
 assert.ok(review.y+review.height<=568);
});

test('Review07 Tab keeps setup privacy controls above Start game',async t=>{
 const p=await screen(t,'/new-game',375,667);
 for(const count of [2,10]){
   await p.selectOption('#mp-count',String(count));
   await p.focus('[data-drag-seat="'+(count-1)+'"]');
   await p.keyboard.press('Tab');
   for(const selector of ['#setup-options summary','#mp-reveal','#mp-guidance']){
     const rect=await p.locator(selector).boundingBox();
     assert.ok(rect.y>=0&&rect.y+rect.height<=(await p.locator('.setup-start').boundingBox()).y,selector);
     if(selector.endsWith('summary'))await p.keyboard.press('Enter');
     await p.keyboard.press('Tab');
   }
   await p.click('#setup-options summary');
 }
});

test('Review08 Typing replaces only generated names after a move',async t=>{
 const p=await screen(t,'/new-game',390,844);
 await p.press('[data-drag-seat="0"]','End');
 const first=p.locator('#mp-name-0');
 await first.click();await p.keyboard.type('Jo');assert.equal(await first.inputValue(),'Jo');
 await p.locator('[data-drag-seat="1"]').dragTo(p.locator('[data-drag-seat="0"]'),{steps:8});
 await p.reload();await first.click();await p.keyboard.type('Kai');assert.equal(await first.inputValue(),'Kai');
 await p.focus('#mp-name-1');await p.keyboard.press('End');await p.keyboard.type('e');
 assert.equal(await p.inputValue('#mp-name-1'),'Joe');
});

test('Review10 First lesson shows both jacks alongside the Check decision',async t=>{
 const p=await screen(t,'/tutorial',320,568);
 await p.click('[data-lesson=first]');await p.click('[data-command=ready]');
 await p.click('#peek-button');await p.click('#tutorial-next');
 await p.click('[data-bet=call]');await p.click('#action-confirm');
 for(const selector of ['#lesson-copy [data-suit=h]','#lesson-copy [data-suit=c]','[data-bet=check]']){
   const el=p.locator(selector);assert.ok(await el.isVisible(),selector);
   if(selector.includes('suit'))assert.match(await el.innerText(),/J/);
   const r=await el.boundingBox();assert.ok(r.y>=0&&r.y+r.height<=568,JSON.stringify(r));
 }
});

async function finishRunsLesson(p,count){
 await p.click('[data-lesson=runs]');
 await p.click('[data-vote="'+count+'"]');
 await p.click('#tutorial-next');await p.waitForSelector('#tutorial-all');
}
test('Review11 Each practice run shows both starting hands and why chips moved',async t=>{
 const p=await screen(t,'/tutorial',320,568);
 for(const count of [1,2,3]){
   await finishRunsLesson(p,count);
   assert.equal(await p.locator('#tutorial-board .card[data-suit]').count(),5*count+4);
   const awards=await p.locator('#tutorial-board .lesson-pay').allInnerTexts();
   assert.match(awards[0],/You.*aces/i);
   if(count>1)assert.match(awards[1],/Lee.*kings/i);
   if(count===3)assert.match(awards[2],/You.*aces/i);
   await p.click('#tutorial-all');
 }
});

test('Review12 All lessons returns to the visible completed lesson',async t=>{
 const p=await screen(t,'/tutorial',320,568);
 await finishRunsLesson(p,3);await p.click('#tutorial-all');
 const row=p.locator('[data-lesson=runs]:focus');
 await row.waitFor();
 const r=await row.boundingBox();assert.ok(r.y>=0&&r.y+r.height<=568,JSON.stringify(r));
 assert.match(await row.textContent(),/Completed/);
});

test('Review13 Play settings show speed first and reveal audio controls on demand',async t=>{
 const p=await screen(t,'/',390,844);
 await soundSettings(p);
 for(const [enabled,height] of [[true,844],[false,844],[true,920]]){
   await p.setViewportSize({width:390,height});
   await p.setChecked('#setting-sound',enabled);
   assert.equal(await p.isVisible('#setting-buttonSound'),enabled);
   const speed=await p.locator('#settings-play .range-labels').boundingBox();
   const panel=await p.locator('#settings-play').boundingBox();
   assert.ok(speed.y+speed.height<=panel.y+panel.height);
 }
 await p.setViewportSize({width:320,height:568});
 await p.check('#setting-sound');
 assert.ok(await p.isVisible('#setting-buttonSound'));
 for(const label of await p.locator('#setting-buttonSound label span').all()){
   assert.equal(await label.evaluate(el=>el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1),true,await label.innerText());
 }
 await p.press('#setting-speed','End');
 assert.match(await p.innerText('#setting-speed-value'),/4×/);
 assert.ok((await p.locator('#settings-close').boundingBox()).y>=0);
});

test('Review14 The missing-card shortcut opens the right slot and completes equity',async t=>{
 const p=await screen(t,'/equity',320,568);
 await p.selectOption('#eq-count','4');await p.click('[data-eq-stage="3"]');
 for(const [slot,cards] of [['b:0',['2s','3s','4s']],['p:0:0',['Ac','Ad']],['p:1:0',['Kd']],['p:2:0',['Qc','Qd']],['p:3:0',['Jc','Jd']]]){
   await p.click('[data-eq-slot="'+slot+'"]');
   for(const c of cards)await p.click('[data-eq-card="'+c+'"]');
   if(cards.length===1)await p.click('#eq-picker-close');
 }
 const missing=p.getByRole('button',{name:/1 card left.*P2.*card 2/});
 assert.ok(await missing.isVisible());await missing.click();
 assert.match(await p.innerText('#eq-picker-title'),/Player 2.*card 2/is);
 assert.ok(await p.isDisabled('[data-eq-card="Ad"]'));
 await p.click('[data-eq-card="Kc"]');await p.getByText(/Exact · 820 boards/).waitFor();
 const result=await p.locator('#eq-result-1').boundingBox();
 const sticky=await p.locator('.eq-board').boundingBox();
 assert.ok(result.y>=sticky.y+sticky.height&&result.y+result.height<=568,JSON.stringify({result,sticky}));
});

test('Review16 Landscape Simulation keeps Raise and payment in view together',async t=>{
 const p=await screen(t,'/simulation',740,360);
 await p.click('#sim-deal');await p.waitForSelector('#raise');
 for(const id of ['raise','sim-raise-selection','call-check','fold','raise-to']){
   const r=await p.locator('#'+id).boundingBox();
   assert.ok(r.y>=0&&r.y+r.height<=360,id+' '+JSON.stringify(r));
   if(id!=='sim-raise-selection')assert.ok(r.height>=44);
 }
});

test('Review09 A collapsed board can show all ten tied seats without clipping',async t=>{
 const p=await screen(t,'/simulation',320,568);
 await p.click('label:has(#deal-only)');
 // Leave the ordered deck intact. Board A is sevens full of eights for every seat.
 await p.evaluate(()=>{let i=51;crypto.getRandomValues=a=>a.fill(i--);});
 await p.selectOption('#player-count','10');await p.click('#sim-deal');
 await p.click('#twice');
 for(let i=0;i<4;i++)await p.click('#sim-deal');
 const brief=p.locator('#boards .board-brief').first();
 await brief.waitFor();
 assert.match(await brief.innerText(),/10/);
 assert.ok(await brief.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
});

test('Review15 Fold wins open the result dialog before review, preflop and on the flop',async t=>{
 const p=await screen(t,'/simulation',390,844);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const flop of [false,true]){
   await p.click('#sim-deal');
   if(flop){
     for(let i=0;i<2;i++){await p.click('#call-check');await p.click('#sim-confirm-yes');}
     await p.click('#sim-deal');
   }
   await p.click('#fold');await p.click('#sim-confirm-yes');
   assert.deepEqual(errors,[]);
   await p.waitForSelector('#sim-winner[open]');await p.click('#sim-winner-close');
   assert.match(await p.innerText('#sim-equity-status'),/Everyone else folded. No showdown/);
   await p.click('#sim-fresh');
 }
});

test('Review02b Wrong moment resumes an interrupted burn without skipping the first flop card',async t=>{
 const p=await screen(t,'/simulation',390,844);
 await p.click('#study-tools summary');await p.click('[data-guide=boundary]');
 await p.click('#guide-next');await p.click('#sim-deal');
 await p.emulateMedia({reducedMotion:'no-preference'});await p.click('#sim-deal');
 await p.waitForSelector('.ghost');await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await p.waitForSelector('.ghost',{state:'detached'});
 await p.click('#sim-pause');
 assert.match(await p.innerText('#guide-status'),/Step 3 of 10/);
 await p.click('#sim-deal');await p.getByText('Step 4 of 10',{exact:true}).waitFor();
 assert.equal(await p.textContent('#remaining'),'46');
 assert.equal(await p.locator('#boards .card[data-suit]').count(),1);
});

test('Review14b Keyboard navigation keeps equity fields below the sticky board',async t=>{
 const p=await screen(t,'/equity',320,568);
 await p.selectOption('#eq-count','10');await p.click('[data-eq-stage="3"]');
 await p.click('[data-eq-slot="b:0"]');
 for(const c of ['2s','3s','4s'])await p.click('[data-eq-card="'+c+'"]');
 await p.focus('[data-eq-slot="p:9:1"]');
 for(let i=0;i<12;i++){
   await p.keyboard.press('Shift+Tab');
   const field=await p.locator(':focus').boundingBox(),board=await p.locator('.eq-board').boundingBox();
   assert.ok(field.y>=board.y+board.height&&field.y+field.height<=568,JSON.stringify({field,board}));
 }
});

test('Review17 Touching a handle without moving it does not create a draft',async t=>{
 const p=await screen(t,'/new-game',320,568);
 await p.click('[data-drag-seat="0"]');await p.reload();
 assert.doesNotMatch(await p.innerText('#match-setup'),/Setup restored/);
 await p.fill('#mp-name-0','Anya');await p.reload();
 assert.match(await p.innerText('#match-setup'),/Setup restored/);
});

test('Hand details keeps a single label and groups the best five before the decision',async t=>{
 const p=await headsUpTurn(t);
 for(const action of ['call','check']){
   await p.click('[data-bet='+action+']');await p.click('#action-confirm');
   if(action==='check')await p.click('[data-command=continue]');
   await p.click('[data-command=ready]');
 }
 const toggle=p.getByRole('button',{name:'Hand details',exact:true});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 await toggle.press('Enter');
 assert.equal(await p.getByRole('button',{expanded:true,name:'Hand details'}).count(),1);
 await p.focus('#peek-button');await p.keyboard.down('Space');
 const details=p.getByRole('region',{name:'Hand guidance'});
 const rect=await details.boundingBox(), controls=await p.locator('[data-bet=fold]').boundingBox();
 assert.ok(rect.y>=(await toggle.boundingBox()).y&&rect.y+rect.height<=controls.y);
 assert.equal(await details.locator('.guide-cards').first().locator('.card').count(),5);
 await p.keyboard.up('Space');
 assert.equal(await details.count(),0);
 await toggle.click();
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert.equal(await p.isVisible('#guidance-hint'),false);
});

test('Hold to peek lets one finger read a draw without clipping the best five',async t=>{
 const p=await headsUpTurn(t,568,1);
 for(const action of ['call','check']){
   await p.click('[data-bet='+action+']');await p.click('#action-confirm');
   if(action==='check')await p.click('[data-command=continue]');
   await p.click('[data-command=ready]');
 }
 await p.click('#details-toggle');
 for(const [width,height] of [[320,568],[390,844]]){
   await p.setViewportSize({width,height});
   const box=await p.locator('#peek-button').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   await p.mouse.move(x,y);await p.mouse.down();
   const guidance=p.getByRole('region',{name:'Hand guidance'});
   const area=await guidance.boundingBox();
   for(const row of await guidance.locator('.guide-cards').all()){
     const cards=await row.locator('.card').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect()));
     for(let i=1;i<cards.length;i++){
       const gap=cards[i].left-cards[i-1].right;
       assert.ok(gap>=6 && gap<=10,'Keep adjacent guidance cards grouped with distinct outlines, gap was '+gap+'px');
     }
   }
   const within=async locator=>{
     const rect=await locator.boundingBox();
     assert.ok(rect.y>=area.y-1 && rect.y+rect.height<=Math.min(area.y+area.height,height)+1,JSON.stringify({rect,area}));
   };
   await within(guidance.getByText('High card',{exact:true}));
   await within(guidance.getByText(/slide up.*draw/i));
   await p.mouse.move(x,3,{steps:5});
   await within(guidance.getByText('Open-ended straight draw'));
   await within(guidance.getByText('Four or Nine completes a straight.'));
   await p.mouse.up();
   assert.equal(await guidance.count(),0);
 }
});

test('Hidden board names the way back for the next player',async t=>{
 const p=await headsUpTurn(t);
 for(const action of ['call','check']){
   await p.click('[data-bet='+action+']');await p.click('#action-confirm');if(action==='call')await p.click('[data-command=ready]');
 }
 await p.click('[data-command=continue]');
 const toggle=p.locator('#mp-community [data-board-toggle]');
 await toggle.click();
 await p.click('[data-command=ready]');
 assert.match(await toggle.innerText(),/Show board/i);
 await p.getByRole('button',{name:'Show board'}).click();
 assert.equal(await p.locator('#mp-community .card[data-suit]:visible').count(),3);
});

test('Expanded details keeps Peek and Fold/Check in reach on a short flop',async t=>{
 const p=await headsUpTurn(t,568,1);
 for(const action of ['call','check']){
   await p.click('[data-bet='+action+']');await p.click('#action-confirm');
   if(action==='check')await p.click('[data-command=continue]');
   await p.click('[data-command=ready]');
 }
 for(const [width,height] of [[320,568],[360,640],[375,812],[390,844]]){
   await p.setViewportSize({width,height});
   await p.click('#details-toggle');
   const board=await p.locator('#mp-community').boundingBox();
   const actions=['#peek-button','[data-bet=check]','[data-bet=fold]'];
   if(height>=812)actions.push('#raise-action','#turn-title');
   for(const selector of actions){
     const r=await p.locator(selector).boundingBox();
     assert.ok(r.y>=board.y+board.height-1&&r.y+r.height<=height+1,selector+' at '+width+': '+JSON.stringify(r));
   }
   await p.click('#details-toggle');
 }
});

test('Beginner assistance is a table choice independent of private hand guidance',async t=>{
 const p=await screen(t,'/new-game',360,720);
 await p.click('#setup-options summary');
 const help=p.getByLabel('Beginner assistance',{exact:true});
 assert.equal(await help.count(),1);
 assert.equal(await help.inputValue(),'on');
 await help.selectOption('off');
 await p.reload();
 assert.equal(await help.inputValue(),'off');
 await p.click('.setup-start button');
 await p.waitForSelector('[data-command=ready]');
 assert.doesNotMatch(await p.innerText('#turn-surface'),/private cards/);
 await p.click('[data-command=ready]');
 assert.ok(await p.isVisible('#details-toggle'));
 await p.click('#settings-open');await p.click('#tab-play');
 const toggle=p.getByRole('switch',{name:/Beginner assistance/});
 assert.equal(await toggle.isChecked(),false);
 await toggle.check();
 await p.click('#settings-close');
 await p.reload();
 await p.click('#settings-open');await p.click('#tab-play');
 assert.ok(await toggle.isChecked());
 await p.click('#settings-close');
 await p.click('[data-command=ready]');
 assert.match(await p.innerText('.turn-context'),/automatically/);
});

test('Turn help explains the selected wager privately without changing the decision',async t=>{
 const p=await headsUpTurn(t);
 await p.click('#settings-open');await p.click('#tab-play');
 await p.getByRole('radio',{name:'Tap to reveal'}).check();await p.click('#settings-close');
 await p.press('#mp-amount','Home');await p.press('#mp-amount','ArrowRight');
 await p.click('#peek-button');
 assert.equal(await p.locator('#private-cards [data-suit]').count(),2);
 const help=p.getByRole('button',{name:'Explain actions'});
 assert.equal(await help.count(),1);
 await help.click();
 const dialog=p.getByRole('dialog');
 assert.match(await dialog.innerText(),/Call 1.*Raise to 5.*Add 4 chips/s);
 assert.doesNotMatch(await dialog.innerText(),/Check for free/);
 assert.equal(await p.locator('#private-cards [data-suit]').count(),0);
 await p.keyboard.press('Escape');
 assert.equal(await p.inputValue('#mp-amount'),'5');
 await p.press('#mp-amount','End');await help.click();
 assert.match(await dialog.innerText(),/All-in.*99 chips/s);
 await dialog.getByRole('button',{name:'Close'}).click();
 assert.equal(await p.inputValue('#mp-amount'),'100');
});

test('Seat help explains combined positions and actual blind amounts without showing cards',async t=>{
 const p=await headsUpTurn(t);
 await p.click('#view-table');
 const seat=p.getByRole('button',{name:'Explain BTN / SB'});
 assert.equal(await seat.count(),1);
 await seat.click();
 const help=p.getByRole('dialog');
 assert.match(await help.innerText(),/Dealer button.*Small blind.*1 chip/s);
 await p.keyboard.press('Escape');
 await p.getByRole('button',{name:'Explain BB'}).click();
 assert.match(await help.innerText(),/Big blind.*2 chips/s);
 await p.goBack();
 assert.ok(await p.isVisible('#return-turn'));
 await p.click('#return-turn');
 assert.equal(await p.locator('#private-cards [data-suit]').count(),0);
});
