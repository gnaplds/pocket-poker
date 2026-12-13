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
  const choices=(key,title,value,items)=>`<fieldset id="${prefix}-${key}" class="setting-choices"><legend>${title}</legend><div class="choice-row">${items.map(([v,label])=>`<label><input type="radio" name="${prefix}-${key}" value="${v}" ${String(value)===String(v)?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>`;
  return `<section class="game-rules">${choices('format','Game format',c.format,[['casual','Casual'],['tournament','Tournament']])}<p>Casual: join and add chips between hands. Tournament: fixed players and rising blinds.</p><label for="${prefix}-stack">Starting chips · <output id="${prefix}-stack-value">${c.startingStack}</output></label><input id="${prefix}-stack" type="range" min="0" max="4" step="1" value="${Math.max(0,amounts.indexOf(c.startingStack))}" aria-valuetext="${c.startingStack} chips"><div class="range-labels">${amounts.map(n=>`<span>${n}</span>`).join('')}</div><div id="${prefix}-levels" ${c.format==='tournament'?'':'hidden'}>${choices('minutes','Minutes per blind level',c.levelMinutes,[5,10,15].map(n=>[n,n+' min']))}<p>Blinds: 1/2 → 2/4 → 4/8 → 8/16 → …<br>Increases apply next hand. Game duration varies.</p></div><p id="${prefix}-casual" ${c.format==='casual'?'':'hidden'}>Blinds stay at 1/2. No fixed finish.</p>${online?choices('clock','Called-clock countdown',c.clockSeconds,[30,60,90].map(n=>[n,n+' sec']))+'<p>A player gets 30 seconds to think before someone can call clock.</p>':''}</section>`;
}
function wireGameRules(prefix,c,changed,online=false){
  const get=id=>document.getElementById(prefix+'-'+id),amounts=[100,300,500,700,1000];
  const values={format:c.format,minutes:c.levelMinutes,clock:c.clockSeconds};
  for(const key of ['format','stack','minutes',...(online?['clock']:[])])get(key).onchange=event=>{
    if(key!=='stack')values[key]=event.target.value;
    const next={...c,format:values.format,startingStack:amounts[Number(get('stack').value)],levelMinutes:Number(values.minutes),...(online?{clockSeconds:Number(values.clock)}:{})};
    get('stack-value').textContent=next.startingStack;get('stack').setAttribute('aria-valuetext',next.startingStack+' chips');get('levels').hidden=next.format!=='tournament';get('casual').hidden=next.format!=='casual';changed(next);
  };
  get('stack').oninput=()=>{const value=amounts[Number(get('stack').value)];get('stack-value').textContent=value;get('stack').setAttribute('aria-valuetext',value+' chips');};
}
function tournamentTime(config,elapsed,total,currentBigBlind){
  if(config?.format!=='tournament')return 'Casual · No fixed finish';
  const duration=config.levelMinutes*60000,cap=Math.max(0,Math.ceil(Math.log2(total/2))),level=Math.min(Math.floor(elapsed/duration),cap),big=2**(level+1);
  if(big!==currentBigBlind)return `Next hand: ${big/2}/${big} blinds`;
  if(level===cap)return 'Final blind level';
  const seconds=Math.ceil((duration-elapsed%duration)/1000);
  return `Next ${big}/${big*2} · ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
}

function actingSeatOutline(){
  return '<svg class="acting-outline" aria-hidden="true" focusable="false"><rect x="3" y="3" width="calc(100% - 6px)" height="calc(100% - 6px)" rx="14"/></svg>';
}
