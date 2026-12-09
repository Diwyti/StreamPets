(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepInspect=factory();})(globalThis,()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>{t=clamp(t,0,1);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;},arrival=1.6,hold=6,shrink=.95,total=arrival+hold+shrink;
 const spring=(value,velocity,target,dt)=>{const w=18,d=value-target,decay=Math.exp(-w*dt),term=(velocity+w*d)*dt;return [target+(d+term)*decay,(velocity-w*term)*decay];};
 class Stage{
  constructor(world,{now=Date.now,random=Math.random,storage=null,onStart=()=>{},canUse=()=>true,reducedMotion=false}={}){Object.assign(this,{world,now,random,storage,onStart,canUse,reducedMotion,offset:0});this.pending=new Map();this.active=new Map();this.memo=new Map(Object.entries(this.read()));this.completed=0;this.launched=0;}
  read(){try{const value=JSON.parse(this.storage?.getItem('dw-sheep-inspections-v1')||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}}
  remember(id,patch){const persisted=this.read(),previous=this.memo.get(id)||persisted[id]||{},value={...previous,...patch};this.memo.set(id,value);for(const [key,item]of Object.entries(persisted))if(!this.memo.has(key)||item.done&&!this.memo.get(key).done)this.memo.set(key,item);const entries=[...this.memo].filter(([,v])=>this.now()-(v.at||0)<1200000).sort((a,b)=>a[1].at-b[1].at).slice(-256);this.memo=new Map(entries);try{this.storage?.setItem('dw-sheep-inspections-v1',JSON.stringify(Object.fromEntries(entries)));}catch{}}
  update(records=[],serverNow=this.now()){this.offset=serverNow-this.now();this.pending=new Map(records.filter(r=>r&&typeof r.id==='string'&&typeof r.userId==='string'&&r.expiresAt>this.now()+this.offset).map(r=>[r.id,r]));}
  begin(record,body){this.onStart(body.id);const saved=this.memo.get(record.id),at=Number.isFinite(saved?.at)?saved.at:this.now(),entry={id:record.id,userId:body.id,at,resumed:this.now()-at>arrival*1000,from:{x:body.x,y:body.y,angle:((body.angle+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI},x:body.x,y:body.y,vx:0,vy:0,phase:'arriving'};
   this.active.set(record.id,entry);this.remember(record.id,{at,done:false});body.mode='inspection';body.support=null;body.vx=body.vy=body.omega=0;body.inspectionId=record.id;return entry;
  }
  targets(){const items=[...this.active.values()],n=items.length,w=this.world.width,h=this.world.height,areaW=Math.min(w-100,Math.max(480,n*390)),areaH=Math.min(h-140,650),gap=26;let best=null;
   for(let columns=1;columns<=n;columns++){const rows=Math.ceil(n/columns),cw=(areaW-gap*(columns-1))/columns,ch=(areaH-gap*(rows-1))/rows;let score=Infinity;for(const item of items){const b=this.world.bodies.get(item.userId),ratio=Math.max(1,b?.headRatio||1);score=Math.min(score,3.4,(cw-30)/106,(ch-55)/(106*ratio));}if(!best||score>best.score)best={columns,rows,cw,ch,score};}
   if(!best)return;const {columns,rows,cw,ch}=best;for(let i=0;i<n;i++){const row=Math.floor(i/columns),count=Math.min(columns,n-row*columns),span=count*cw+(count-1)*gap,body=this.world.bodies.get(items[i].userId),ratio=Math.max(1,body?.headRatio||1),scale=Math.max(.05,Math.min(3.4,(cw-30)/106,(ch-55)/(106*ratio)));items[i].target={x:(w-span)/2+cw/2+i%columns*(cw+gap),y:(h-(rows*ch+(rows-1)*gap))/2+ch/2+row*(ch+gap)+(ratio-1)*106*scale/2,scale};}
  }
  finish(entry,{throwUp=false}={}){const b=this.world.bodies.get(entry.userId);if(b?.inspectionId===entry.id){delete b.inspectionId;delete b.inspectionPhase;b.inspectionScale=1;if(b.mode==='inspection'){this.world.fall(b);if(throwUp){const sign=this.random()<.5?-1:1;b.vx=sign*(this.reducedMotion?120:330+this.random()*340);b.vy=-(this.reducedMotion?350:720+this.random()*240);b.omega=this.reducedMotion?0:sign*(3+this.random()*4);this.launched++;}else{b.vx=b.vy=b.omega=0;}}}this.remember(entry.id,{done:true});this.active.delete(entry.id);this.pending.delete(entry.id);this.completed++;}
  cancelFor(id){for(const entry of [...this.active.values()])if(entry.userId===id)this.finish(entry);}
  remove(id){this.cancelFor(id);for(const [key,record]of this.pending)if(record.userId===id){this.remember(key,{at:this.now(),done:true});this.pending.delete(key);}}
  step(dt){dt=clamp(dt,0,.05);const occupied=new Set([...this.active.values()].map(e=>e.userId));
   for(const [id,record]of this.pending){if(this.memo.get(id)?.done){this.pending.delete(id);continue;}if(this.active.has(id)||occupied.has(record.userId))continue;const body=this.world.bodies.get(record.userId);if(!body||body.mode==='dragging'||!this.canUse(body))continue;if(record.expiresAt<this.now()+this.offset){this.pending.delete(id);continue;}this.begin(record,body);occupied.add(record.userId);}
   this.targets();
   for(const entry of [...this.active.values()]){const b=this.world.bodies.get(entry.userId);if(!b||b.mode!=='inspection'){this.finish(entry);continue;}const age=Math.max(0,(this.now()-entry.at)/1000);if(age>=total){this.finish(entry,{throwUp:true});continue;}const t=entry.target;let scale,x,y,angle;
    if(age<arrival){entry.phase='arriving';const e=ease(age/arrival);x=entry.from.x+(t.x-entry.from.x)*e;y=entry.from.y+(t.y-entry.from.y)*e;scale=1+(t.scale-1)*e;angle=entry.from.angle*(1-e);}
    else if(age<arrival+hold){entry.phase='holding';const a=this.reducedMotion?0:1;x=t.x+Math.sin(age*23)*1.4*a;y=t.y+Math.sin(age*31)*1.0*a;scale=t.scale*(1+Math.sin(age*13)*.009*a);angle=(Math.sin(age*22)*.014+Math.sin(age*35)*.006)*a;}
    else{entry.phase='shrinking';const e=ease((age-arrival-hold)/shrink);x=t.x;y=t.y-(t.y-this.world.height/2)*e;scale=t.scale+(1-t.scale)*e;angle=0;}
    [entry.x,entry.vx]=spring(entry.x,entry.vx,x,dt);[entry.y,entry.vy]=spring(entry.y,entry.vy,y,dt);if(entry.resumed){entry.x=x;entry.y=y;entry.resumed=false;}
    b.x=entry.x;b.y=entry.y;b.angle=angle;b.inspectionScale=scale;b.inspectionPhase=entry.phase;b.vx=b.vy=b.omega=0;
   }
  }
  state(){return {active:[...this.active.values()].map(e=>({id:e.id,userId:e.userId,phase:e.phase,age:(this.now()-e.at)/1000,target:e.target})),pending:this.pending.size,completed:this.completed,launched:this.launched};}
  destroy(){this.active.clear();this.pending.clear();}
 }
 return {Stage,durations:{arrival,hold,shrink,total}};
});
