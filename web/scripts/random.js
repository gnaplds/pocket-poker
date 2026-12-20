// Use separate Fisher–Yates draws for the deck and the starting seats.
function shuffled(items=Poker.fullDeck()){
  const result=items.slice();
  for(let i=result.length-1;i>0;i--){
    const j=randomBelow(i+1);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
function randomBelow(n){
  const value=new Uint32Array(1),limit=4294967296-4294967296%n;
  do{crypto.getRandomValues(value);}while(value[0]>=limit);return value[0]%n;
}
