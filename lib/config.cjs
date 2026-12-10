'use strict';
const fs=require('node:fs'),path=require('node:path');
const slots=['head','body','accessory'],keys=['purchase','rename','inspect',...slots];
const guid=s=>!s||/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
function read(file){return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
function validate(c,root){
 if(!c||c.version!==1)throw Error('Нужен settings.json версии 1');
 if(!Number.isInteger(c.server?.port)||c.server.port<1024||c.server.port>65535)throw Error('Порт должен быть от 1024 до 65535');
 if(typeof c.channel?.login!=='string'||c.channel.login&&!/^[a-z0-9_]{1,25}$/.test(c.channel.login))throw Error('Впиши Twitch-логин маленькими латинскими буквами, без ссылки и @');
 if(c.channel.id&&!/^\d{1,30}$/.test(c.channel.id))throw Error('Twitch ID должен состоять из цифр');
 let url;try{url=new URL(c.streamerbot?.url);}catch{throw Error('Некорректный WebSocket URL Streamer.bot');}
 if(!['ws:','wss:'].includes(url.protocol)||url.username||url.password)throw Error('Используй ws:// или wss://, а пароль впиши в отдельное поле');
 if(typeof c.streamerbot.password!=='string'||!guid(c.streamerbot.actionId))throw Error('Некорректный пароль или ID действия');
 if(!c.streamerbot.actionName?.trim())throw Error('Нужно имя обработчика Streamer.bot');
 const ids=new Set(),titles=new Set();
 for(const key of keys){const r=c.rewards?.[key];if(!r||typeof r.enabled!=='boolean'||!guid(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>45||!Number.isInteger(r.cost)||r.cost<1||r.cost>1000000000)throw Error('Проверь награду '+key+': название, цену и ID');if(!r.enabled)continue;if(r.id&&ids.has(r.id)||titles.has(r.title.toLowerCase()))throw Error('Названия и ID включённых наград должны отличаться');if(r.id)ids.add(r.id);titles.add(r.title.toLowerCase());}
 if(!/^[a-z0-9_-]{1,40}$/.test(c.appearance?.theme||''))throw Error('Некорректное имя папки оформления');
 if(!fs.existsSync(path.join(root,'themes',c.appearance.theme,'theme.json')))throw Error('Не найден theme.json выбранного оформления');
 for(const [key,low,high]of [['petSize',32,400],['nameSize',10,40],['summonSize',64,600],['soundVolume',0,1]])if(!Number.isFinite(c.appearance[key])||c.appearance[key]<low||c.appearance[key]>high)throw Error('Недопустимое значение appearance.'+key);
 if(!['pixelated','auto'].includes(c.appearance.imageRendering))throw Error('imageRendering: pixelated или auto');
 for(const [key,low,high]of [['gravity',100,5000],['floorMargin',0,300]])if(!Number.isFinite(c.behavior?.[key])||c.behavior[key]<low||c.behavior[key]>high)throw Error('Недопустимое значение behavior.'+key);
 for(const key of ['faceMovement','invertFacing','swimMotion']){if(c.behavior[key]===undefined)c.behavior[key]=false;if(typeof c.behavior[key]!=='boolean')throw Error('Переключатель behavior.'+key+' должен быть true или false');}
 if(c.behavior.emotionEffects===undefined)c.behavior.emotionEffects={};
 if(!c.behavior.emotionEffects||typeof c.behavior.emotionEffects!=='object'||Array.isArray(c.behavior.emotionEffects))throw Error('Проверь список мультяшных эффектов');
 for(const kind of ["drop","star","heart","puff","alarm","burst","anger","question","sleep","leaf","streak"]){if(c.behavior.emotionEffects[kind]===undefined)c.behavior.emotionEffects[kind]=true;if(typeof c.behavior.emotionEffects[kind]!=='boolean')throw Error('Эффект '+kind+' должен быть true или false');}
 for(const value of [c.channel.excludeBroadcaster,c.behavior.social,c.behavior.emotions,c.chat?.enabled,c.session?.profileSync])if(typeof value!=='boolean')throw Error('Переключатели должны быть true или false');
 if(typeof c.chat.prefix!=='string'||c.chat.prefix.length>60)throw Error('Префикс чата: не более 60 символов');
 if(c.behavior.platforms!==undefined&&(!Array.isArray(c.behavior.platforms)||c.behavior.platforms.length>50||c.behavior.platforms.some(p=>!p||typeof p.id!=='string'||!p.id||!['x','y','width'].every(k=>Number.isFinite(p[k]))||p.width<20)))throw Error('Проверь behavior.platforms: id, x, y, width');
 return c;
}
function save(root,c){validate(c,root);const file=path.join(root,'config/settings.json');fs.copyFileSync(file,file+'.bak');fs.writeFileSync(file+'.tmp',JSON.stringify(c,null,2)+'\n');fs.renameSync(file+'.tmp',file);}
function storeConfig(root,c){const r=c.rewards;return {channel:c.channel.login,broadcasterId:c.channel.id,excludeBroadcaster:c.channel.excludeBroadcaster,rewardId:r.purchase.id,rewardTitle:r.purchase.title,rewardCost:r.purchase.cost,nameRewardId:r.rename.id,nameRewardTitle:r.rename.title,nameRewardCost:r.rename.cost,inspectRewardId:r.inspect.id,inspectRewardTitle:r.inspect.title,inspectRewardCost:r.inspect.cost,lootRewards:Object.fromEntries(slots.map(s=>[s,{...r[s]}])),enabledRewards:Object.fromEntries(keys.map(k=>[k,c.rewards[k].enabled])),noticePrefix:c.chat.prefix,messages:read(path.join(root,'config/messages.ru.json'))};}
module.exports={read,validate,save,storeConfig,keys,slots};
