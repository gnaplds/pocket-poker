// Shared presentation only; no local or online game controller.
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const suitSymbols={c:'♣',d:'♦',h:'♥',s:'♠'};
const suitNames={c:'clubs',d:'diamonds',h:'hearts',s:'spades'};
const rankNames={get T(){return Preferences.get().tens;},J:'J',Q:'Q',K:'K',A:'A'};
const cardName=c=>(c[0]==='T'?'ten':rankNames[c[0]]||c[0])+' of '+suitNames[c[1]];
const cardText=c=>(rankNames[c[0]]||c[0])+suitSymbols[c[1]];
function card(c,extra='',id='') {
  return `<span ${id?`id="${id}"`:''} class="card ${c&&'dh'.includes(c[1])?'red':''} ${c?'':'empty'} ${extra}" ${c?`aria-label="${cardName(c)}"`:'aria-label="Empty card slot"'}>${c?`<span>${rankNames[c[0]]||c[0]}</span><span class="suit">${suitSymbols[c[1]]}</span>`:'·'}</span>`;
}
function communityMeta(boards,shared,stage,hand=null,betting=true,blinds='1/2'){
  const label={dealing:'Hole cards',preflop:'Preflop',flop:'Flop',turn:'Turn',river:'River',showdown:'Showdown',complete:'Hand complete'}[stage]||stage;
  return `<span class="board-meta">${hand===null?`${betting?'Blinds '+blinds:'Independent deal'}${boards.length>1?' · '+boards.length+' runs':''}`:`Hand ${hand} · Blinds ${blinds}${boards.length>1?' · '+boards.length+' runs':''}`} ${shared?' · '+shared+' shared':''}<span class="board-stage">${safe(label)}</span></span>`;
}

function seatStyle(i,n){
  if(n===2)return `grid-column:${i===0?1:3};grid-row:1`;
  if(n>6){
    const rows=Math.ceil((n-2)/2);
    const topSeat=rows+1;
    let column=2, row=1;
    if(i===0) row=rows;
    else if(i<topSeat){column=1;row=rows+1-i;}
    else if(i>topSeat){column=3;row=i-topSeat;}
    return `grid-column:${column};grid-row:${row}`;
  }
  const angle=(90+i*360/n)*Math.PI/180;
  return `grid-column:${Math.cos(angle)<-.1?1:Math.cos(angle)>.1?3:2};grid-row:${Math.sin(angle)<-.1?1:Math.sin(angle)>.1?3:2}`;
}

function gameRulesHTML(c,prefix,online=false){
  const amounts=[100,300,500,700,1000];
  return `<fieldset class="game-rules"><legend>Game rules</legend><label for="${prefix}-format">Game format</label><select id="${prefix}-format"><option value="casual" ${c.format==='casual'?'selected':''}>Casual</option><option value="tournament" ${c.format==='tournament'?'selected':''}>Tournament</option></select><label for="${prefix}-stack">Starting chips · <output id="${prefix}-stack-value">${c.startingStack}</output></label><input id="${prefix}-stack" type="range" min="0" max="4" step="1" value="${Math.max(0,amounts.indexOf(c.startingStack))}" aria-valuetext="${c.startingStack} chips"><div class="range-labels">${amounts.map(n=>`<span>${n}</span>`).join('')}</div><div id="${prefix}-levels" ${c.format==='tournament'?'':'hidden'}><label for="${prefix}-minutes">Minutes per blind level</label><select id="${prefix}-minutes">${[5,10,15].map(n=>`<option value="${n}" ${c.levelMinutes===n?'selected':''}>${n} minutes</option>`).join('')}</select><p>Blinds: 1/2 → 2/4 → 4/8 → 8/16 → …<br>Increases apply next hand. Game duration varies.</p></div><p id="${prefix}-casual" ${c.format==='casual'?'':'hidden'}>Blinds stay at 1/2. No fixed finish. Players may join and add chips between hands.</p>${online?`<label for="${prefix}-clock">Called-clock countdown</label><select id="${prefix}-clock">${[30,60,90].map(n=>`<option value="${n}" ${c.clockSeconds===n?'selected':''}>${n} seconds</option>`).join('')}</select><p>A player gets 30 seconds to think before someone can call clock.</p>`:''}</fieldset>`;
}
function wireGameRules(prefix,c,changed,online=false){
  const get=id=>document.getElementById(prefix+'-'+id),amounts=[100,300,500,700,1000];
  for(const key of ['format','stack','minutes',...(online?['clock']:[])])get(key).onchange=()=>{
    const next={...c,format:get('format').value,startingStack:amounts[Number(get('stack').value)],levelMinutes:Number(get('minutes').value),...(online?{clockSeconds:Number(get('clock').value)}:{})};
    get('stack-value').textContent=next.startingStack;get('stack').setAttribute('aria-valuetext',next.startingStack+' chips');get('levels').hidden=next.format!=='tournament';get('casual').hidden=next.format!=='casual';changed(next);
  };
  get('stack').oninput=()=>{get('stack-value').textContent=amounts[Number(get('stack').value)];};
}
function tournamentTime(config,elapsed,total,currentBigBlind){
  if(config?.format!=='tournament')return 'Casual · No fixed finish';
  const duration=config.levelMinutes*60000,cap=Math.max(0,Math.ceil(Math.log2(total/2))),level=Math.min(Math.floor(elapsed/duration),cap),big=2**(level+1);
  if(big!==currentBigBlind)return `Next hand: ${big/2}/${big} blinds`;
  if(level===cap)return 'Final blind level';
  const seconds=Math.ceil((duration-elapsed%duration)/1000);
  return `Next ${big}/${big*2} · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
}
