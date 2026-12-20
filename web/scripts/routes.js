// The history index lets a cancelled Back restore the same entry without adding duplicates.
const Routes=(()=>{
  const paths={home:'/',setup:'/new-game',game:'/play',modes:'/study',simulation:'/simulation',equity:'/equity',rankings:'/hand-rankings',tutorial:'/tutorial'};
  function start({enter,guard}){
    const history=window.history,location=window.location;
    let index=Number.isInteger(history.state?.pocketIndex)?history.state.pocketIndex:0,current=location.pathname.replace(/\/+$/,'')||'/',restoring=false,pending=null,approved=false;
    if(current==='/dealing-prototype.html'||current==='/index.html')current='/';
    // A direct link needs an in-app parent so Back can dismiss a dialog first.
    if(index===0&&current!=='/'&&Object.values(paths).includes(current)){
      const parent=['/tutorial','/hand-rankings','/equity','/simulation'].includes(current)?'/study':'/';
      history.replaceState({pocketIndex:0},'',parent);
      history.pushState({pocketIndex:++index},'',current);
    }else history.replaceState({pocketIndex:index},'',current);
    const screen=path=>Object.keys(paths).find(key=>paths[key]===path)||'notfound';
    function go(next,replace=false,lesson){
      const path=paths[next]||'/';
      if(!replace&&path===current&&!lesson)return;
      const commit=()=>{
        if(!replace)index++;
        current=path;
        // Keep the menu one Back away, even on a fresh visit to /tutorial.
        const entry=lesson?{pocketIndex:index,lesson}:{pocketIndex:index};
        history[replace?'replaceState':'pushState'](entry,'',path);
        enter(next,lesson);
        current=location.pathname;
      };
      guard(commit);
    }
    window.addEventListener('popstate',event=>{
      if(restoring){restoring=false;const request=pending;pending=null;if(request)guard(()=>{approved=true;history.go(request.delta);});return;}
      const nextIndex=event.state?.pocketIndex;
      if(!Number.isInteger(nextIndex))return;
      const path=location.pathname.replace(/\/+$/,'')||'/',delta=nextIndex-index;
      if(approved){approved=false;index=nextIndex;current=path;enter(screen(path),event.state.lesson);current=location.pathname;return;}
      if(!delta)return;
      restoring=true;pending={delta};history.go(-delta);
    });
    enter(screen(current));current=location.pathname;
    return {go};
  }
  return {start};
})();
