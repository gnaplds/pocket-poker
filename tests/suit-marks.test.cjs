const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../web',file),'utf8');

test('Card faces, deal records, Home and exported icons share the same suit outlines',()=>{
  const context=vm.createContext({matchMedia:()=>({matches:true}),Preferences:{get:()=>({tens:'10'})}});
  vm.runInContext(read('scripts/presentation.js'),context);
  vm.runInContext(read('scripts/home.js'),context);
  const app={classList:{add(){}},querySelector:()=>null};
  const {card,inlineCard,uiIcon,PocketHome}=vm.runInContext('({card,inlineCard,uiIcon,PocketHome})',context);
  PocketHome.render(app,{gear:''});
  const logo=read('styles/pocket-mark.svg');
  const shapes=new Set();
  for(const [suit,name] of Object.entries({h:'hearts',s:'spades',d:'diamonds',c:'clubs'})){
    const face=card('T'+suit),log=inlineCard('T'+suit);
    const outline=face.match(/<path d="([^"]+)"/)[1];
    shapes.add(outline);
    assert.ok(face.includes('aria-label="ten of '+name+'"'));
    assert.ok(log.includes('aria-label="ten of '+name+'"'));
    assert.ok(log.includes(outline));
    assert.ok(app.innerHTML.includes(outline),name+' on Home');
    assert.ok(logo.includes(outline),name+' on the header icon');
    if(suit==='h')assert.ok(read('favicon.svg').includes(outline));
    if(suit==='d')assert.ok(uiIcon('cards').includes(outline));
  }
  assert.equal(shapes.size,4);
});
