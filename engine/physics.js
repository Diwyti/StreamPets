(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepPhysics=factory();})(globalThis,()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),tau=Math.PI*2;
 const deltaAngle=(from,to)=>((to-from+Math.PI)%tau+tau)%tau-Math.PI;
 class World{
  constructor({width=1920,height=1080,gravity=1800,floorMargin=16,motion=true,onImpact=()=>{}}={}){Object.assign(this,{width,height,gravity,floorMargin,motion,onImpact,time:0});this.bodies=new Map();this.platforms=new Map();}
  get floor(){return this.height-this.floorMargin;}
  add(id,{x=this.width/2,y,size=106,seed=1}={}){if(this.bodies.has(id))return this.bodies.get(id);const radius=size*.46,b={id,size,radius,seed,x:clamp(x,radius,this.width-radius),y:y??this.floor-radius,vx:0,vy:0,angle:0,omega:0,mode:y===undefined?'walking':'air',support:y===undefined?'floor':null,target:x,wait:3+seed%7,age:0,collisions:0,impactX:0,impactY:0,impactVX:0,impactVY:0,facing:1,lastImpact:-10,rest:0,getUp:0};this.bodies.set(id,b);return b;}
  remove(id){this.bodies.delete(id);}
  surface(id){return id==='floor'?{id:'floor',x:0,y:this.floor,width:this.width,vx:0,vy:0}:this.platforms.get(id);}
  setPlatforms(list=[],dt=1/60){const next=new Map();for(const s of list){if(!s||typeof s.id!=='string'||!['x','y','width'].every(k=>Number.isFinite(s[k]))||s.width<20)continue;const old=this.platforms.get(s.id),dx=old?s.x-old.x:0,dy=old?s.y-old.y:0;next.set(s.id,{id:s.id,x:s.x,y:s.y,width:s.width,previousY:old?.y??s.y,dx,dy,vx:clamp(dx/Math.max(.001,dt),-2000,2000),vy:clamp(dy/Math.max(.001,dt),-2000,2000)});}
   this.platforms=next;for(const b of this.bodies.values())if(b.support&&b.support!=='floor'&&b.mode!=='dragging'){const s=next.get(b.support);if(s){b.x+=s.dx;b.y+=s.dy;}else this.fall(b);}
  }
  resize(width,height){const dy=height-this.height;this.width=width;this.height=height;for(const b of this.bodies.values()){if(b.support==='floor')b.y+=dy;b.x=clamp(b.x,b.radius,Math.max(b.radius,width-b.radius));}}
  fall(b){delete b.selfHop;delete b.getUpDuration;b.mode='air';b.support=null;b.rest=0;b.getUp=0;b.vy=Math.max(0,b.vy);if(Math.abs(b.omega)<.2)b.omega=(b.seed%2?1:-1)*1.5;}
  jump(id,{direction=1,horizontal=240,vertical=410,spin=1.2}={}){const b=this.bodies.get(id);if(!this.motion||!b||b.mode!=='walking'||!b.support)return false;const sign=direction<0?-1:1;this.fall(b);b.selfHop=true;b.vx=sign*clamp(horizontal,80,340);b.vy=-clamp(vertical,300,510);b.omega=sign*clamp(spin,.3,2);b.impactVX-=.8;b.impactVY+=.6;return true;}
  beginDrag(id,x,y,at=this.time){const b=this.bodies.get(id);if(!b||!Number.isFinite(x)||!Number.isFinite(y))return false;delete b.selfHop;delete b.getUpDuration;b.drag={x,y,offsetX:x-b.x,offsetY:y-b.y,samples:[{x,y,t:at}],lastMove:at};b.mode='dragging';b.support=null;b.vx=b.vy=0;return true;}
  moveDrag(id,x,y,at=this.time){const b=this.bodies.get(id);if(!b?.drag||!Number.isFinite(x)||!Number.isFinite(y))return false;const d=b.drag;d.x=x;d.y=y;d.lastMove=at;d.samples.push({x,y,t:at});d.samples=d.samples.filter(s=>at-s.t<.16).slice(-12);return true;}
  endDrag(id,{cancel=false,at=this.time}={}){const b=this.bodies.get(id);if(!b?.drag)return false;const d=b.drag,first=d.samples[0],last=d.samples.at(-1),dt=Math.max(1/120,last.t-first.t);let vx=0,vy=0;if(!cancel&&at-d.lastMove<.13&&d.samples.length>1){vx=clamp((last.x-first.x)/dt,-1800,1800);vy=clamp((last.y-first.y)/dt,-1700,1700);}delete b.drag;this.fall(b);b.vx=vx;b.vy=vy;b.omega=cancel?0:clamp(vx/150+d.offsetX/b.radius*3+(b.seed%2?1.2:-1.2),-14,14);return true;}
  impact(b,axis,speed,surface=''){const power=clamp(Math.abs(speed)/1600,.08,.38);if(axis==='x'){b.impactVX-=power*15;b.impactVY+=power*10;}else{b.impactVX+=power*13;b.impactVY-=power*16;}if(this.time-b.lastImpact>.045){b.collisions++;b.lastImpact=this.time;this.onImpact({id:b.id,axis,speed:Math.abs(speed),surface});}}
  land(b,s){const speed=Math.max(0,b.vy-(s.vy||0)),selfHop=b.selfHop;delete b.selfHop;b.y=s.y-b.radius;this.impact(b,'y',speed,s.id);b.vx*=s.id==='floor'?.72:.82;b.omega*=.63;
   if(selfHop&&speed<650){b.vx*=.4;b.vy=b.omega=0;b.support=s.id;b.mode='getting-up';b.getUp=0;b.getUpAngle=b.angle;b.getUpDuration=.34;return;}
   if(speed>180){b.vy=(s.vy||0)-speed*(s.id==='floor'?.44:.36);b.omega+=clamp(b.vx/210,-2,2);return;}
   if(Math.abs(b.vx)>70){b.vx*=.58;b.omega*=.55;b.vy=-35;return;}
   b.vx=b.vy=b.omega=0;b.support=s.id;b.mode='lying';b.rest=1.1+(b.seed%6)*.1;b.lyingTarget=b.angle+deltaAngle(b.angle,(b.seed%2?-1:1)*Math.PI/2);
  }
  held(b,dt){const d=b.drag,tx=clamp(d.x-d.offsetX,b.radius,this.width-b.radius),ty=clamp(d.y-d.offsetY,b.radius,this.floor-b.radius);const follow=(value,v,target)=>{const w=32,dist=value-target,decay=Math.exp(-w*dt),term=(v+w*dist)*dt;return [target+(dist+term)*decay,(v-w*term)*decay];};[b.x,b.vx]=follow(b.x,b.vx,tx);[b.y,b.vy]=follow(b.y,b.vy,ty);const angle=clamp(b.vx/1600+d.offsetX/b.size*.5,-.6,.6);b.angle+=deltaAngle(b.angle,angle)*Math.min(1,dt*9);if((tx===b.radius||tx===this.width-b.radius)&&Math.abs(b.vx)>160)this.impact(b,'x',b.vx);if((ty===b.radius||ty===this.floor-b.radius)&&Math.abs(b.vy)>160)this.impact(b,'y',b.vy);}
  supported(b,dt){const s=this.surface(b.support);if(!s||b.x<s.x+2||b.x>s.x+s.width-2||s.y<b.radius*2+2){this.fall(b);return;}
   b.y=s.y-b.radius;b.vy=0;
   if(b.mode==='lying'){b.angle+=deltaAngle(b.angle,b.lyingTarget)*Math.min(1,dt*12);b.rest-=dt;if(b.rest<=0){b.mode='getting-up';b.getUp=0;b.getUpAngle=b.angle;}return;}
   if(b.mode==='getting-up'){if(b.getUpDuration){b.x+=b.vx*dt;b.vx*=Math.exp(-12*dt);}b.getUp+=dt;const t=clamp(b.getUp/(b.getUpDuration||.7),0,1),e=1-Math.pow(1-t,3);b.angle=b.getUpAngle+deltaAngle(b.getUpAngle,0)*e;if(t===1){delete b.getUpDuration;b.mode='walking';b.angle=0;b.wait=.4;b.target=b.x;}return;}
   b.angle=0;b.wait-=dt;const left=Math.max(b.radius+4,s.x+Math.min(b.radius*.6,s.width*.2)),right=Math.min(this.width-b.radius-4,s.x+s.width-Math.min(b.radius*.6,s.width*.2));
   const intent=b.social?.move;
   if(intent){b.target=intent.target;b.wait=Math.max(b.wait,.5);}else if(b.wait<=0){b.target=left+Math.random()*Math.max(0,right-left);b.wait=4+Math.random()*9;}
   b.target=clamp(b.target,Math.min(left,right),Math.max(left,right));const dx=b.target-b.x,speed=intent?clamp(Number(intent.speed)||0,0,220):16+b.seed%12,desired=this.motion&&Math.abs(dx)>2?Math.sign(dx)*Math.min(speed,Math.abs(dx)*5):0;b.vx+=(desired-b.vx)*Math.min(1,dt*5);b.x+=b.vx*dt;
  }
  airborne(b,dt){const before=b.y+b.radius;b.vy=Math.min(1800,b.vy+this.gravity*dt);b.vx*=Math.exp(-.16*dt);b.x+=b.vx*dt;b.y+=b.vy*dt;b.angle+=b.omega*dt;b.omega*=Math.exp(-.17*dt);
   if(b.x<b.radius&&b.vx<0){b.x=b.radius;this.impact(b,'x',b.vx);b.vx=-b.vx*.76;b.omega=-b.omega*.6+1.6;}
   if(b.x>this.width-b.radius&&b.vx>0){b.x=this.width-b.radius;this.impact(b,'x',b.vx);b.vx=-b.vx*.76;b.omega=-b.omega*.6-1.6;}
   if(b.y<b.radius){b.y=b.radius;this.impact(b,'y',b.vy);b.vy=Math.max(100,Math.abs(b.vy)*.55);b.omega*=.8;}
   let surface=null;for(const s of this.platforms.values()){if(b.x<s.x+2||b.x>s.x+s.width-2||b.vy-(s.vy||0)<-5)continue;if(before<=s.previousY+5&&b.y+b.radius>=s.y&&(!surface||s.y<surface.y))surface=s;}
   if(surface)this.land(b,surface);else if(b.y+b.radius>=this.floor&&b.vy>=0)this.land(b,this.surface('floor'));
  }
  pair(a,b,dt){if(a.mode==='inspection'||b.mode==='inspection')return;const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy),limit=a.radius+b.radius-6;if(distance>=limit||distance<.001)return;
   if(a.mode==='walking'&&b.mode==='walking'&&a.support===b.support){const push=(limit-distance)*Math.min(.2,dt*4);a.x-=push;b.x+=push;return;}
   const nx=dx/distance,ny=dy/distance,ia=a.mode==='dragging'?0:1,ib=b.mode==='dragging'?0:1,sum=ia+ib;if(!sum)return;const correction=(limit-distance)*.24;a.x-=nx*correction*ia/sum;a.y-=ny*correction*ia/sum;b.x+=nx*correction*ib/sum;b.y+=ny*correction*ib/sum;const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(v>=0)return;const impulse=-v*1.45/sum;a.vx-=impulse*nx*ia;a.vy-=impulse*ny*ia;b.vx+=impulse*nx*ib;b.vy+=impulse*ny*ib;
   if(impulse>100){for(const p of [a,b])if(p.mode!=='dragging'){if(p.mode!=='air')this.fall(p);p.omega+=clamp((p===a?-1:1)*impulse/150,-3,3);this.impact(p,Math.abs(nx)>Math.abs(ny)?'x':'y',impulse);}}
  }
  step(dt=1/60){dt=clamp(dt,0,.1);const steps=Math.max(1,Math.ceil(dt*120));for(let i=0;i<steps;i++)this.substep(dt/steps);}
  substep(dt){this.time+=dt;const bodies=[...this.bodies.values()];for(const b of bodies){b.age+=dt;b.impactVX+=(-b.impactX*220-b.impactVX*12)*dt;b.impactVY+=(-b.impactY*220-b.impactVY*12)*dt;b.impactX=clamp(b.impactX+b.impactVX*dt,-.35,.35);b.impactY=clamp(b.impactY+b.impactVY*dt,-.4,.35);if(b.mode==='inspection'){b.vx=b.vy=0;}else if(b.mode==='dragging')this.held(b,dt);else if(b.mode==='air')this.airborne(b,dt);else this.supported(b,dt);b.x=clamp(b.x,b.radius,Math.max(b.radius,this.width-b.radius));}
   const sorted=bodies.sort((a,b)=>a.x-b.x);for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){if(sorted[j].x-sorted[i].x>sorted[i].radius+sorted[j].radius)break;this.pair(sorted[i],sorted[j],dt);}
   for(const b of bodies){if(['walking','air','dragging'].includes(b.mode)&&Math.abs(b.vx)>2)b.facing=Math.sign(b.vx);b.x=clamp(b.x,b.radius,Math.max(b.radius,this.width-b.radius));if(b.mode!=='dragging'){b.vx=clamp(b.vx,-2000,2000);b.vy=clamp(b.vy,-1800,1800);b.omega=clamp(b.omega,-16,16);}}
  }
 }
 return {World};
});
