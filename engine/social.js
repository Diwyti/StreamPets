(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepSocial=factory();})(globalThis,()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),pairs=['duel','chase','friend','rest'],solos=['curious','graze','nap','hop'];
 class Director{
  constructor(world,{random=Math.random,canUse=()=>true,onEvent=()=>{},enabled=true}={}){
   Object.assign(this,{world,random,canUse,onEvent,enabled,time:0,serial:0,nextPair:8+random()*6,nextSolo:13+random()*8,nextHop:7+random()*7});
   this.scenes=new Map();this.busy=new Map();this.cooldown=new Map();this.hopCooldown=new Map();this.pairCooldown=new Map();this.history=[];this.totals={};
  }
  event(type,s){const value={type,kind:s.kind,phase:s.phase,actors:[...s.actors],at:this.time};this.totals[type]=(this.totals[type]||0)+1;this.history.push(value);if(this.history.length>24)this.history.shift();this.onEvent(value);}
  bounds(b){const surface=this.world.surface(b.support);return surface?{left:Math.max(b.radius+8,surface.x+b.radius+8),right:Math.min(this.world.width-b.radius-8,surface.x+surface.width-b.radius-8)}:null;}
  ready(b,force=false){return Boolean(b&&b.mode==='walking'&&b.support&&this.canUse(b)&&!this.busy.has(b.id)&&(force||b.age>3&&this.time>=(this.cooldown.get(b.id)||0)));}
  pairKey(ids){return [...ids].sort().join('|');}
  start(kind,ids,{force=false}={}){
   if(!this.enabled||!this.world.motion||![...pairs,...solos].includes(kind))return false;
   const bodies=ids.map(id=>this.world.bodies.get(id));if(bodies.length!==(pairs.includes(kind)?2:1)||new Set(ids).size!==ids.length||!bodies.every(b=>this.ready(b,force)))return false;
   if(kind==='hop'&&!force&&this.time<(this.hopCooldown.get(ids[0])||0))return false;
   if(bodies.length===2&&(bodies[0].support!==bodies[1].support||!force&&this.time<(this.pairCooldown.get(this.pairKey(ids))||0)))return false;
   const bounds=this.bounds(bodies[0]);if(!bounds||bounds.right-bounds.left<(bodies.length===2?bodies[0].size*1.7:8))return false;
   const scene={id:'social-'+(++this.serial),kind,actors:[...ids],support:bodies[0].support,age:0,phase:pairs.includes(kind)?'approach':'idle',phaseAge:0,leader:1,direction:Math.sign((bodies[1]?.x||0)-bodies[0].x)||1};
   this.scenes.set(scene.id,scene);for(const b of bodies)this.busy.set(b.id,scene.id);this.event('started',scene);return scene.id;
  }
  phase(s,phase){s.phase=phase;s.phaseAge=0;this.event('phase',s);}
  pose(s,b,mood,goal=b.x,speed=0,pose={}){const bounds=this.bounds(b);b.social={id:s.id,kind:s.kind,phase:s.phase,mood,move:{target:bounds?clamp(goal,bounds.left,bounds.right):b.x,speed},pose};}
  finish(s,reason='finished'){
   for(const id of s.actors){const b=this.world.bodies.get(id);if(b?.social?.id===s.id){delete b.social;if(b.mode==='walking'){b.target=b.x;b.wait=2+this.random()*3;}}
    this.busy.delete(id);this.cooldown.set(id,this.time+(s.kind==='hop'?3+this.random()*3:30+this.random()*25));if(s.kind==='hop')this.hopCooldown.set(id,this.time+24+this.random()*24);}
   if(s.actors.length===2)this.pairCooldown.set(this.pairKey(s.actors),this.time+80);
   this.scenes.delete(s.id);this.event(reason,s);
  }
  cancelFor(id){const scene=this.scenes.get(this.busy.get(id));if(scene)this.finish(scene,'interrupted');}
  remove(id){this.cancelFor(id);this.cooldown.delete(id);this.hopCooldown.delete(id);for(const key of this.pairCooldown.keys())if(key.split('|').includes(id))this.pairCooldown.delete(key);}
  approach(s,a,b){
   const direction=Math.sign(b.x-a.x)||s.direction,gap=a.radius+b.radius+12,middle=(a.x+b.x)/2;
   this.pose(s,a,s.kind==='duel'?'curious':'friendly',middle-direction*gap/2,55,{tilt:direction*.025});
   this.pose(s,b,s.kind==='duel'?'curious':'friendly',middle+direction*gap/2,55,{tilt:-direction*.025});
   if(Math.abs(b.x-a.x)<=gap+28||s.phaseAge>4)this.phase(s,s.kind==='duel'?'challenge':s.kind==='chase'?'play':s.kind==='rest'?'sleep':'together');
  }
  duel(s,a,b){const direction=Math.sign(b.x-a.x)||s.direction;
   if(s.phase==='challenge'){
    for(const [body,sign]of [[a,direction],[b,-direction]])this.pose(s,body,'angry',body.x,0,{tilt:sign*.13,bob:-Math.abs(Math.sin(s.phaseAge*12))*2,sx:.035,sy:-.035});
    if(s.phaseAge>1.1)this.phase(s,'charge');
   }else if(s.phase==='charge'){
    this.pose(s,a,'angry',b.x,185,{tilt:direction*.17,bob:-2});this.pose(s,b,'angry',a.x,185,{tilt:-direction*.17,bob:-2});
    if(Math.abs(b.x-a.x)<=a.radius+b.radius+12){
     for(const [body,sign]of [[a,-direction],[b,direction]]){this.world.fall(body);body.vx=sign*(180+this.random()*55);body.vy=-190-this.random()*45;body.omega=sign*2.5;this.world.impact(body,'x',430,'pet-social');}
     this.phase(s,'recover');this.event('bonk',s);
    }else if(s.phaseAge>2)this.finish(s,'interrupted');
   }else if(s.phase==='recover'){
    for(const body of [a,b])this.pose(s,body,'proud');
    if([a,b].every(body=>body.mode==='walking'))this.phase(s,'peace');else if(s.phaseAge>9)this.finish(s);
   }else if(s.phase==='peace'){
    for(const body of [a,b])this.pose(s,body,'friendly',body.x,0,{tilt:Math.sin(s.phaseAge*3)*.035});if(s.phaseAge>2.4)this.finish(s);
   }
  }
  chase(s,a,b){
   if(s.phase==='play'){
    const bodies=[a,b],leader=bodies[s.leader],follower=bodies[1-s.leader],bounds=this.bounds(leader);
    if(s.direction>0&&leader.x>bounds.right-18||s.direction<0&&leader.x<bounds.left+18){s.direction*=-1;s.leader=1-s.leader;this.event('turn',s);}
    const runner=bodies[s.leader],chaser=bodies[1-s.leader],edge=s.direction>0?bounds.right:bounds.left;
    this.pose(s,runner,'playful',edge,91,{tilt:-s.direction*.055});this.pose(s,chaser,'angry',runner.x-s.direction*(a.radius+b.radius+8),108,{tilt:s.direction*.08});
    if(s.phaseAge>7)this.phase(s,'pause');
   }else{for(const body of [a,b])this.pose(s,body,'friendly',body.x,0,{bob:-Math.abs(Math.sin(s.phaseAge*4))*3});if(s.phaseAge>2)this.finish(s);}
  }
  quiet(s,a,b){
   if(s.phase==='sleep'){const breath=Math.sin(s.phaseAge*2);for(const [body,sign]of [[a,-1],[b,1]])this.pose(s,body,'sleepy',body.x,0,{tilt:sign*.10,bob:3,sx:.025+breath*.012,sy:-.05-breath*.012});if(s.phaseAge>6)this.phase(s,'wake');}
   else if(s.phase==='wake'){for(const body of [a,b])this.pose(s,body,'proud');if(s.phaseAge>1)this.finish(s);}
   else{const wave=Math.sin(s.phaseAge*4);this.pose(s,a,'friendly',a.x,0,{tilt:.05,bob:-Math.max(0,wave)*4});this.pose(s,b,'friendly',b.x,0,{tilt:-.05,bob:-Math.max(0,-wave)*4});if(s.phaseAge>3.6)this.finish(s);}
  }
  hop(s,b){
   if(s.phase==='idle'){this.pose(s,b,'proud',b.x,0,{bob:4,sx:.08,sy:-.09});if(s.phaseAge>.25){const left=b.x-b.radius-8,right=this.world.width-b.radius-b.x-8,room=this.bounds(b);let direction=this.random()<.5?-1:1;if(direction<0&&left<160||direction>0&&right<160)direction=left>right?-1:1;
     if(room&&b.support!=='floor'&&room.right-room.left>180){const platformLeft=b.x-room.left,platformRight=room.right-b.x;if(direction<0&&platformLeft<110&&platformRight>platformLeft||direction>0&&platformRight<110&&platformLeft>platformRight)direction*=-1;}
     if(!this.world.jump(b.id,{direction,horizontal:185+this.random()*125,vertical:350+this.random()*130,spin:.7+this.random()*.8})){this.finish(s,'interrupted');return;}this.phase(s,'air');this.event('jumped',s);}}
   else if(s.phase==='air'){if(b.mode==='walking'){s.support=b.support;this.phase(s,'landed');}else if(s.phaseAge>7)this.finish(s);}
   else{this.pose(s,b,'proud',b.x,0,{bob:-Math.sin(Math.min(1,s.phaseAge/.5)*Math.PI)*2});if(s.phaseAge>.55)this.finish(s);}
  }
  solo(s,b){if(s.kind==='hop'){this.hop(s,b);return;}const t=s.phaseAge,side=b.seed%2?1:-1;
   if(s.kind==='nap')this.pose(s,b,'sleepy',b.x,0,{tilt:side*.12,bob:3,sx:.025+Math.sin(t*2)*.012,sy:-.05-Math.sin(t*2)*.012});
   else if(s.kind==='graze')this.pose(s,b,'grazing',b.x,0,{tilt:side*.13,bob:5+Math.sin(t*4),sx:.035,sy:-.04});
   else this.pose(s,b,'curious',b.x,0,{tilt:Math.sin(t*2)*.09});
   if(t>(s.kind==='nap'?6:4.5))this.finish(s);
  }
  choosePair(){
   const bodies=[...this.world.bodies.values()].filter(b=>this.ready(b)),candidates=[];
   for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],b=bodies[j],distance=Math.abs(a.x-b.x);if(a.support===b.support&&distance<430&&this.time>=(this.pairCooldown.get(this.pairKey([a.id,b.id]))||0))candidates.push({a,b,score:distance+this.random()*140});}
   candidates.sort((a,b)=>a.score-b.score);const pair=candidates[0];if(!pair)return;const n=this.random(),kind=n<.4?'duel':n<.67?'chase':n<.87?'friend':'rest';this.start(kind,[pair.a.id,pair.b.id]);
  }
  step(dt){dt=clamp(dt,0,.1);this.time+=dt;
   if(!this.enabled||!this.world.motion){for(const s of [...this.scenes.values()])this.finish(s,'interrupted');this.nextPair=this.time+10;this.nextSolo=this.time+14;this.nextHop=this.time+10;return;}
   for(const s of [...this.scenes.values()]){
    const bodies=s.actors.map(id=>this.world.bodies.get(id)),recover=s.kind==='duel'&&s.phase==='recover'||s.kind==='hop'&&s.phase==='air';
    if(!bodies.every(b=>b&&this.canUse(b)&&b.mode!=='dragging'&&b.mode!=='inspection'&&(recover||b.mode==='walking'&&b.support===s.support))){this.finish(s,'interrupted');continue;}
    s.age+=dt;s.phaseAge+=dt;if(s.age>23){this.finish(s);continue;}
    if(bodies.length===1)this.solo(s,bodies[0]);else if(s.phase==='approach')this.approach(s,...bodies);else if(s.kind==='duel')this.duel(s,...bodies);else if(s.kind==='chase')this.chase(s,...bodies);else this.quiet(s,...bodies);
   }
   const maxPairs=Math.min(3,Math.max(1,Math.ceil(this.world.bodies.size/8)));
   if(this.time>=this.nextPair){this.nextPair=this.time+16+this.random()*12;if(this.scenes.size<4&&[...this.scenes.values()].filter(s=>s.actors.length===2).length<maxPairs)this.choosePair();}
   if(this.time>=this.nextSolo){this.nextSolo=this.time+11+this.random()*9;const bodies=[...this.world.bodies.values()].filter(b=>this.ready(b));if(this.scenes.size<4&&bodies.length){const b=bodies[Math.floor(this.random()*bodies.length)];this.start(solos[Math.floor(this.random()*solos.length)],[b.id]);}}
   if(this.time>=this.nextHop){this.nextHop=this.time+9+this.random()*8;const bodies=[...this.world.bodies.values()].filter(b=>this.ready(b)&&this.time>=(this.hopCooldown.get(b.id)||0));if(this.scenes.size<4&&bodies.length){const b=bodies[Math.floor(this.random()*bodies.length)];this.start('hop',[b.id]);}}
   for(const [key,until]of this.pairCooldown)if(until<this.time-30)this.pairCooldown.delete(key);
  }
  state(){return {active:[...this.scenes.values()].map(s=>({id:s.id,kind:s.kind,phase:s.phase,actors:[...s.actors],age:s.age})),totals:{...this.totals},history:[...this.history]};}
 }
 return {Director,pairs,solos};
});
