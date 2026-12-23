const Preferences=(()=>{
 const key='pocket-poker-preferences-v1';
 const choices={sound:[true,false],volume:Array.from({length:101},(_,i)=>i),buttonSound:['card','chip','table'],positions:[true,false],quoteChips:[true,false],dark:[true,false],tens:['10','T'],suitColors:['four','two'],motion:['device','reduced'],speed:[.5,1,2,4],reveal:['hold','tap'],guidance:[true,false],assistance:[true,false]};
 const values={sound:true,volume:100,buttonSound:'card',positions:true,quoteChips:false,dark:false,tens:'10',suitColors:'four',motion:'device',speed:1,reveal:'hold',guidance:true,assistance:true};
 let error='',listeners=[];
 try{const saved=JSON.parse(localStorage.getItem(key)||'{}');for(const name of Object.keys(values))if(choices[name].includes(saved?.[name]))values[name]=saved[name];}catch{error='Preferences could not be loaded. Defaults are in use.';}
 const applyDisplay=()=>{document.documentElement.dataset.theme=values.dark?'dark':'light';document.documentElement.dataset.positions=String(values.positions);document.documentElement.dataset.suitColors=values.suitColors;};
 applyDisplay();
 const reduced=()=>values.motion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
 function set(name,value){
  if(!choices[name]?.includes(value))throw Error('Invalid preference');
  values[name]=value;
  if(['dark','positions','suitColors'].includes(name))applyDisplay();
  try{localStorage.setItem(key,JSON.stringify(values));error='';}catch{error='These preferences work for this visit, but could not be saved on this device.';}
  listeners.forEach(fn=>fn(name));
 }
 return {get:()=>({...values}),get error(){return error;},set,reduced,subscribe:fn=>listeners.push(fn)};
})();
