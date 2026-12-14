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

test('betting lessons start at the decision, use real bets and explain a fold without exposing cards',()=>{
  const {tutorial,storage}=lesson();
  const check=tutorial.scenario('call');
  assert.equal(check.view().legal.owed,0);
  check.advance();
  assert.equal(check.view().legal.call,2);
  check.advance();
  assert.equal(check.view().pot,8);
  const raise=tutorial.scenario('raise');
  assert.equal(raise.view().legal.min,2);
  raise.advance();
  assert.equal(raise.view().legal.min,6);
  raise.advance();
  assert.equal(raise.view().pot,16);
  assert.deepEqual(Array.from(raise.view().seats,p=>p.paid),[6,6]);
  const fold=tutorial.scenario('fold');
  fold.advance();
  assert.equal(fold.view().seats[1].award,2);
  assert.ok(fold.view().seats.every(p=>p.cards.every(c=>!c)));
  assert.equal(storage.size,1);
});

test('comparison hands split the board, then a kicker decides the winner',()=>{
  const game=lesson().tutorial.scenario('ties');
  game.advance();
  assert.deepEqual(Array.from(game.view().seats,p=>p.award),[2,2]);
  game.advance();
  game.advance();
  assert.deepEqual(Array.from(game.view().seats,p=>p.award),[4,0]);
});

test('a short stack can win the main pot while another player wins the side pot',()=>{
  const game=lesson().tutorial.scenario('pots');
  game.advance();
  assert.equal(game.view().publicCards,true);
  game.advance();
  assert.deepEqual(Array.from(game.view().seats,p=>p.award),[30,30,0]);
  assert.deepEqual(Array.from(game.view().pots[1].eligible),[1,2]);
});

test('the learner can choose all three run counts and see every board payout',()=>{
  const {tutorial}=lesson();
  for(const count of [1,2,3]){
    const game=tutorial.scenario('runs');
    assert.equal(game.view().voting,true);
    game.advance(count);
    assert.equal(game.view().boards.length,count);
    game.advance();
    const v=game.view();
    if(count>1)assert.equal(v.shared,3);
    assert.ok(v.boards.every(b=>b.length===5));
    assert.deepEqual(Array.from(v.boardResults,r=>r[0].amount),count===3?[14,13,13]:count===2?[20,20]:[40]);
  }
});
