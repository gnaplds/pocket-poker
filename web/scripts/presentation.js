// Shared presentation only; no local or online game controller.
const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chipCount=(n,label=n)=>label+(n===1?' chip':' chips');
const chipLabel=amount=>Preferences.get().quoteChips?`'${amount}'`:String(amount);
function turnContext(history,stage,nameAt,legal,assistance=false,actor=null){
  const actions=(history||[]).filter(e=>e.stage===stage);
  const start=actions.findLastIndex(e=>/^(Big blind|Small blind|Bet |Raise to )/.test(e.text));
  const describe=e=>{
    const verb=e.text.replace(/^Big blind /,'posted the big blind of ').replace(/^Small blind /,'posted the small blind of ')
      .replace(/^Raise to /,'raised to ').replace(/^Bet /,'bet ').replace(/^Call \d+/,'called')
      .replace(/^Check/,'checked').replace(/^Fold/,'folded');
    return nameAt(e.player)+' '+verb;
  };
  const lines=start<0?[]:[describe(actions[start])];
  if(assistance&&stage==='preflop'&&actions[start]?.text.startsWith('Big blind')){
    const blind=actions[start];
    const who=blind.player===actor?'You':nameAt(blind.player);
    lines[0]='Blinds go in automatically. '+who+' put in '+blind.text.slice('Big blind '.length)+(start===actions.length-1?'.':'');
  }
  const recent=actions.slice(start+1);
  if(recent.length<=2)lines.push(...recent.map(describe));
  else for(const [type,label] of [['Call','called'],['Check','checked'],['Fold','folded']]){
    const count=recent.filter(e=>e.text.startsWith(type)).length;
    if(count)lines.push(count+' '+label);
  }
  if(!actions.length)lines.push('You’re first to act');
  if(!assistance&&stage==='preflop'&&!legal.owed&&legal.canRaise)lines.push('You can check or raise');
  if(legal.reopened===false&&legal.owed&&legal.max>0&&!legal.canRaise)
    lines.push('The last all-in was too small to reopen raising.');
  return lines.join(' · ');
}
const callCost=l=>l.owed?chipCount(l.owed)+(l.call<l.owed?' to match':' to call'):'Nothing to call';
const callAction=(l,stack)=>l.owed?(l.call===stack?'Call all-in ':'Call ')+chipLabel(l.call):'Check';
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
  return `<span ${id?`id="${id}"`:''} class="card ${c?'':'empty'} ${extra}" ${c?`data-suit="${c[1]}"`:''} ${c?`aria-label="${cardName(c)}${extra.includes('deciding')?', deciding card':''}"`:'aria-label="Empty card slot"'}>${c?`<span>${rankNames[c[0]]||c[0]}</span>${suitMark(c[1])}`:'·'}</span>`;
}
function communityMeta(boards,shared,stage,hand=null,betting=true,blinds='1/2',index=0){
  // The engine advances to the next run as soon as a river lands.
  const running=boards.length>1&&stage!=='complete';
  if(running&&boards[index]?.length===5)stage='river';
  const label={dealing:'Hole cards',preflop:'Preflop',flop:'Flop',turn:'Turn',river:'River',showdown:'Showdown',complete:'Hand complete'}[stage]||stage;
  return `<span class="board-meta">${hand===null?`${betting?'Blinds '+blinds:'Independent deal'}${boards.length>1?' · '+boards.length+' runs':''}`:`Hand ${hand} · Blinds ${blinds}${boards.length>1?' · '+boards.length+' runs':''}`} ${shared?' · '+shared+' shared':''}<span class="board-stage">${running?'Board '+'ABC'[index]+' · ':''}${safe(label)}</span></span>`;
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
  const format=choices('format','Game format',c.format,[['casual','Casual'],['tournament','Tournament']]);
  const levels=choices('minutes',online?'Minutes per blind level':'Blinds double every',c.levelMinutes,[5,10,15].map(n=>[n,n+' min']));
  const info=`<div id="${prefix}-levels" ${c.format==='tournament'?'':'hidden'}>${levels}<p>${online?'The group stays fixed. Blinds start at 1/2 and double each level, starting with the next hand.':'Fixed group. Blinds start at 1/2. Increases apply next hand.'}</p></div><p id="${prefix}-casual" ${c.format==='casual'?'':'hidden'}>${online?'Add chips or players between hands. Blinds stay at 1/2.':'1/2 blinds. Add chips or players between hands.'}</p>`;
  const stack=`<label for="${prefix}-stack">Starting chips <output id="${prefix}-stack-value">${c.startingStack}</output></label>
    <input id="${prefix}-stack" type="range" min="0" max="4" step="1" value="${Math.max(0,amounts.indexOf(c.startingStack))}" aria-valuetext="${c.startingStack} chips">
    <div class="range-labels" aria-hidden="true">${amounts.map(n=>`<span>${n}</span>`).join('')}</div>`;
  const clock=online?choices('clock','Called-clock countdown',c.clockSeconds,[30,60,90].map(n=>[n,n+' sec']))+'<p>A player gets 30 seconds to think before someone can call clock.</p>':'';
  return `<section class="game-rules">${format}${online?stack+info:info+stack}${clock}</section>`;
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

// A phone slider can have more chip values than physical pixels.
function wagerRange(id,legal,description){
  const {min,max,canRaise}=legal;
  return `<div class="chip-adjust"${min===max?' hidden':''}><button type="button" id="${id}-less" aria-label="Decrease by one chip">−</button>
    <div><label class="visually-hidden" for="${id}">Bet size</label><input id="${id}" type="range" min="${min}" max="${max}" step="1" value="${min}" ${canRaise&&min<max?'':'disabled'} aria-describedby="${description}">
    <div class="range-labels"><span>Min · ${min}</span><span>Max · ${max}</span></div></div>
    <button type="button" id="${id}-more" aria-label="Increase by one chip">+</button></div>`;
}
function wireWager(slider,less,more,{min,max},update){
  const sync=()=>{
    less.disabled=slider.disabled||Number(slider.value)<=min;
    more.disabled=slider.disabled||Number(slider.value)>=max;
    update();
  };
  for(const [control,delta] of [[less,-1],[more,1]]){
    control.onclick=()=>{
      if(control.disabled)return;
      slider.value=String(Math.max(min,Math.min(max,Number(slider.value)+delta)));
      sync();
    };
  }
  slider.oninput=sync;
  sync();
}

// Stable seat numbers distinguish names with the same visible prefix.
function seatName(name,index,duplicate=false){
  if(duplicate)return `<strong class="seat-identity" aria-label="${safe(name)} · Seat ${index+1}"><span>${safe(name)}</span> · ${index+1}</strong>`;

  const number=name==='Player '+(index+1)?'':`<span class="seat-number">#${index+1}</span> `;
  return `<strong class="seat-identity" title="${safe(name)}">${number}${safe(name)}</strong>`;
}

// Keep a landed river readable through its pause. Follow the next board when its deal begins.
function boardDisclosure(){
  let current=-1,count=0;
  const hidden=new Set();
  return {
    reset(){current=-1;count=0;hidden.clear();},
    follow(boards,index,opening=false){
      if(current!==index||count!==boards.length){
        current=index;count=boards.length;hidden.clear();
        boards.forEach((_,i)=>{if(i!==index)hidden.add(i);});
      }
      if(opening)hidden.delete(index);
    },
    toggle(index){
      if(hidden.has(index))hidden.delete(index);else hidden.add(index);
      return hidden.has(index);
    },
    has:index=>hidden.has(index)
  };
}
function potLabel(pot,awards){
  return awards?'Awarded '+chipLabel(awards.reduce((sum,n)=>sum+n,0)):'Pot '+chipLabel(pot);
}
function boardSummary(shares,nameAt){
  const paid=shares?.filter(s=>s&&s.amount!==0);
  if(!paid?.length)return '';
  const winners=[...new Set(paid.flatMap(s=>s.winners))];
  const names=winners.map(nameAt);
  const amount=paid.reduce((sum,s)=>sum+(s.amount||0),0);
  const chips=amount?' · '+chipLabel(amount):'';
  const seats=winners.map(i=>i+1);
  const compact=winners.length>1?'Seats '+seats.join(', '):
    names[0].length>7?'Seat '+seats[0]:names[0];
  return {brief:compact+chips,label:winners.map(i=>'Seat '+(i+1)+' · '+nameAt(i)).join(' & ')+chips};
}
function boardLine(prefix,index,board,shared,hidden,summary,verdict,single=false){
  const key=prefix+'-board-',label='ABC'[index],cardPrefix=prefix==='mp'?'mp-board-':'board-';
  const brief=summary?`<b class="board-brief">${safe(summary.brief)}</b>`:'';
  const cells=Array.from({length:5},(_,i)=>card(board[i],i<shared?'shared':'',cardPrefix+index+'-'+i)).join('');
  return `<div class="board-line"><button class="board-name board-toggle" data-board-toggle="${index}" ${single?'data-single-board':''} aria-label="${single?(hidden?'Show board':'Hide board'):'Board '+label}${summary?', '+safe(summary.label):''}" aria-expanded="${!hidden}" aria-controls="${key}cards-${index} ${key}result-${index}">${single&&hidden?'Show board':label}<span aria-hidden="true"></span>${brief}</button><div id="${key}cards-${index}" class="board-cards" ${hidden?'hidden':''}>${cells}</div></div><div id="${key}result-${index}" ${hidden?'hidden':''}>${verdict}</div>`;
}
function wireBoardLines(container,prefix,disclosure){
  container.querySelectorAll('[data-board-toggle]').forEach(el=>el.onclick=()=>{
    const index=Number(el.dataset.boardToggle),hidden=disclosure.toggle(index);
    el.setAttribute('aria-expanded',String(!hidden));
    if(el.dataset.singleBoard!==undefined){
      el.firstChild.textContent=hidden?'Show board':'A';
      el.setAttribute('aria-label',hidden?'Show board':'Hide board');
    }
    for(const part of ['cards','result'])document.getElementById(prefix+'-board-'+part+'-'+index).hidden=hidden;
  });
}

// Only supply revealed, winning hands. A fold win never needs the player's cards.
function netLabel(net){
  return net===0?'No change':(net>0?'+':'−')+chipCount(Math.abs(net));
}
function winnerSummary({winners,boards,nameAt,handAt,awards,contributions,stacks,showdown,gameOver=false,summaryOnly=false,deciding=''}){
  const single=winners.length===1;
  const title=single?nameAt(winners[0])+(gameOver?' wins the game!':' wins!'):awards?'Hand results':'Winning hands';
  let html='';
  if(awards){
    html=winners.map(i=>{
      const net=awards[i]-contributions[i];
      if(summaryOnly)return `<div class="reward-row"><strong>${safe(nameAt(i))}</strong><span class="reward">${netLabel(net)}</span></div>`;
      return `<div class="reward-detail"><div class="reward-row">${single?'':'<strong>'+safe(nameAt(i))+'</strong>'}<span class="reward">${netLabel(net)}</span></div><div>${chipLabel(stacks[i]-net)} → ${chipCount(stacks[i])}</div><small>Received ${chipLabel(awards[i])} · Contributed ${chipLabel(contributions[i])}</small></div>`;
    }).join('');
  }
  if(summaryOnly)return {title,html};
  if(!showdown)return {title,html:html+'<p>Everyone else folded.</p>'};
  for(const [j,indices] of boards.entries()){
    const groups=new Map();
    for(const i of new Set(indices)){
      const hand=handAt(i,j);
      if(!hand)continue;
      const cards=hand.cards.map(c=>c.card||c);
      const key=cards.slice().sort().join(' ');
      if(!groups.has(key))groups.set(key,{cards,category:hand.category,names:[]});
      groups.get(key).names.push(nameAt(i));
    }
    for(const {cards,category,names} of groups.values()){
      const label=safe(names.join(' & ')),rank=safe(category);
      const five=`<div class="winning-row">${cards.map(c=>card(c,deciding.includes(c[0])?'deciding':'')).join('')}</div>`;
      if(boards.length===1&&groups.size===1){
        if(!single&&!awards)html+=`<p>${label}</p>`;
        html+=`<h3 class="winning-rank">${rank}</h3>${five}`;
      }else{
        const board=boards.length>1?`<b>Board ${'ABC'[j]}</b>`:'';
        html+=`<details class="winning-run"><summary>${board}<span>${label}<small>${rank}</small></span></summary>${five}</details>`;
      }
    }
  }
  return {title,html};
}

// The review order is independent of the seats used for dealing and payouts.
function handReview(players,pots,boards){
  const order=players.map((p,i)=>i).filter(i=>players[i].seated!==false)
    .sort((i,j)=>players[j].award-players[i].award||Number(players[i].folded)-Number(players[j].folded));
  const first=order[0],leader=players[first]?.award> (players[order[1]]?.award??0)?first:null;
  const won=(i,j)=>pots.some(p=>p.shares[j]?.awards.some(a=>a.player===i&&a.amount>0));
  const firstWin=i=>boards.findIndex((_,j)=>won(i,j));
  const jump=order.length>=6||boards.length>1||pots.length>1;
  const overview=boards.flatMap((board,j)=>{
    if(board.length!==5)return [];
    const totals=new Map();
    for(const pot of pots)for(const a of pot.shares[j].awards){
      if(a.amount)totals.set(a.player,(totals.get(a.player)||0)+a.amount);
    }
    return Array.from(totals,([i,amount])=>{
      const p=players[i],rank=p.rankings?.[j]??p.resultHands?.[j];
      if(!rank)return '';
      const tied=pots.some(pot=>pot.shares[j].winners.length>1&&pot.shares[j].winners.includes(i));
      return (boards.length>1?'Board '+'ABC'[j]+' · ':'')+p.name+' · '+rank.category+(tied?' (tie)':'')+' · '+chipCount(amount);
    }).filter(Boolean);
  });
  const breakdown=pots.map((pot,k)=>({
    title:(k?'Side pot '+k:'Main pot')+' · '+chipCount(pot.amount),
    rows:pot.shares.map((share,j)=>(boards.length>1?'Board '+'ABC'[j]+': ':'')+
      share.awards.map(a=>players[a.player].name+' receives '+a.amount).join(' · ')+(share.winners.length>1?' (tie)':''))
  }));
  const returns=players.flatMap(p=>p.returned?[p.name+': '+p.returned+' unmatched chips returned']:[]);
  return {order,leader,firstWin,won,jump,overview,breakdown,returns};
}
function reviewHeader(review){
  return (review.jump?'<button type="button" class="history-jump">Jump to history</button>':'')+
    review.overview.map(line=>'<p class="review-board">'+safe(line)+'</p>').join('')+
    '<details class="pot-details"><summary>Pot breakdown</summary>'+
    review.breakdown.map(p=>'<div class="payout"><strong>'+safe(p.title)+'</strong>'+p.rows.map((row,j)=>'<div>'+safe(row)+'</div>'+(p.reasons?`<p class="win-reason">${safe(p.reasons[j])}</p>`:'')).join('')+'</div>').join('')+
    review.returns.map(r=>'<p>'+safe(r)+'</p>').join('')+'</details>';
}
function reviewNet(p){
  const net=p.award-p.contribution;
  return '<span class="net-change '+(net>0?'gain':net<0?'loss':'')+'">'+netLabel(net)+'</span>';
}
function reviewBoard(label,body,multiple,open){
  return multiple?'<details class="review-board-detail"'+(open?' open':'')+'><summary>'+safe(label)+'</summary>'+body+'</details>':
    '<h3>'+safe(label)+'</h3>'+body;
}
function wireHistoryJump(container,history){
  const button=container.querySelector('.history-jump');
  if(button&&history)button.onclick=()=>{
    const board=document.getElementById(history.id==='sim-history'?'sim-community':'mp-community');
    const pinnedHeight=board?.offsetHeight||board?.querySelector('.pot-strip')?.offsetHeight||0;
    history.style.scrollMarginTop=(pinnedHeight+8)+'px';
    history.setAttribute('tabindex','-1');
    history.focus({preventScroll:true});
    history.scrollIntoView({block:'start'});
  };
}
