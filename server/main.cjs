const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createServer}=require('./server.cjs');
const dir=path.join(__dirname,'data');fs.mkdirSync(dir,{recursive:true});
const port=Number(process.env.PORT||8766);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be between 1 and 65535.');
createServer({host:'0.0.0.0',port,dbPath:path.join(dir,'room.sqlite')}).then(server=>{
  console.log('Pocket Poker multiplayer — trusted same-Wi-Fi only.');
  console.log(`Laptop: http://127.0.0.1:${port}/online`);
  for(const addresses of Object.values(os.networkInterfaces()))for(const a of addresses||[])if(a.family==='IPv4'&&!a.internal)console.log(`Network address (choose your Wi-Fi): http://${a.address}:${port}/online`);
  let stopping=false;
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(stopping)return;stopping=true;await server.close();process.exit(0);});
}).catch(e=>{console.error('Could not start the local server:',e.message);process.exitCode=1;});
