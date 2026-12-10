(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepEmotions=factory();})(globalThis,()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),tau=Math.PI*2;
 const palette={o:'#39204e',w:'#fff6e8',c:'#80e9ff',b:'#ba9cf4',y:'#ffe18a',p:'#ff9ecb',r:'#ff7e8a',g:'#a1dcb2'};
 const patterns={
  drop:['   oo  ','  occo ','  ocwco',' occwco','occccco','occcco ',' occo  ','  oo   '],
  star:['    o    ','   oyo   ',' oooyooo ','oyyywyyyo',' oyywyyo ','  oyyyo  ',' oyoyoyo ',' o  o  o '],
  heart:[' oo  oo ','oppooppo','opwppppo','oppppppo',' oppppo ','  oppo  ','   oo   '],
  puff:['   oooo    ',' ooowwboo  ','obwwwwwbbo ','obwwwwwwbo ',' obbbbbbo  ','  oooooo   '],
  alarm:[' ooo ','oywyo','oywyo','oywyo','oyyyo',' ooo ','     ',' ooo ','oywyo',' ooo '],
  burst:['      o      ',' o   oyo   o ','oyoooowooooyo',' oyyywwwyyyo ','  oywwwwwyo  ','ooywwwwwwwyoo','oywwwwwwwwwyo','ooywwwwwwwyoo','  oywwwwwyo  ',' oyyywwwyyyo ','oyoooowooooyo',' o   oyo   o ','      o      '],
  anger:[' ooo   ooo ',' orro orro ',' orro orro ','  orrorro  ','   orro   ','  orrorro  ',' orro orro ',' orro orro ',' ooo   ooo '],
  question:['  ooooo  ',' oorwroo ',' orr orro','  oo orro','    orro ','   orro  ','   ooo   ','         ','   oro   ','   ooo   '],
  sleep:[' ooooooo ',' obbbbbbo',' ooooobbo','    obbo ','   obbo  ','  obbo   ',' obboooo ',' obbbbbbo',' ooooooo '],
  leaf:['    oo  ','   oggo ','  ogwgo ',' oggggo ',' ogggo  ','  ogo   ','  oo    ']
 };
 class Effects{
  constructor({document=globalThis.document,parent=document.body,reducedMotion=false,limit=256,perPet=24,effects={}}={}){
   Object.assign(this,{document,reducedMotion,limit,perPet,effects,time:0,width:0,height:0});this.particles=[];this.pets=new Map();this.total={};this.destroyed=false;
   this.canvas=document.createElement('canvas');this.canvas.className='pet-emotions';this.canvas.setAttribute('aria-hidden','true');parent.append(this.canvas);this.ctx=this.canvas.getContext('2d');this.sprites={};
   for(const [kind,rows]of Object.entries(patterns)){const sprite=document.createElement('canvas');sprite.width=Math.max(...rows.map(r=>r.length));sprite.height=rows.length;const c=sprite.getContext('2d');for(let y=0;y<rows.length;y++)for(let x=0;x<rows[y].length;x++){const color=palette[rows[y][x]];if(color){c.fillStyle=color;c.fillRect(x,y,1,1);}}this.sprites[kind]=sprite;}
  }
  enabled(kind){return this.effects[kind]!==false;}
  resize(width,height){width=Math.max(1,Math.round(width));height=Math.max(1,Math.round(height));if(width===this.width&&height===this.height)return;this.width=width;this.height=height;this.canvas.width=width;this.canvas.height=height;this.ctx.imageSmoothingEnabled=false;}
  mood(b){if(b.mode==='inspection')return 'proud';if(b.mode==='dragging')return 'stressed';if(b.mode==='lying')return 'dizzy';if(b.mode==='getting-up')return 'recovering';if(b.mode==='air')return b.vy>260&&Math.abs(b.vx)<b.vy*1.15?'falling':'flying';if(b.social?.mood)return b.social.mood;return Math.abs(b.vx)>7?'walking':'calm';}
  socialAnchor(b){const scale=b.inspectionScale||1;return {x:b.x+(b.seed%2?1:-1)*35*Math.min(scale,2),y:b.y-(b.size/2+Math.max(0,(b.headRatio||1)-1)*b.size)*scale-48};}
  emit(b,kind,x,y,{vx=0,vy=-40,life=.65,scale=2,gravity=0,angle=0,spin=0,length=25}={}){
   if(this.destroyed||!this.enabled(kind)||this.particles.length>=this.limit||this.particles.filter(p=>p.id===b.id).length>=this.perPet)return;
   if(this.reducedMotion){vx=vy=gravity=spin=0;life=Math.min(life,.45);}
   this.particles.push({id:b.id,kind,x,y,vx,vy,life,ttl:life,scale,gravity,angle,spin,length});this.total[kind]=(this.total[kind]||0)+1;
  }
  sweat(b,count=2){for(let i=0;i<count;i++){const side=i%2?-1:1;this.emit(b,'drop',b.x+side*(b.radius+3),b.y-24-i%2*12,{vx:side*(45+i*10),vy:-80-i*12,gravity:210,life:.7,scale:1.8,angle:side*.25,spin:side*.4});}}
  enter(b,mood){if(this.reducedMotion)return;
   if(mood==='stressed'){this.sweat(b,3);for(const side of [-1,1])this.emit(b,'alarm',b.x+side*39,b.y-51,{vx:side*14,vy:-30,life:.5,scale:1.8,angle:side*.2});}
   else if(mood==='flying'){this.emit(b,'puff',b.x,b.y+20,{vy:70,life:.45,scale:2.3});}
   else if(mood==='falling'){this.sweat(b,2);this.emit(b,'alarm',b.x+43,b.y-46,{vx:20,vy:-45,life:.6,scale:1.8});}
   else if(mood==='recovering'){for(const side of [-1,1])this.emit(b,'star',b.x+side*38,b.y-25,{vx:side*24,vy:-80,gravity:60,life:.75,scale:1.7,spin:side*1.4});}
  }
  impact(b,hit){if(this.destroyed||!b||hit.speed<140)return;let state=this.pets.get(b.id);if(!state){state={mood:this.mood(b),next:this.time,nextIdle:this.time+8,impact:-10};this.pets.set(b.id,state);}if(this.time-state.impact<.14)return;state.impact=this.time;
   const horizontal=hit.axis==='x',direction=Math.sign(horizontal?b.vx:b.vy)||1,x=b.x+(horizontal?direction*b.radius:0),y=b.y+(horizontal?0:direction*b.radius),power=clamp(hit.speed/900,.25,1);
   this.emit(b,'burst',x,y,{life:.33,scale:1.3+power*.75,spin:.7});if(this.reducedMotion)return;
   const count=3+Math.round(power*3);for(let i=0;i<count;i++){const side=i%2?1:-1;this.emit(b,i%3===0?'star':'puff',x+side*i*3,y-3,{vx:horizontal?-direction*(35+i*16):side*(40+i*19),vy:-55-i*16,gravity:150,life:.45+i*.045,scale:1.2+power*.6,spin:side*2});}
   if(hit.speed>650)this.sweat(b,2);
  }
  step(bodies,dt,width,height){if(this.destroyed)return;this.resize(width,height);dt=clamp(dt,0,.05);this.time+=dt;const alive=new Set(bodies.map(b=>b.id));for(const id of this.pets.keys())if(!alive.has(id))this.remove(id);
   for(const b of bodies){let state=this.pets.get(b.id);const mood=this.mood(b);if(!state){state={mood,next:this.time,nextIdle:this.time+6+b.seed%7,impact:-10};this.pets.set(b.id,state);if(mood==='stressed'||mood==='falling')this.enter(b,mood);}
    else if(state.mood!==mood){state.mood=mood;state.next=this.time+.12;this.enter(b,mood);}
    if(this.reducedMotion)continue;
    if(this.time>=state.next){
     if(mood==='stressed'){this.sweat(b,1);state.next=this.time+.48;}
     else if(mood==='falling'||mood==='flying'){const speed=Math.hypot(b.vx,b.vy);if(speed>180){const dx=b.vx/speed,dy=b.vy/speed,side=state.side=-(state.side||1);this.emit(b,'streak',b.x-dx*45-dy*side*28,b.y-dy*45+dx*side*28,{vx:-dx*70,vy:-dy*70,life:.28,scale:1,angle:Math.atan2(dy,dx),length:clamp(speed*.035,18,48)});}if(mood==='falling'&&this.time>=(state.nextSweat||0)){this.sweat(b,1);state.nextSweat=this.time+.55;}state.next=this.time+.09;}
     else if(['angry','friendly','sleepy','curious','grazing','proud','playful'].includes(mood)){
      const a=this.socialAnchor(b),kind={angry:'anger',friendly:'heart',sleepy:'sleep',curious:'question',grazing:'leaf',proud:'star',playful:'puff'}[mood];
      this.emit(b,kind,mood==='grazing'?b.x+24:a.x,mood==='grazing'?b.y+b.radius-8:a.y,{vx:mood==='sleepy'?10:0,vy:mood==='grazing'?-18:-25,life:mood==='sleepy'?1.3:.85,scale:mood==='playful'?1:1.7,spin:mood==='proud'?.4:0});state.next=this.time+(mood==='angry'?.75:mood==='sleepy'?1.2:1.1);
      if(Math.abs(b.vx)>35)this.emit(b,'puff',b.x-Math.sign(b.vx)*32,b.y+b.radius-2,{vx:-b.vx*.25,vy:-15,life:.45,scale:.9});
     }
     else if(mood==='walking'){this.emit(b,'puff',b.x-Math.sign(b.vx)*31,b.y+b.radius-3,{vx:-b.vx*.4,vy:-14,life:.5,scale:.85});state.next=this.time+.95;}
     else state.next=this.time+.5;
    }
    if((mood==='calm'||mood==='walking')&&this.time>=state.nextIdle){const side=b.seed%2?1:-1;this.emit(b,'heart',b.x+side*40,b.y-30,{vx:side*10,vy:-30,life:1.05,scale:1.45});state.nextIdle=this.time+9+b.seed%8;}
   }
   for(const p of this.particles){p.ttl-=dt;p.vy+=p.gravity*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;}this.particles=this.particles.filter(p=>p.ttl>0&&alive.has(p.id));this.draw(bodies);
  }
  drawGlyph(kind,x,y,scale=2,angle=0,alpha=1){const sprite=this.sprites[kind];if(!this.enabled(kind)||!sprite)return;const c=this.ctx;c.save();c.globalAlpha=alpha;c.translate(Math.round(x),Math.round(y));if(angle)c.rotate(angle);const w=Math.round(sprite.width*scale),h=Math.round(sprite.height*scale);c.drawImage(sprite,-Math.round(w/2),-Math.round(h/2),w,h);c.restore();}
  streak(x,y,angle,length,alpha){if(!this.enabled('streak'))return;const c=this.ctx;c.save();c.globalAlpha=alpha;c.translate(Math.round(x),Math.round(y));c.rotate(angle);c.fillStyle=palette.o;c.fillRect(-length,-3,length,6);c.fillStyle=palette.w;c.fillRect(-length+2,-1,length-4,2);c.restore();}
  draw(bodies){const c=this.ctx;c.clearRect(0,0,this.width,this.height);for(const b of bodies){const mood=this.pets.get(b.id)?.mood;if(mood==='dizzy'){for(let i=0;i<3;i++){const a=(this.reducedMotion?0:this.time*2.8)+i*tau/3;this.drawGlyph('star',b.x+Math.cos(a)*36,b.y-48+Math.sin(a)*5,1.8,Math.sin(a)*.25,.85+Math.sin(a)*.15);}}
    else if(mood==='stressed'){if(this.reducedMotion)this.drawGlyph('drop',b.x+b.radius+4,b.y-25,2);else{for(const side of [-1,1])this.drawGlyph('drop',b.x+side*(b.radius+8),b.y-26+Math.sin(this.time*8+side)*3,2.2,side*.28);this.drawGlyph('alarm',b.x+34,b.y-48,1.8,Math.sin(this.time*10)*.1);}}
    else if(['angry','curious','sleepy'].includes(mood)){const a=this.socialAnchor(b);this.drawGlyph({angry:'anger',curious:'question',sleepy:'sleep'}[mood],a.x,a.y,1.8,this.reducedMotion?0:Math.sin(this.time*4)*.06,.9);}
    else if(!this.reducedMotion&&(mood==='flying'||mood==='falling')){const speed=Math.hypot(b.vx,b.vy);if(speed>180){const dx=b.vx/speed,dy=b.vy/speed,offset=mood==='falling'?b.radius+12:30;for(const side of [-1,1])this.streak(b.x-dx*(b.radius+3)-dy*side*offset,b.y-dy*(b.radius+3)+dx*side*offset,Math.atan2(dy,dx),clamp(speed*.035,20,38),.85);}}
   }
   for(const p of this.particles){const progress=1-p.ttl/p.life,fade=clamp(p.ttl/Math.min(.22,p.life),0,1),scale=p.scale*(p.kind==='burst'?1+progress*.25:1);
    if(p.kind==='streak')this.streak(p.x,p.y,p.angle,p.length,fade*.8);
    else this.drawGlyph(p.kind,p.x,p.y,scale,p.angle,fade);
   }
  }
  remove(id){this.pets.delete(id);this.particles=this.particles.filter(p=>p.id!==id);}
  state(){return {particles:this.particles.length,limit:this.limit,perPet:this.perPet,moods:[...this.pets].map(([id,s])=>({id,mood:s.mood})),kinds:Object.fromEntries([...new Set(this.particles.map(p=>p.kind))].map(kind=>[kind,this.particles.filter(p=>p.kind===kind).length])),emitted:{...this.total}};}
  destroy(){this.destroyed=true;this.particles=[];this.pets.clear();this.canvas.remove();}
 }
 return {Effects};
});
