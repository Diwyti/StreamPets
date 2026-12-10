'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const configTools=require('./lib/config.cjs'),{PetStore}=require('./lib/store.cjs'),{catalog:readCatalog,pick}=require('./lib/catalog.cjs'),{connect}=require('./lib/bridge.cjs');
const VERSION='1.1.0';
const {presentation:residentPresentation}=require('./lib/resident.cjs');
const customization=require('./lib/customization.cjs');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.cs':'text/plain; charset=utf-8'};
function createService({root=__dirname,port,bridgeFactory=connect,onStop=()=>{},watch=true}={}){
 const settingsFile=path.join(root,'config/settings.json'),adminToken=crypto.randomBytes(24).toString('hex'),instance=hash(path.resolve(root).toLowerCase()).slice(0,24),clients=new Set();
 let settings=configTools.validate(configTools.read(settingsFile),root),store,bridge,error='',bridgeState={},rewards=[],testCommand=null,stopped=false,watcher,knownMtime=fs.statSync(settingsFile).mtimeMs;
 let actualPort=port??settings.server.port;
 const themeRoot=()=>path.join(root,'themes',settings.appearance.theme);
 const fullCatalog=()=>readCatalog(themeRoot());
 function presentation(){const theme=configTools.read(path.join(themeRoot(),'theme.json')),resident=residentPresentation(),media=customization.media(themeRoot()).map(r=>[r.id,r.version]);return {theme,resident,appearance:settings.appearance,behavior:settings.behavior,rewards:settings.rewards,presentationHash:hash(JSON.stringify([theme,resident,media,settings.appearance,settings.behavior,settings.rewards])).slice(0,20)};}
 function snapshot(){const state=store?.snapshot()||{owners:[],pets:[],rolls:[],pending:[],inspections:[],session:{},connected:false,actionsReady:false,chatReady:false},catalog=fullCatalog(),available=Object.fromEntries(configTools.slots.map(slot=>[slot,new Set(catalog.slots[slot].map(item=>item.id))]));const visible=owner=>{const outfit={...owner.outfit};for(const slot of configTools.slots)if(!available[slot].has(outfit[slot]))outfit[slot]=slot==='accessory'?'none':'classic';return {...owner,outfit};};return {...state,owners:state.owners.map(visible),pets:state.pets.map(visible),error:error||store?.error||'',bridge:bridgeState,availableRewards:rewards,channel:settings.channel.login,overlayClients:[...clients].filter(c=>c.kind==='overlay').length,settingsSaved:!!settings.channel.login,port:actualPort,restartRequired:settings.server.port!==actualPort,testCommand,presentationHash:presentation().presentationHash};}
 function publish(){if(stopped)return;const data='data: '+JSON.stringify(snapshot())+'\n\n';for(const c of clients){if(c.res.writableLength>1024*1024)c.res.end();else c.res.write(data);}}
 function bindRewards(rows){
  rewards=rows;
  for(const key of configTools.keys){const desired=settings.rewards[key],learned=key==='purchase'?store.state.rewardId:key==='rename'?store.state.nameRewardId:key==='inspect'?store.state.inspectRewardId:store.state.lootRewardIds[key],bound=desired.id||learned,matches=rows.filter(r=>bound?r.id===bound:r.title===desired.title);if(matches.length!==1)continue;const r=matches[0];if(Number(r.cost)!==desired.cost)continue;if(key==='purchase')store.config.rewardId=r.id;else if(key==='rename')store.config.nameRewardId=r.id;else if(key==='inspect')store.config.inspectRewardId=r.id;else store.config.lootRewards[key].id=r.id;}
  publish();
 }
 function reload(){
  const next=configTools.validate(configTools.read(settingsFile),root);knownMtime=fs.statSync(settingsFile).mtimeMs;bridge?.close();bridge=null;settings=next;bridgeState={};rewards=[];error='';testCommand=null;
  try{store=new PetStore({file:path.join(root,'data/channels',settings.channel.login||'_unconfigured','pets.json'),config:configTools.storeConfig(root,settings),lootCatalog:fullCatalog,changed:()=>publish()});}
  catch(e){error=e.message;store=null;publish();return;}
  if(settings.channel.login)bridge=bridgeFactory(store,{settings,onStatus:s=>{bridgeState=s;publish();},onRewards:bindRewards});
  publish();
 }
 function json(res,data,status=200){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
 async function body(req,max=1024*1024){let data='';for await(const chunk of req){data+=chunk;if(Buffer.byteLength(data)>max)throw Error('Слишком большой запрос');}return JSON.parse(data||'{}');}
 function file(res,filename,type){if(!fs.existsSync(filename)){res.writeHead(404);return res.end('Файл отсутствует');}res.writeHead(200,{'Content-Type':type||mime[path.extname(filename)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(filename).on('error',()=>res.end()).pipe(res);}
 function assertLocal(req){const host=req.headers.host||'';if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host))throw Error('Только локальный адрес');if(req.headers.origin&&req.headers.origin!=='http://'+host)throw Error('Открой панель на этом компьютере');}
 function mutation(req){assertLocal(req);if(req.headers['x-pets-key']!==adminToken||!String(req.headers['content-type']||'').startsWith('application/json'))throw Error('Открой панель заново');}
 function stream(req,res,kind){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});res.write('retry: 1500\n\ndata: '+JSON.stringify(snapshot())+'\n\n');const c={res,kind};clients.add(c);const keep=setInterval(()=>res.write(': heartbeat\n\n'),15000);req.on('close',()=>{clearInterval(keep);clients.delete(c);});}
 const server=http.createServer(async(req,res)=>{
  try{
   assertLocal(req);const url=new URL(req.url,'http://127.0.0.1:'+actualPort),p=url.pathname;
   res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'");
   if(req.method==='GET'){
    if(p==='/health')return json(res,{app:'stream-pets',version:VERSION,instance,pid:process.pid,ok:!error,channel:settings.channel.login,port:actualPort,configured:!!settings.channel.login});
    if(p==='/'||p==='/panel')return file(res,path.join(themeRoot(),'admin.html'));
    if(p==='/overlay')return file(res,path.join(themeRoot(),'overlay.html'));
    if(p==='/boot.js'){const boot=presentation();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end('window.StreamPetsBoot='+JSON.stringify(boot).replaceAll('<','\\u003c')+';const p=StreamPetsBoot.appearance;for(const [k,v]of Object.entries({"--pet-size":p.petSize+"px","--name-size":p.nameSize+"px","--summon-size":p.summonSize+"px","--image-rendering":p.imageRendering}))document.documentElement.style.setProperty(k,v);for(const [k,v]of Object.entries(StreamPetsBoot.theme.colors||{}))document.documentElement.style.setProperty({background:"--bg",panel:"--panel",accent:"--accent",text:"--text",muted:"--muted"}[k]||"--"+k,v);');}
    if(p==='/api/config'){const clean=structuredClone(settings);clean.streamerbot.password='';return json(res,{version:VERSION,config:clean,passwordSet:!!settings.streamerbot.password,adminToken,themes:fs.readdirSync(path.join(root,'themes')).filter(n=>fs.existsSync(path.join(root,'themes',n,'theme.json'))),urls:{panel:'http://127.0.0.1:'+actualPort+'/',overlay:'http://127.0.0.1:'+actualPort+'/overlay'}});}
    if(p==='/api/state')return json(res,snapshot());
    if(p==='/api/customization')return json(res,{theme:settings.appearance.theme,media:customization.media(themeRoot())});
    if(p==='/api/events'||p==='/pets/events')return stream(req,res,p==='/pets/events'?'overlay':'admin');
    if(p==='/pets/catalog')return json(res,{...fullCatalog(),settings:{soundVolume:settings.appearance.soundVolume},canvas:presentation().theme.canvas});
    if(p==='/api/backup'){if(!store)throw Error(error);res.setHeader('Content-Disposition','attachment; filename="stream-pets-'+(settings.channel.login||'unconfigured')+'.json"');return json(res,{format:'stream-pets-backup-1',channel:settings.channel.login,createdAt:new Date().toISOString(),state:store.state});}
    if(p==='/api/handler')return file(res,path.join(root,'streamerbot/Pets-Handler.cs'));
    if(p==='/docs'){res.writeHead(302,{Location:'/docs/'});return res.end();}if(p==='/docs/'||p==='/docs/guide.html')return file(res,path.join(root,'docs/guide.html'));
    if(p==='/docs/design'||p==='/docs/design.html')return file(res,path.join(root,'docs/design.html'));
    if(p.startsWith('/engine/')){const name=p.slice(8);if(['sprites.js','physics.js','social.js','inspect.js','emotions.js','customize.js','customize.css'].includes(name))return file(res,path.join(root,'engine',name));}
    if(p.startsWith('/theme/media/')){const name=decodeURIComponent(p.slice(13));if(name&&!/^[.]|[\\/\u0000]/.test(name)&&['.png','.jpg','.jpeg','.webp','.gif','.svg'].includes(path.extname(name).toLowerCase()))return file(res,path.join(themeRoot(),'media',name));}
    if(p.startsWith('/theme/')){const name=p.slice(7);if(['admin.js','admin.css','view.js','gacha.js','overlay.css','gacha.css'].includes(name))return file(res,path.join(themeRoot(),name));}
    if(p.startsWith('/pets/assets/')){const parts=decodeURIComponent(p.slice(13)).split('/'),[slot,name]=parts;const data=fullCatalog();if(parts.length===2&&configTools.slots.includes(slot)&&!/[\\/]/.test(name)&&data.slots[slot]?.some(i=>i.url.split('?')[0]==='/pets/assets/'+slot+'/'+encodeURIComponent(name)))return file(res,path.join(themeRoot(),'assets',slot,name));}
    res.writeHead(404);return res.end('Не найдено');
   }
   if(req.method!=='POST'){res.writeHead(405);return res.end();}mutation(req);const data=await body(req,p.startsWith('/api/customization/')?12*1024*1024:p==='/api/restore'?10*1024*1024:1024*1024);
   if(p==='/api/customization/item'||p==='/api/customization/media'){
    if(data.theme!==settings.appearance.theme)throw Error('Выбранная тема изменилась. Обнови панель перед загрузкой');
    const result=customization[p.endsWith('/item')?'uploadItem':'uploadMedia']({root,themeRoot:themeRoot(),data});publish();return json(res,{ok:true,...result});
   }
   if(p==='/api/customization/delete'){
    if(data.theme!==settings.appearance.theme)throw Error('Выбранная тема изменилась. Обнови панель перед удалением');
    if(store?.rolls().some(r=>r.slot===data.slot&&r.item?.id===data.id)||store?.pending().some(r=>r.kind==='loot'&&r.status==='fulfill'&&r.slot===data.slot&&r.item?.id===data.id))throw Error('Этот предмет сейчас разыгрывается. Повтори удаление после завершения крутки');
    const result=customization.removeItem({root,themeRoot:themeRoot(),data});publish();return json(res,{ok:true,...result});
   }
   if(p==='/api/config'){
    const next=data.config;if(data.keepPassword&&next?.streamerbot)next.streamerbot.password=settings.streamerbot.password;
    configTools.save(root,next);reload();return json(res,{ok:true,restartRequired:settings.server.port!==actualPort});
   }
   if(p==='/api/reconnect'){reload();return json(res,{ok:true});}
   if(p==='/api/sync'){bridge?.sync();return json(res,{ok:true});}
   if(p==='/api/items'){
    const current=fullCatalog(),next={version:1,rarities:data.rarities,items:data.items};
    if(!next.rarities||!next.items||Object.keys(next.rarities).length>20)throw Error('Некорректный каталог');
    let weight=0;for(const [id,r]of Object.entries(next.rarities)){if(!/^[a-z0-9_-]{1,30}$/.test(id)||typeof r.name!=='string'||r.name.length>80||!/^#[0-9a-f]{6}$/i.test(r.color)||!Number.isFinite(r.weight)||r.weight<0||r.weight>10000)throw Error('Проверь название, цвет и вес редкости');weight+=r.weight;}if(weight<=0)throw Error('Хотя бы одна редкость должна иметь ненулевой вес');
    for(const slot of configTools.slots){if(!next.items[slot]||Array.isArray(next.items[slot]))throw Error('Нет категории '+slot);for(const [id,item]of Object.entries(next.items[slot])){if(!current.slots[slot].some(i=>i.id===id&&id!=='none')||typeof item.name!=='string'||!item.name.trim()||item.name.length>100||typeof item.drop!=='boolean'||item.rarity&&!next.rarities[item.rarity]||item.drop&&!next.rarities[item.rarity])throw Error('Проверь предмет '+id);}}
    const target=path.join(themeRoot(),'items.json'),latest=configTools.read(target);for(const slot of configTools.slots)next.items[slot]={...(latest.items?.[slot]||{}),...next.items[slot]};fs.copyFileSync(target,target+'.bak');fs.writeFileSync(target+'.tmp',JSON.stringify(next,null,2)+'\n');fs.renameSync(target+'.tmp',target);publish();return json(res,{ok:true});
   }
   if(p==='/api/theme-copy'){
    const name=String(data.name||'');if(!/^[a-z][a-z0-9_-]{0,39}$/.test(name))throw Error('Имя папки: маленькие латинские буквы, цифры, - и _');const target=path.join(root,'themes',name);if(fs.existsSync(target))throw Error('Такая папка уже существует');fs.cpSync(themeRoot(),target,{recursive:true});const theme=configTools.read(path.join(target,'theme.json'));theme.id=name;theme.name=name;fs.writeFileSync(path.join(target,'theme.json'),JSON.stringify(theme,null,2)+'\n');return json(res,{ok:true,folder:'themes/'+name+'/'});
   }
   if(p==='/api/outfit'){if(!store)throw Error(error);const owner=store.outfit(String(data.userId),data.outfit||{},fullCatalog().slots);return json(res,{ok:true,owner});}
   if(p==='/api/test'){
    const types=['summon','emotions','social','inspect','gacha','burst','clear'];if(!types.includes(data.type))throw Error('Неизвестный тест');
    if(data.slot&&!configTools.slots.includes(data.slot))throw Error('Выбери категорию');if(data.rarity&&!fullCatalog().rarities[data.rarity])throw Error('Нет такой редкости');
    testCommand={id:crypto.randomUUID(),at:Date.now(),type:data.type,name:String(data.name||presentation().theme.labels.testPet).slice(0,80),count:Math.max(1,Math.min(24,Math.round(Number(data.count)||1))),durationMs:Math.max(5000,Math.min(120000,Number(data.durationMs)||20000)),slot:data.slot||'',rarity:data.rarity||'',scene:['duel','chase','friend','rest','curious','graze','nap','hop'].includes(data.scene)?data.scene:'duel',duplicate:data.duplicate===true};publish();return json(res,{ok:true,overlayClients:[...clients].filter(c=>c.kind==='overlay').length});
   }
   if(p==='/api/session'){if(!store)throw Error(error);store.state.active={};store.state.session={id:'manual:'+crypto.randomUUID(),startedAt:Date.now(),live:null};store.commit();return json(res,{ok:true});}
   if(p==='/api/restore'){
    if(!store)throw Error(error);if(data.format!=='stream-pets-backup-1'||data.channel!==settings.channel.login||data.state?.version!==1||!data.state.owners||!data.state.redemptions||!data.state.session)throw Error('Нужна резервная копия именно этого канала');
    for(const [id,o]of Object.entries(data.state.owners))if(!/^\d{1,30}$/.test(id)||o.id!==id||!o.outfit||!['owned','pending'].includes(o.status))throw Error('Некорректный владелец в копии');
    const folder=path.join(root,'data/backups');fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,(settings.channel.login||'unconfigured')+'-before-restore-'+Date.now()+'.json'),JSON.stringify(store.state,null,2));
    store.state=data.state;store.commit();reload();return json(res,{ok:true});
   }
   if(p==='/api/shutdown'){json(res,{ok:true});setImmediate(()=>onStop());return;}
   res.writeHead(404);res.end();
  }catch(e){if(!res.headersSent)json(res,{error:String(e.message).slice(0,400)},400);else res.end();}
 });
 reload();
 if(watch){watcher=setInterval(()=>{try{if(fs.statSync(settingsFile).mtimeMs!==knownMtime)reload();}catch(e){error='Ошибка settings.json: '+e.message;bridge?.close();bridge=null;bridgeState={};store?.status(false,error,false);publish();}},1500);watcher.unref();}
 return {server,snapshot,settings:()=>settings,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(actualPort,'127.0.0.1',()=>{actualPort=server.address().port;resolve();});}),close:()=>new Promise(resolve=>{stopped=true;clearInterval(watcher);bridge?.close();for(const c of clients)c.res.end();server.close(resolve);}),instance};
}
if(require.main===module){let service;const stop=async()=>{process.send?.({type:'stop'});await service.close();process.exit(0);};try{service=createService({onStop:stop});service.listen().then(()=>{fs.mkdirSync(path.join(__dirname,'data'),{recursive:true});fs.writeFileSync(path.join(__dirname,'data/run.json'),JSON.stringify({port:service.server.address().port,pid:process.pid,instance:service.instance}));console.log('StreamPets '+VERSION+' · http://127.0.0.1:'+service.server.address().port+'/');process.send?.({type:'ready',port:service.server.address().port});}).catch(e=>{console.error(e.code==='EADDRINUSE'?'Порт занят. Открой config/settings.json и выбери свободный server.port.':e.message);process.exitCode=1;service.close();});for(const signal of ['SIGINT','SIGTERM'])process.on(signal,stop);}catch(e){console.error('StreamPets: '+e.message);process.exitCode=1;}}
module.exports={createService,VERSION};
