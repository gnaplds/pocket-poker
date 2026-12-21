// The Crisp mix is one recording with [offset, length] in milliseconds.
// Load it only on devices that have enabled game sounds.
const GameSound=(()=>{
  const clips={
    // Short attacks from the flop, chip bet and single table tap recordings.
    card:[4520,110],chip:[7281,100],table:[6744,84],
    shuffle:[0,1210],
    hole0:[1210,460],hole1:[1670,460],hole2:[2130,460],
    hole3:[2590,460],hole4:[3050,460],hole5:[3510,460],
    flop0:[3970,450],flop1:[4420,450],flop2:[4870,450],turn:[5320,450],river:[5770,490],
    burn:[6260,320],fold:[6260,460],check:[6720,310],call:[7030,250],bet:[7280,320],raise:[7600,410],
    allin:[8010,750],reveal:[8760,500],collect:[9260,820],win:[10080,1800],
    champion:[11880,2250],notes:[14130,1480]
  };
  let context,master,loading,epoch=0,retryAt=0,nextCardAt=0;
  const sources=new Set();
  function enabled(){
    const {sound,volume}=Preferences.get();
    return sound&&volume>0&&!document.hidden;
  }
  function stop(){
    epoch++;nextCardAt=0;
    for(const node of sources)node.stop();
    sources.clear();
  }
  // Start the audio context in the user's gesture, even if the deal starts later.
  function prepare(){
    if(!enabled()||Date.now()<retryAt)return;
    try{
      if(!context){
        context=new AudioContext();
        master=context.createGain();
        master.gain.value=Preferences.get().volume/100;
        master.connect(context.destination);
      }
      const resumed=context.state==='running'?null:context.resume();
      if(!loading)loading=fetch('/sounds/crisp.wav').then(r=>{
        if(!r.ok)throw Error('Sound unavailable');
        return r.arrayBuffer();
      }).then(data=>context.decodeAudioData(data)).catch(()=>{
        // A missing file should not generate another request for every dealt card.
        retryAt=Date.now()+30000;
        loading=null;
        return null;
      });
      return resumed?Promise.all([loading,resumed]).then(([buffer])=>buffer).catch(()=>null):loading;
    }catch{return null;}
  }
  function play(sequence,{preview=false,cardSpacing=0,clock=null,buttonCue=false}={}){
    if(!enabled()||!sequence.length)return;
    const current=epoch,requested=Date.now();
    const fail=()=>{
      const status=document.getElementById('sound-status');
      if(preview&&status&&epoch===current)status.textContent='Sound unavailable. Try again or check your browser’s audio settings.';
    };
    const ready=prepare();
    if(!ready){fail();return;}
    ready.then(buffer=>{
      if(!enabled()||current!==epoch)return;
      if(!buffer||context.state!=='running'){fail();return;}
      // Slow downloads must never replay missed events during the next turn.
      if(!preview&&!clock&&Date.now()-requested>(buttonCue?150:400))return;
      // On a cold load join the shuffle at the frame already on screen.
      const elapsed=clock?.currentTime??0;
      if(clock&&(clock.playState==='idle'||elapsed>=clips.shuffle[1]-100))return;
      const start=buttonCue?context.currentTime:Math.max(context.currentTime,nextCardAt);
      if(cardSpacing)nextCardAt=start+cardSpacing/1000;
      for(const [key,delay=0] of sequence){
        const [offset,duration]=clips[key];
        const source=context.createBufferSource();
        source.buffer=buffer;
        const when=start+delay/1000;
        // Keep the soft attack and fade out the tail before the next fast deal.
        const length=cardSpacing?Math.min(duration,cardSpacing):duration;
        if(buttonCue||elapsed>0||length<duration||key==='burn'){
          const level=context.createGain();
          if(buttonCue||elapsed>0){
            level.gain.setValueAtTime(0,when);
            level.gain.linearRampToValueAtTime(1,when+(buttonCue?.002:.008));
          }else level.gain.setValueAtTime(key==='burn'?.72:1,when);
          level.gain.setTargetAtTime(0,when+(length-elapsed-24)/1000,.005);
          source.connect(level).connect(master);
        }else source.connect(master);
        source.onended=()=>sources.delete(source);
        source.start(when,(offset+elapsed)/1000,(length-elapsed)/1000);
        sources.add(source);
      }
    }).catch(fail);
  }
  function shuffle(clock){
    stop();
    play([['shuffle']],{clock});
  }
  // Space out instant deals on the audio clock, without delaying play.
  function deal(event,index){
    const key=event.kind==='burn'?'burn':event.kind==='hole'?'hole'+((event.position-1)%6):
      event.stage==='flop'?'flop'+index:event.stage;
    const spacing=Preferences.reduced()?105:Math.min(490,440/Preferences.get().speed);
    play([[key]],{cardSpacing:spacing});
  }
  // Action sounds are reserved for committed transitions. Opening a bet
  // confirmation has a separate, much shorter button cue.
  function transition(before,after,{action,tournament=false}={}){
    if(!enabled())return;
    const bets=after.betting;
    const cues=[];
    let delay=0;
    function cue(key){
      cues.push([key,delay]);
      delay+=clips[key][1];
    }
    if(action){
      const allIn=bets.actions[before.betting.actor]?.kind==='all';
      cue(allIn?'allin':action==='raise'&&!before.betting.currentBet?'bet':action);
    }
    const finished=after.stage==='complete'&&before.stage!=='complete';
    const foldWin=finished&&bets&&bets.folded.filter(f=>!f).length===1;
    if(after.manualShowdown&&!before.betting.publicCards&&!before.betting.settled&&
       (bets.publicCards||(finished&&!foldWin)))cue('reveal');
    if(finished){
      const champion=tournament&&bets.stacks.filter(v=>v>0).length===1;
      cue(!bets?'notes':champion?'champion':foldWin?'collect':'win');
    }
    play(cues);
  }
  function preview(){
    stop();
    retryAt=0;
    document.getElementById('sound-status').textContent='';
    play([['shuffle'],['hole0',1220],['call',1740]],{preview:true});
  }
  function button(){
    play([[Preferences.get().buttonSound]],{buttonCue:true});
  }
  Preferences.subscribe(name=>{
    if(name!=='sound'&&name!=='volume')return;
    if(!enabled()){stop();return;}
    if(master)master.gain.setTargetAtTime(Preferences.get().volume/100,context.currentTime,.01);
  });
  // Run after navigation has stopped the old screen's sounds. Keep private
  // controls and final confirmations out of this list.
  document.addEventListener('click',event=>{
    const control=event.target.closest?.('button');
    if(!control||control.disabled)return;
    if(control.matches('[data-nav],#resume-game,#game-home,#view-table,#return-turn,#simulation-menu,#settings-open,#simulation-settings,#settings-close,#save-leave,#settings-panel [role=tab]'))button();
    else if(control.matches('[data-bet],#raise')&&document.querySelector('#confirm-action[open],#sim-confirm[open]')&&!location.pathname.startsWith('/tutorial'))button();
  });
  document.addEventListener('change',event=>{
    if(event.target.matches?.('#settings-panel input:not([type=range]):not([name=setting-buttonSound])'))button();
  });
  document.addEventListener('click',()=>{
    if(loading&&context?.state==='running')return;
    if(['/new-game','/play','/simulation'].includes(window.location.pathname))prepare();
  },true);
  window.addEventListener('blur',stop);
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  return {stop,button,preview,shuffle,shuffleDuration:clips.shuffle[1],deal,transition};
})();
