const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function lesson(){
  const storage=new Map([['pocket-table-prototype-v1','existing save']]);
  const context=vm.createContext({localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
  for(const file of ['poker','session','tutorial'])vm.runInContext(readFileSync(join(__dirname,'../web/scripts',file+'.js'),'utf8'),context);
  return {tutorial:vm.runInContext('Tutorial',context),storage};
}
test('the practice hand follows real betting and showdown rules without touching the saved game',()=>{
  const {tutorial,storage}=lesson();
  assert.equal(tutorial.offer(),true);
  tutorial.dismiss();
  assert.equal(tutorial.offer(),false);

  const hand=tutorial.practice('hold');
  assert.equal(hand.view().phase,'handoff');
  hand.ready();
  assert.equal(hand.view().legal.call,1);
  assert.equal(hand.view().seats[0].cards.join(','),',');
  hand.peek(true);
  assert.equal(hand.view().seats[0].cards.join(','),'Qh,Jh');
  assert.equal(hand.view().seats[1].cards.join(','),',');
  hand.peek(false);
  hand.call();
  assert.equal(hand.view().boards[0].join(','),'Jc,7d,2s');
  hand.check();
  assert.equal(hand.view().legal.owed,0);
  hand.turn();
  assert.equal(hand.view().boards[0].join(','),'Jc,7d,2s,9h');
  hand.river();
  assert.equal(hand.view().boards[0].join(','),'Jc,7d,2s,9h,3c');
  hand.finishRiver();
  assert.equal(hand.view().phase,'showdown');
  assert.equal(hand.view().pot,4);
  hand.showdown();
  assert.equal(hand.view().seats[0].award,4);
  assert.equal(hand.view().seats[1].cards.join(','),'9c,8c');
  assert.equal(hand.view().seats[0].rankings[0].category,'One pair');
  assert.equal(tutorial.practice('tap').view().phase,'handoff');
  assert.equal(storage.get('pocket-table-prototype-v1'),'existing save');
});
