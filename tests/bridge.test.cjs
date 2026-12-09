'use strict';
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {connect}=require('../lib/bridge.cjs'),{PetStore}=require('../lib/store.cjs'),{wait}=require('./helpers.cjs');
module.exports=async()=>{
 const sent=[],rewardId=randomUUID(),actionId=randomUUID();let ws,ack=true,authenticate=false,missingAction=false,missingHandler=false;
 class Socket{
  constructor(){ws=this;this.readyState=1;queueMicrotask(()=>this.emit({request:'Hello',...(authenticate?{authentication:{salt:'fixture-salt',challenge:'fixture-challenge'}}:{})}));}
  emit(data){this.onmessage?.({data:JSON.stringify(data)});}
  send(raw){const m=JSON.parse(raw);sent.push(m);queueMicrotask(()=>{
   if(m.request==='GetBroadcaster')this.emit({id:m.id,status:'ok',platforms:{twitch:{broadcastUser:'test_channel',broadcastUserId:'9999'}}});
   if(m.request==='Authenticate')this.emit({id:m.id,status:'ok'});
   if(m.request==='GetEvents')this.emit({id:m.id,events:{Twitch:['RewardRedemption','RewardRedemptionUpdated','ChatMessage','StreamOnline','StreamOffline']}});
   if(m.request==='GetInfo')this.emit({id:m.id,status:'ok',info:{version:'fixture'}});
   if(m.request==='Subscribe')this.emit({id:m.id,status:'ok'});
   if(m.request==='GetActions')this.emit({id:m.id,actions:missingAction?[]:[{enabled:true,id:actionId,name:'Питомцы — обработчик'}]});
   if(m.request==='DoAction'){this.emit({id:m.id,status:'ok'});const a=m.args;if(a.petsOperation==='sync'&&!missingHandler)this.emit({event:{source:'General',type:'Custom'},data:'pets-sync|'+JSON.stringify({channel:'test_channel',rewards:[{id:rewardId,title:'Купить питомца',cost:5000}]})});else if(ack&&['fulfill','cancel'].includes(a.petsOperation))this.emit({data:{data:'pets-resolution|'+a.petsOperation+'|'+a.redemptionId+'|ok'}});else if(a.petsOperation==='chat')this.emit({data:'pets-chat|'+a.petsNoticeId+'|ok'});}
  });}
  close(){this.readyState=3;this.onclose?.();}
 }
 const settings={channel:{login:'test_channel',id:''},streamerbot:{url:'ws://127.0.0.1:8080/',password:'',actionName:'Питомцы — обработчик',actionId:''},chat:{enabled:true},session:{profileSync:false}},store=new PetStore({config:{channel:'test_channel',rewardId,rewardTitle:'Купить питомца',rewardCost:5000}});
 let bridge=connect(store,{settings,WebSocketClass:Socket,fetchImpl:null});try{
  await wait(30);assert.equal(store.actionsReady,true);assert.equal(bridge.status().handler,true);assert.equal(store.config.broadcasterId,'9999');
  const purchase={id:randomUUID(),reward:{id:rewardId,title:'Купить питомца',cost:5000},user_id:'1001',user_login:'viewer',user_name:'Viewer',status:'UNFULFILLED'};
  ack=false;ws.emit({event:{source:'Twitch',type:'RewardRedemption'},data:purchase});await wait(20);assert.equal(store.state.owners['1001'].status,'pending','DoAction OK is not a Twitch confirmation');
  ws.emit({data:'pets-resolution|fulfill|'+purchase.id+'|ok'});assert.equal(store.state.owners['1001'].status,'owned');
  ack=true;const duplicate={...purchase,id:randomUUID()};ws.emit({event:{source:'Twitch',type:'RewardRedemption'},data:duplicate});await wait(30);assert.equal(store.state.redemptions[duplicate.id].result,'cancel');assert(sent.some(m=>m.args?.petsOperation==='cancel'));
  const total=Object.keys(store.state.redemptions).length;bridge.close();ws.emit({event:{source:'Twitch',type:'RewardRedemption'},data:{...purchase,id:randomUUID()}});assert.equal(Object.keys(store.state.redemptions).length,total,'closed bridge processed a late packet');
 }finally{bridge.close();}
 const wrong=new PetStore({config:{channel:'different'}});bridge=connect(wrong,{settings:{...settings,channel:{login:'different'}},WebSocketClass:Socket,fetchImpl:null});try{await wait(30);assert.equal(wrong.connected,false);assert.match(wrong.error,/другой канал/);assert.equal(bridge.status().handler,false);}finally{bridge.close();}
 authenticate=true;const authStore=new PetStore({config:{channel:'test_channel'}});bridge=connect(authStore,{settings:{...settings,streamerbot:{...settings.streamerbot,password:'fixture-password'}},WebSocketClass:Socket,fetchImpl:null});try{await wait(30);assert.equal(authStore.actionsReady,true);assert(sent.some(m=>m.request==='Authenticate'&&typeof m.authentication==='string'));}finally{bridge.close();}
 authenticate=false;missingAction=true;const noAction=new PetStore({config:{channel:'test_channel'}});bridge=connect(noAction,{settings,WebSocketClass:Socket,fetchImpl:null});try{await wait(30);assert.equal(noAction.actionsReady,false);assert.equal(bridge.status().action,false);}finally{bridge.close();}
 missingAction=false;missingHandler=true;const noHandler=new PetStore({config:{channel:'test_channel'}});bridge=connect(noHandler,{settings,WebSocketClass:Socket,fetchImpl:null});try{await wait(30);assert.equal(noHandler.actionsReady,false);assert.equal(bridge.status().action,true);assert.equal(bridge.status().handler,false);}finally{bridge.close();}
};
