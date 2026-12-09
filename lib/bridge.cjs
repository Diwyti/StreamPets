'use strict';
const crypto=require('node:crypto');
const EVENTS=['RewardRedemption','RewardRedemptionUpdated','ChatMessage','StreamOnline','StreamOffline'];
function connect(store,{settings,onStatus=()=>{},onRewards=()=>{},WebSocketClass=WebSocket,fetchImpl=fetch}={}){
 let socket,retry,timer,stopped=false,verified=false,subscribed=false,action='',handlerReady=false,authenticated=false,authFailure='',lastBroadcaster=0,serial=0,lastPacket=Date.now(),lastSync=0,notice=null,lastNotice=0,profileBusy=false,lastProfile=0,revision=0;
 const inFlight=new Map(),requests=new Map();
 const status={socket:false,channel:false,channelLogin:'',channelId:'',action:false,handler:false,version:'',error:''};
 const publish=(error='')=>{status.error=error;store.status(verified&&subscribed,error,Boolean(action&&verified&&handlerReady));store.chatStatus(Boolean(action&&verified&&handlerReady&&settings.chat.enabled));onStatus({...status});};
 const send=data=>{if(socket?.readyState===1)socket.send(JSON.stringify(data));};
 const run=(op,args={})=>{const id='pets-action-'+(++serial);send({request:'DoAction',id,action:{id:action},args:{petsOperation:op,petsChannel:settings.channel.login,...args}});return id;};
 function broadcaster(){lastBroadcaster=Date.now();send({request:'GetBroadcaster',id:'pets-broadcaster'});}
 function sync(){if(!action||!verified)return;lastSync=Date.now();run('sync');}
 function flush(){
  if(!verified||!subscribed||!action||!handlerReady)return;
  for(const id of inFlight.keys())if(store.state.redemptions[id]?.resolvedAt)inFlight.delete(id);
  for(const tx of store.pending().sort((a,b)=>Number(a.status!=='cancel')-Number(b.status!=='cancel')||a.createdAt-b.createdAt)){
   if(inFlight.size>=8)break;if(inFlight.has(tx.id)||tx.nextAt>Date.now())continue;
   store.attempted(tx.id);inFlight.set(tx.id,Date.now());requests.set(run(tx.status,{rewardId:tx.rewardId,redemptionId:tx.id}),tx.id);
  }
  if(settings.chat.enabled&&!notice&&Date.now()-lastNotice>1500){const tx=store.pendingNotices()[0];if(tx&&store.noticeAttempted(tx.id)){lastNotice=Date.now();notice={id:tx.id,at:Date.now()};notice.request=run('chat',{petsNoticeId:tx.id,petsMessage:tx.notice.message});}}
 }
 async function profile(){
  if(!verified||!settings.session.profileSync||profileBusy||!fetchImpl)return;
  profileBusy=true;lastProfile=Date.now();const rev=revision;
  try{const r=await fetchImpl('https://api.ivr.fi/v2/twitch/user?login='+encodeURIComponent(settings.channel.login),{signal:AbortSignal.timeout(4500),credentials:'omit'});if(!r.ok)return;const rows=await r.json(),u=Array.isArray(rows)?rows.find(x=>String(x.login).toLowerCase()===settings.channel.login):null;if(stopped||!u||revision!==rev)return;const started=u.stream?.createdAt||u.stream?.startedAt||u.lastBroadcast?.startedAt;if(u.stream===null){if(store.state.session.live===true)store.endStream();else if(store.state.session.live===null){store.state.session.live=false;store.commit();}}else if(started)store.beginStream(started,u.stream?.id);}catch{}finally{profileBusy=false;}
 }
 function custom(m){let d=m?.data?.data??m?.data??m;return typeof d==='string'?d:'';}
 function receive(m){
  if(stopped)return;lastPacket=Date.now();
  if(m.request==='Hello'){
   status.socket=true;
   if(m.authentication){if(!settings.streamerbot.password){authFailure='Нужен пароль WebSocket из Streamer.bot';publish(authFailure);socket.close();return;}const hash=x=>crypto.createHash('sha256').update(x).digest('base64');send({request:'Authenticate',id:'pets-auth',authentication:hash(hash(settings.streamerbot.password+m.authentication.salt)+m.authentication.challenge)});}else{authenticated=true;broadcaster();}
   return;
  }
  if(m.id==='pets-auth'){if(m.status!=='ok'){authFailure='Неверный пароль WebSocket';publish(authFailure);socket.close();}else{authenticated=true;broadcaster();}return;}
  if(m.id==='pets-broadcaster'){
   const t=m.platforms?.twitch,login=String(t?.broadcastUser||t?.broadcastUserName||'').toLowerCase(),id=String(t?.broadcastUserId||'');
   status.channelLogin=login;status.channelId=id;
   if(!login||!id){verified=false;subscribed=false;handlerReady=false;status.channel=false;publish('В Streamer.bot не подключён аккаунт Twitch');return;}
   if(login!==settings.channel.login||settings.channel.id&&settings.channel.id!==id){verified=false;subscribed=false;handlerReady=false;status.channel=status.handler=false;publish('В Streamer.bot подключён другой канал: '+login+'. Покупки не обрабатываются.');return;}
   if(verified){status.channel=true;onStatus({...status});return;}verified=true;status.channel=true;store.config.broadcasterId=id;send({request:'GetEvents',id:'pets-events'});send({request:'GetInfo',id:'pets-info'});return;
  }
  if(m.id==='pets-info'){status.version=String(m.info?.version||'');onStatus({...status});return;}
  if(m.id==='pets-events'){
   const available=m.events?.Twitch||[];
   if(!['RewardRedemption','ChatMessage'].every(e=>available.includes(e))){publish('Не доступны покупки наград или чат. Проверь подключение Twitch в Streamer.bot');return;}
   send({request:'Subscribe',id:'pets-subscribe',events:{Twitch:EVENTS.filter(e=>available.includes(e)),General:['Custom']}});return;
  }
  if(m.id==='pets-subscribe'){subscribed=m.status==='ok';if(!subscribed){publish('Не удалось подписаться на события');return;}send({request:'GetActions',id:'pets-actions'});profile();return;}
  if(m.id==='pets-actions'){
   const matches=(m.actions||[]).filter(a=>a.enabled&&(settings.streamerbot.actionId?a.id===settings.streamerbot.actionId:a.name===settings.streamerbot.actionName));
   action=matches.length===1?matches[0].id:'';status.action=Boolean(action);publish(action?'':'Создай и сохрани одно действие «'+settings.streamerbot.actionName+'»; имя должно быть уникальным');if(action){sync();flush();}return;
  }
  const txId=requests.get(m.id);if(txId){requests.delete(m.id);if(m.status!=='ok'){inFlight.delete(txId);store.failed(txId,'Streamer.bot не выполнил обработчик');}return;}
  if(notice&&notice.request===m.id&&m.status!=='ok'){store.noticeResolved(notice.id,false);notice=null;return;}
  const text=custom(m);
  if(text.startsWith('pets-resolution|')){const [,op,id,result]=text.split('|');if(store.state.redemptions[id]?.status===op){inFlight.delete(id);if(result==='ok')store.resolved(id,op);else store.failed(id,'Twitch не подтвердил операцию. Проверь: награда создана в Streamer.bot, Skip Queue выключен');flush();}return;}
  if(text.startsWith('pets-chat|')){const [,id,result]=text.split('|');if(notice?.id===id){store.noticeResolved(id,result==='ok');notice=null;}return;}
  if(text.startsWith('pets-sync|')){try{const data=JSON.parse(text.slice(10));if(data.channel===settings.channel.login){handlerReady=true;status.handler=true;publish();onRewards(data.rewards||[]);flush();}}catch{}return;}
  if(verified&&subscribed&&m.event?.source==='Twitch'){
   if(['StreamOnline','StreamOffline'].includes(m.event.type)&&store.ownEvent(m.data||{}))revision++;
   store.consume(m);flush();
  }
 }
 function open(){if(stopped)return;authenticated=false;authFailure='';try{socket=new WebSocketClass(settings.streamerbot.url);}catch{publish('Не удалось открыть WebSocket');retry=setTimeout(open,2500);return;}
  socket.onmessage=e=>{try{receive(JSON.parse(String(e.data)));}catch{publish('Ошибка события Streamer.bot; проверь журнал');}};socket.onerror=()=>{};
  socket.onclose=()=>{verified=false;subscribed=false;authenticated=false;action='';handlerReady=false;status.socket=status.channel=status.action=status.handler=false;inFlight.clear();requests.clear();if(notice){store.noticeResolved(notice.id,false);notice=null;}publish(authFailure||(stopped?'Остановлено':'Связь со Streamer.bot восстанавливается'));if(!stopped){retry=setTimeout(open,2500);retry.unref?.();}};
 }
 open();timer=setInterval(()=>{
  for(const [id,at]of inFlight)if(Date.now()-at>30000){inFlight.delete(id);store.failed(id,'Нет подтверждения; операция будет повторена');}
  if(notice&&Date.now()-notice.at>12000){store.noticeResolved(notice.id,false);notice=null;}
  if(authenticated&&Date.now()-lastBroadcaster>(verified?60000:5000))broadcaster();flush();if(verified&&Date.now()-lastSync>(handlerReady?60000:10000))sync();if(subscribed&&!action&&Date.now()-lastSync>5000){lastSync=Date.now();send({request:'GetActions',id:'pets-actions'});}
  if(Date.now()-lastPacket>20000)send({request:'GetInfo',id:'pets-ping'});if(Date.now()-lastPacket>65000)socket?.close();
  if(verified&&Date.now()-lastProfile>60000)profile();
 },1000);timer.unref?.();
 return {receive,flush,sync,close(){stopped=true;clearInterval(timer);clearTimeout(retry);if(socket){socket.onclose=null;socket.close();}},status:()=>({...status})};
}
module.exports={connect,EVENTS};
