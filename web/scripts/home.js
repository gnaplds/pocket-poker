// The illustration is inline so a tap can reverse every layer at the same instant.
const PocketHome = (()=>{
  const corner = `<svg class="ace-index" viewBox="0 0 30 51" aria-hidden="true"><path d="M5 24 15 3 25 24M9 18H21" stroke="currentColor" fill="none" stroke-width="5" stroke-linejoin="round"/><path d="${suitShapes.h}" transform="translate(15 39) scale(1.18) translate(-12 -12)" fill="currentColor"/></svg>`;
  const wordmark = `<svg class="lettering" viewBox="0 0 635 80" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10 68V12H32C58 12 59 48 32 48H11"/>
    <path fill="currentColor" fill-rule="evenodd" stroke="none" transform="translate(90 49) scale(1.5) translate(-12 -12)" d="M12 -6a18 18 0 1 0 .01 0Z${suitShapes.h}"/>
    <path transform="translate(122 0)" d="M40 34C28 24 8 31 8 49S28 75 40 64"/>
    <g transform="translate(175 0)"><path d="M9 10V68M42 31 11 54M25 45 45 68"/></g>
    <g transform="translate(233 0)"><path stroke-width="13.5" d="M42 65C28 75 6 70 6 50C6 23 46 22 46 48H10"/></g>
    <path transform="translate(292 0)" d="M15 16V56Q15 71 31 67M3 32H30"/><g transform="translate(354 0)"><path d="M10 68V12H32C58 12 59 48 32 48H11"/>
    <circle cx="90" cy="49" r="19.4"/>
    <g transform="translate(121 0)"><path d="M9 10V68M42 31 11 54M25 45 45 68"/></g>
    <g transform="translate(179 0)"><path stroke-width="13.5" d="M42 65C28 75 6 70 6 50C6 23 46 22 46 48H10"/></g>
    <path transform="translate(237 0)" d="M9 31V68M9 49Q13 30 33 31"/></g></svg>`;
  const scene = `<svg class="scene pull" viewBox="0 0 400 320" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="skin" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#eda268"/><stop offset="1" stop-color="#ffc693"/></linearGradient>
      <linearGradient id="palm" x1=".35" y1=".25" x2=".62" y2=".88"><stop stop-color="#ffbb84"/><stop offset=".56" stop-color="#e89057"/><stop offset="1" stop-color="#cb7244"/></linearGradient>
      <linearGradient id="denim" x2=".25" y2="1"><stop stop-color="#489472"/><stop offset="1" stop-color="#26634e"/></linearGradient>
      <pattern id="weave" width="3" height="4" patternUnits="userSpaceOnUse"><path d="M0 4 3 0" stroke="#e0f8bb" stroke-width=".7" opacity=".14"/></pattern>
      <clipPath id="inside"><path transform="rotate(-3 200 215)" d="M-1200 -1200H1200V166H324L298 250 200 286 102 250 76 166H-1200Z"/></clipPath>
    </defs>

    <path d="M-420 40Q70 320 820 -70V520H-420Z" fill="#194739" opacity=".55"/>
    <path d="M-420 52Q70 332 820 -58" stroke="#81b496" stroke-dasharray="6 6" stroke-opacity=".4" fill="none" stroke-width="1.7"/>

    <g class="glints"><path d="M0-15Q2-2 12 0Q2 2 0 15Q-2 2-12 0Q-2-2 0-15" fill="#ffdb87" transform="translate(71 62) scale(1)"/><path d="M0-15Q2-2 12 0Q2 2 0 15Q-2 2-12 0Q-2-2 0-15" fill="#ffdb87" transform="translate(90 42) scale(0.46)"/>
    <g stroke="#f4cf82" stroke-linecap="round" fill="none" stroke-width="3">
      <path d="m100 69 13 9M117 49l6 17M93 88l13 1M344 90l10-13M349 99l16-5"/>
    </g></g>
    <g fill="#97bf84" stroke="none">
    <path d="M126 298Q35 270 30 143" fill="none" stroke="#a4bd7d" stroke-width="2.4"/>
    <path d="M32 171Q13 151 26 122Q39 142 32 171M36 193Q36 158 56 151Q56 178 36 193M46 223Q17 209 13 179Q38 195 46 223M53 237Q44 203 64 192Q67 218 53 237M70 258Q35 254 22 225Q57 234 70 258M93 282Q65 265 78 237Q96 258 93 282M105 290Q84 301 54 278Q87 275 105 290"/>
    <path fill="#dfc87d" d="M31 169Q25 145 26 122Q33 147 31 169M46 223Q24 206 13 179Q25 206 46 223M70 258Q44 250 22 225Q45 252 70 258"/>
    <circle fill="#f3c671" cx="65" cy="270" r="4"/><circle fill="#efac66" cx="55" cy="265" r="3"/>
    <path d="M0-15Q2-2 12 0Q2 2 0 15Q-2 2-12 0Q-2-2 0-15" fill="#ffdb87" transform="translate(114 303) scale(0.56)"/>
  </g><g transform="translate(400 0) scale(-1 1)"><g fill="#97bf84" stroke="none">
    <path d="M126 298Q35 270 30 143" fill="none" stroke="#a4bd7d" stroke-width="2.4"/>
    <path d="M32 171Q13 151 26 122Q39 142 32 171M36 193Q36 158 56 151Q56 178 36 193M46 223Q17 209 13 179Q38 195 46 223M53 237Q44 203 64 192Q67 218 53 237M70 258Q35 254 22 225Q57 234 70 258M93 282Q65 265 78 237Q96 258 93 282M105 290Q84 301 54 278Q87 275 105 290"/>
    <path fill="#dfc87d" d="M31 169Q25 145 26 122Q33 147 31 169M46 223Q24 206 13 179Q25 206 46 223M70 258Q44 250 22 225Q45 252 70 258"/>
    <circle fill="#f3c671" cx="65" cy="270" r="4"/><circle fill="#efac66" cx="55" cy="265" r="3"/>
    <path d="M0-15Q2-2 12 0Q2 2 0 15Q-2 2-12 0Q-2-2 0-15" fill="#ffdb87" transform="translate(114 303) scale(0.56)"/>
  </g></g>
    <g>
    <g transform="translate(9 4) scale(.955)">
      <g transform="rotate(-3 200 215)">
        <path d="M76 166Q200 125 324 166L309 204H91Z" fill="#0d3227" stroke="#123d2e" stroke-width="4"/>
        <path d="M76 166Q200 125 324 166" fill="none" stroke="#528b66" stroke-width="3.5"/>
      </g>
      <g clip-path="url(#inside)">

    <g transform="translate(200 202)">
      <g class="fan" data-side="-1" transform="translate(-36 0) rotate(-28)">
        <g transform="translate(-46 -145) rotate(0) scale(0.97)" color="#3156c2" fill="currentColor">
    <rect y="4" width="95" height="134" rx="9" fill="#0c2c23" opacity=".25"/>
    <rect width="95" height="134" rx="9" fill="#fffae9" stroke="#eadfc6" stroke-width="1.5"/>
    <g transform="translate(21 0)"><path d="M-9 31 0 10 9 31M-6 24H6" stroke="currentColor" transform="translate(0 -1) scale(1.12)" stroke-width="4.5" fill="none" stroke-linejoin="round"/>
    <path d="${suitShapes.d}" transform="translate(0 52) scale(1.15) translate(-12 -12)"/></g>
    <g transform="translate(74 134) rotate(180)"><path d="M-9 31 0 10 9 31M-6 24H6" stroke="currentColor" transform="translate(0 -1) scale(1.12)" stroke-width="4.5" fill="none" stroke-linejoin="round"/>
    <path d="${suitShapes.d}" transform="translate(0 52) scale(1.15) translate(-12 -12)"/></g>
  </g>
      </g>
    </g>
    <g transform="translate(200 202)">
      <g class="fan" data-side="1" transform="translate(36 0) rotate(28)">
        <g transform="translate(-46 -145) rotate(0) scale(0.97)" color="#257f4c" fill="currentColor">
    <rect y="4" width="95" height="134" rx="9" fill="#0c2c23" opacity=".25"/>
    <rect width="95" height="134" rx="9" fill="#fffae9" stroke="#eadfc6" stroke-width="1.5"/>
    <g transform="translate(74 0)"><path d="M-8 9V31M9 9-8 22M-1 17 9 31" stroke="currentColor" transform="translate(0 -1) scale(1.12)" stroke-width="4.5" fill="none" stroke-linejoin="round"/>
    <path d="${suitShapes.c}" transform="translate(0 52) scale(1.167) translate(-12 -12)"/></g>
    <g transform="translate(21 134) rotate(180)"><path d="M-8 9V31M9 9-8 22M-1 17 9 31" stroke="currentColor" transform="translate(0 -1) scale(1.12)" stroke-width="4.5" fill="none" stroke-linejoin="round"/>
    <path d="${suitShapes.c}" transform="translate(0 52) scale(1.167) translate(-12 -12)"/></g>
  </g>
      </g>
    </g>
        <g transform="translate(0 -17)">
        <g class="lift">
          <g class="reach">
    <path fill="url(#palm)" d="M251 9 306 42 288 76Q279 91 260 99L233 117
      C219 126 206 112 216 100L207 107C194 117 178 104 187 90L181 94
      C166 101 156 88 166 78C154 80 149 69 158 59Q170 43 189 39L220 30
      Q234 26 251 9Z"/>
    <path d="M165 79Q177 60 193 57L215 51M186 91Q193 78 209 73L229 66M215 101Q224 90 238 85L249 80"
      fill="none" stroke="#b9673f" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M172 54Q182 46 196 44L212 39" stroke="#ffd09a" stroke-width="3" fill="none" stroke-linecap="round"/>
  </g>
        <g transform="rotate(-5.5 200 143)">
          <rect x="132" y="62" width="138" height="214" rx="24" fill="#102e27"/>
          <rect x="132" y="58" width="136" height="214" rx="23" fill="#12352d" stroke="#0c2b24" stroke-width="2"/>
          <rect x="139" y="65" width="122" height="200" rx="17" fill="#fff8e6"/>
          <rect x="180" y="71" width="40" height="8" rx="4" fill="#16362e"/>
          <circle cx="214" cy="75" r="1.5" fill="#5d8475"/>
          <path d="M131 103v16m0 7v11M269 115v21" stroke="#0b2b23" stroke-width="3" stroke-linecap="round"/>
          <g transform="translate(200 138)">
            <g class="pulse">
              <g transform="scale(3.65) translate(-12 -12)">
                <path d="${suitShapes.h}" fill="#b52737"/>
                <path fill="#ffdfc6" opacity=".63" d="M3.05 8.1C3.1 5.6 5.28 3.86 7.63 4.36Q8.16 4.52 7.65 4.78C5.79 5.08 4.47 6.42 3.8 8.24Q3.28 9.22 3.05 8.1Z"/>
              </g>
            </g>
          </g>
        </g>
          <g class="reach"><path d="M221 56Q229 47 232 38L282 40Q278 60 267 69L222 90Q206 96 201 85Q196 75 209 67Z" fill="#7d3825" opacity=".19"/>
    <path d="M247 12Q235 41 216 56L203 67C189 79 203 96 218 87L241 73Q270 69 283 49L294 35Z" fill="url(#skin)"/>
    <path d="M232 39Q227 48 219 54M243 72Q260 67 269 59" fill="none" stroke="#cb764d" stroke-width="2.2" stroke-linecap="round"/>
    <path fill="#ffdab2" d="M202 76Q204 70 212 66Q220 66 222 76L213 83Q203 87 202 76"/>
    <path d="m226 58 7 8" stroke="#dc8959" stroke-width="2.5" stroke-linecap="round"/><path fill="#f1ae4b" d="M236 10 322 61 825-830 587-890Z"/>
    <path fill="#dc8837" d="M292 44 322 61 825-830Z"/>
    <path fill="#b86832" d="M230 19 317 71 312 77 225 25Z"/>
    <path fill="#ffe4a8" d="M240-7 332 47 315 76 223 22Z"/>
    <path d="m229 12 92 54" stroke="#d8964d" stroke-width="2" fill="none"/></g>
        </g>
        </g>
        <path d="M75 168Q200 184 325 156" fill="none" stroke="#153e32" stroke-width="10" opacity=".15"/>
      </g>
      <g class="seam" transform="rotate(-3 200 215)">
    <path d="M76 166Q200 189 324 166L309 258Q308 271 294 277L213 308Q200 314 187 308L106 277Q92 271 91 258Z" fill="#092f26" stroke="#103d30" stroke-width="5" transform="translate(0 4)"/>
    <path d="M76 166Q200 189 324 166L309 258Q308 271 294 277L213 308Q200 314 187 308L106 277Q92 271 91 258Z" fill="url(#denim)"/>
    <path d="M76 166Q200 189 324 166L309 258Q308 271 294 277L213 308Q200 314 187 308L106 277Q92 271 91 258Z" fill="url(#weave)"/>
    <path d="M79 182Q200 214 321 182L319 203Q205 233 81 203Z" fill="#123c30" opacity=".38"/>
    <path d="M76 166Q200 189 324 166L320 192Q200 217 80 192Z" fill="#579d79"/>
    <path d="M76 166Q200 189 324 166" stroke="#9cca9a" fill="none" stroke-width="3.5" stroke-linecap="round"/>
    <path class="stitches" d="M81 173Q200 195 319 173M83 186Q200 210 317 186M90 197 102 260Q103 265 110 268L193 299Q200 302 207 299L290 268Q297 265 298 260L310 197" stroke="#f5db94" fill="none" stroke-dasharray="4 4" stroke-linecap="round" stroke-width="1.7"/>
    <path class="stitches" d="M95 214Q200 275 305 214" fill="none" stroke="#b3ce8e" stroke-width="1.5" stroke-dasharray="4 4"/>
    <g class="patch" transform="translate(200 245) rotate(-45)">
      <rect x="-19" y="-17" width="38" height="38" rx="6" fill="#123e30" opacity=".52"/>
      <rect x="-18" y="-18" width="36" height="36" rx="5" fill="#eec175" stroke="#ffde99" stroke-width="1.5"/>
      <path d="${suitShapes.s}" fill="#1f4b3b" transform="rotate(45) scale(1.13) translate(-12 -12)"/>
    </g>
    <circle cx="89" cy="181" r="4.5" fill="#ffc872" stroke="#84522d" stroke-width="1.3"/><circle cx="311" cy="181" r="4.5" fill="#ffc872" stroke="#84522d" stroke-width="1.3"/>
  </g>
    </g></g>
  </svg>`;

  const seenKey='pocket-poker-intro-seen';
  let visited=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function firstVisit(){
    if(visited)return false;
    visited=true;
    try{
      if(localStorage.getItem(seenKey)==='1')return false;
      localStorage.setItem(seenKey,'1');
    }catch{/* Without storage, show it once per page load. */}
    return true;
  }

  function connect(art,canIntroduce){
    if(!art)return;
    const tracks=[];
    let forward=true;
    function animate(selector,frames,duration,delay,easing='cubic-bezier(.24,.72,.22,1)'){
      for(const node of art.querySelectorAll(selector)){
        tracks.push(node.animate(frames,{duration,delay,fill:'backwards',easing}));
      }
    }
    function prepare(){
      animate('.reach',[
        {transform:'translate(158px,-385px)',opacity:0},
        {opacity:1,offset:.13},
        {transform:'translate(0,0)',opacity:1}
      ],380,0,'cubic-bezier(.32,.1,.24,1)');
      animate('.lift',[
        {transform:'translate(12px,103px) rotate(-5deg)',easing:'cubic-bezier(.4,0,.22,1)'},
        {transform:'translate(-3px,-4px) rotate(-7deg)',offset:.5,easing:'ease-in-out'},
        {transform:'translate(-2px,0) rotate(-6deg)',offset:.62,easing:'cubic-bezier(.3,0,.3,1)'},
        {transform:'translate(1px,1px) rotate(1deg)',offset:.87,easing:'ease-in-out'},
        {transform:'translate(0,0) rotate(0deg)'}
      ],920,380,'linear');
      for(const side of [-1,1]){
        const pose=(x,y,angle)=>({transform:`translate(${side*x}px,${y}px) rotate(${side*angle}deg)`});
        animate(`.fan[data-side="${side}"]`,[
          pose(0,100,0),{...pose(6,24,3),offset:.42},{...pose(37,-3,29),offset:.84},pose(36,0,28)
        ],410,side===1?1005:950,'cubic-bezier(.27,.05,.29,1)');
      }
      animate('.pulse',[{transform:'scale(.92)'},{transform:'scale(1.09)',offset:.52},{transform:'scale(1)'}],350,770);
      animate('.glints',[{opacity:0},{opacity:1}],250,1140);
      // The reverse needs to hold short tracks until the longer ones catch up.
      const end=Math.max(...tracks.map(a=>a.effect.getComputedTiming().endTime));
      for(const track of tracks){
        track.effect.updateTiming({endDelay:end-track.effect.getComputedTiming().endTime});
        if(!forward)track.currentTime=end;
      }
    }
    function play(open){
      if(art.disabled)return;
      forward=open;
      art.setAttribute('aria-label',open?'Put the phone back in the pocket':'Pull the phone out of the pocket');
      if(!tracks.length)prepare();
      for(const track of tracks){
        track.playbackRate=open?1:-1;
        const target=open?track.effect.getComputedTiming().endTime:0;
        if(track.currentTime===target)track.pause();
        else track.play();
      }
    }
    function syncMotion(){
      art.disabled=Preferences.reduced()||!art.animate;
      if(art.disabled){
        tracks.splice(0).forEach(a=>a.cancel());
        forward=true;
        art.setAttribute('aria-label','Phone and cards in a pocket');
      }else art.setAttribute('aria-label','Put the phone back in the pocket');
    }
    syncMotion();
    art.onclick=()=>play(!forward);
    if(firstVisit()&&canIntroduce)play(true);
    reduced.addEventListener('change',syncMotion);
    return ()=>{
      reduced.removeEventListener('change',syncMotion);
      tracks.forEach(a=>a.cancel());
    };
  }

  function render(app,{game,warning,tutorial,gear}){
    const finished=game?.settled&&!game.canDealNextHand&&!game.waitingForPlayers;
    const label=game?(finished?'Review results':'Continue game'):warning?'New game':'Play together';
    const count=game?.seats.filter(p=>p.seated).length;
    const summary=game?`Hand ${game.hand} · ${finished?'Game complete':game.waitingForPlayers?'Waiting for players':count+' players · '+(game.config.format==='casual'?'Casual':'Tournament')}`:'';
    app.classList.add('ace-home');
    app.innerHTML=`<section class="ace">
      ${corner}${corner}
      <div class="ace-visual"><button class="artwork" aria-label="Put the phone back in the pocket">${scene}</button></div>
      <div class="ace-menu">
        <h1 aria-label="Pocket Poker">${wordmark}</h1>
        <p>Texas Hold’em on one phone – <span>2–10 players</span></p>
        ${warning?`<div role="alert" class="save-warning">${safe(warning)}</div>`:''}
        <div class="opening-actions">
          <button class="primary" ${game?'id="resume-game"':'data-nav="setup"'}>
            <span>${uiIcon('play')}${label}</span>${summary?'<small>'+summary+'</small>':''}
          </button>
          ${game?'<button data-nav="setup">New game</button>':''}
          <div class="home-study-actions"><button class="study-link" data-nav="modes">${uiIcon('book')}Study</button>${gear}</div>
        </div>
        ${tutorial?'<button id="learn-poker" data-nav="tutorial">'+uiIcon('help')+'Learn to play</button>':''}
        <small class="home-credit">Made by Gene Apiladas</small>
      </div>
    </section>`;
    return connect(app.querySelector('.artwork'),!game&&!warning);
  }
  return {render};
})();
