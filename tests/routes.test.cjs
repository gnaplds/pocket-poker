const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('router preserves history indices across reload before a guarded Back',async()=>{
 const events={},browser=require('./history.cjs')('/',events);browser.history.replaceState({pocketIndex:0},'','/');browser.history.pushState({pocketIndex:1},'','/new-game');browser.history.pushState({pocketIndex:2},'','/play');
 let screen,confirm;
 const ctx=vm.createContext({window:{...browser,addEventListener:(type,fn)=>{events[type]=[fn];}}});
 vm.runInContext(fs.readFileSync(__dirname+'/../web/scripts/routes.js','utf8')+';globalThis.routes=Routes;',ctx);
 ctx.routes.start({enter:next=>screen=next,guard:commit=>{confirm=commit;}});
 assert.equal(browser.history.state.pocketIndex,2);
 browser.history.go(-1);await new Promise(setImmediate);assert.equal(browser.location.pathname,'/play');assert.equal(screen,'game');
 confirm();await new Promise(setImmediate);assert.equal(browser.location.pathname,'/new-game');assert.equal(screen,'setup');
});

test('lessons share the tutorial URL and Back returns to the menu after Next lesson',async()=>{
  const events={},browser=require('./history.cjs')('/tutorial',events);
  const ctx=vm.createContext({window:{...browser,addEventListener:(type,fn)=>{events[type]=[fn];}}});
  vm.runInContext(fs.readFileSync(__dirname+'/../web/scripts/routes.js','utf8')+';globalThis.routes=Routes;',ctx);
  let visible;
  const router=ctx.routes.start({enter:(screen,lesson)=>{visible=[screen,lesson];},guard:commit=>commit()});
  router.go('tutorial',false,'first');
  router.go('tutorial',true,'call');
  assert.deepEqual(visible,['tutorial','call']);
  assert.equal(browser.location.pathname,'/tutorial');
  browser.history.go(-1);
  await new Promise(setImmediate);
  assert.deepEqual(visible,['tutorial',undefined]);
  browser.history.go(1);
  await new Promise(setImmediate);
  assert.deepEqual(visible,['tutorial','call']);
});
