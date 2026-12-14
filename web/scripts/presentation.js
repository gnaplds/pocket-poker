// Shared presentation only; no local or online game controller.
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chipLabel=amount=>Preferences.get().quoteChips?`'${amount}'`:String(amount);
// The same 24-unit silhouettes drive cards, inline results, and the Home artwork.
// Heart from the bundled Inter 750 (U+2665), spade and diamond from the game, club from Home.
const suitShapes={
  h:'M12.01 20.95 3.25 12.19Q2.2 11.13 1.85 9.74Q1.5 8.36 1.85 6.97Q2.2 5.59 3.24 4.57Q4.31 3.52 5.68 3.18Q7.05 2.84 8.41 3.19Q9.78 3.54 10.84 4.57L12.01 5.7 13.16 4.57Q14.23 3.53 15.59 3.18Q16.95 2.83 18.32 3.17Q19.68 3.52 20.74 4.56Q21.8 5.59 22.15 6.97Q22.5 8.36 22.15 9.75Q21.8 11.14 20.75 12.19Z',
  s:'M12 1.6 21 11c4.4 4.8-1.5 10.8-6.8 7 .4 1.7 1.5 3 3.2 4H6.6c1.7-1 2.8-2.3 3.2-4C4.5 21.8-1.4 15.8 3 11Z',
  d:'M12 1.6 22.5 12 12 22.4 1.5 12Z',
  c:'M8.914 10.629A5.143 5.143 0 1 1 15.086 10.629A5.143 5.143 0 1 1 13.371 17.143Q13.714 20.571 16.114 22.629H7.886Q10.286 20.571 10.629 17.143A5.143 5.143 0 1 1 8.914 10.629Z'
};
const suitMark=s=>`<span class="suit" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="${suitShapes[s]}"/></svg></span>`;
const suitNames={c:'clubs',d:'diamonds',h:'hearts',s:'spades'};
const rankNames={get T(){return Preferences.get().tens;},J:'J',Q:'Q',K:'K',A:'A'};
const cardName=c=>(c[0]==='T'?'ten':rankNames[c[0]]||c[0])+' of '+suitNames[c[1]];
const inlineCard=c=>`<span class="inline-card" role="img" aria-label="${cardName(c)}">${rankNames[c[0]]||c[0]}${suitMark(c[1])}</span>`;
function card(c,extra='',id='') {
  return `<span ${id?`id="${id}"`:''} class="card ${c?'':'empty'} ${extra}" ${c?`data-suit="${c[1]}"`:''} ${c?`aria-label="${cardName(c)}"`:'aria-label="Empty card slot"'}>${c?`<span>${rankNames[c[0]]||c[0]}</span>${suitMark(c[1])}`:'·'}</span>`;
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
  return `<section class="game-rules">${choices('format','Game format',c.format,[['casual','Casual'],['tournament','Tournament']])}<label for="${prefix}-stack">Starting chips <output id="${prefix}-stack-value">${c.startingStack}</output></label><input id="${prefix}-stack" type="range" min="0" max="4" step="1" value="${Math.max(0,amounts.indexOf(c.startingStack))}" aria-valuetext="${c.startingStack} chips"><div class="range-labels">${amounts.map(n=>`<span>${n}</span>`).join('')}</div><div id="${prefix}-levels" ${c.format==='tournament'?'':'hidden'}>${choices('minutes','Minutes per blind level',c.levelMinutes,[5,10,15].map(n=>[n,n+' min']))}<p>The group stays fixed. Blinds start at 1/2 and double each level, starting with the next hand.</p></div><p id="${prefix}-casual" ${c.format==='casual'?'':'hidden'}>Add chips or players between hands. Blinds stay at 1/2.</p>${online?choices('clock','Called-clock countdown',c.clockSeconds,[30,60,90].map(n=>[n,n+' sec']))+'<p>A player gets 30 seconds to think before someone can call clock.</p>':''}</section>`;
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
  // Fit 24 full dash-and-gap pairs (18 units each) around every seat.
  return '<svg class="acting-outline" aria-hidden="true" focusable="false"><rect pathLength="432" x="3" y="3" width="calc(100% - 6px)" height="calc(100% - 6px)" rx="14"/></svg>';
}

const pocketMark=(compact=false)=>`<img class="pocket-logo${compact?' header-logo':''}" src="/styles/pocket-mark.svg?v=suits" alt="" width="${compact?36:128}" height="${compact?36:128}">`;
const pocketBrand=()=>pocketMark(true)+'<span>Pocket Poker</span>';
const uiIcons={
  play:'<path d="M6 4.8Q6 3 7.8 4L20 11Q22 12 20 13L7.8 20Q6 21 6 19Z" fill="currentColor" stroke="none"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  wifi:'<path d="M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-3 8 0"/><circle cx="12" cy="20" r="1"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3q-1 1-1 2M12 17v.1"/>',
  cards:`<rect x="7" y="4" width="13" height="17" rx="2"/><path d="m4 17-2-13 12-2"/><path d="${suitShapes.d}" transform="translate(13.5 12.5) scale(.36) translate(-12 -12)" fill="currentColor" stroke="none"/>`,
  deal:'<path d="M3 7h3c5 0 6 10 11 10h4m-4-4 4 4-4 4M3 17h3q2 0 4-3m4-4q2-3 4-3h3m-4-4 4 4-4 4"/>',
  odds:'<path d="M4 4v16h17M9 15v-4m5 4V6m5 9V9"/>',
  next:'<path d="m9 6 6 6-6 6"/>',
  back:'<path d="m12 5-7 7 7 7M5 12h14"/>',
  settings:'<path d="M10 3h4l.7 2.6 2 .9 2.4-1.1 2 3.4-1.9 1.9v2.6l1.9 1.9-2 3.4-2.4-1.1-2 .9L14 21h-4l-.7-2.6-2-.9-2.4 1.1-2-3.4 1.9-1.9v-2.6L3 8.8l2-3.4 2.4 1.1 2-.9z"/><circle cx="12" cy="12" r="3"/>'
};
const uiIcon=name=>`<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${uiIcons[name]}</svg>`;
