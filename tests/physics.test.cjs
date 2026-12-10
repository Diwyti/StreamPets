'use strict';
const assert=require('node:assert/strict'),{World}=require('../engine/physics.js');
const run=(w,seconds,fn=()=>{})=>{for(let i=0;i<Math.ceil(seconds*120);i++){w.step(1/120);fn();}};
{
 const w=new World({width:1000,height:800}),b=w.add('turn',{x:500,seed:3});assert.equal(b.facing,1);
 b.target=200;b.wait=100;run(w,.4);assert(b.vx<-2);assert.equal(b.facing,-1);
 b.target=b.x;b.vx=0;run(w,.1);assert.equal(b.facing,-1,'Stopping keeps the last direction');
 b.vx=.1;w.step();assert.equal(b.facing,-1,'Tiny residual motion does not flip the pet');
 b.target=800;run(w,.4);assert(b.vx>2);assert.equal(b.facing,1);
 b.x=w.width-b.radius-1;b.y=200;b.mode='air';b.support=null;b.vx=400;w.step(.05);assert(b.vx<0);assert.equal(b.facing,-1,'A wall bounce changes the facing direction');
 console.log('PASS facing follows horizontal movement, keeps direction at rest, ignores tiny motion and follows wall bounces');
}
{
 const hits=[],w=new World({width:800,height:600,onImpact:h=>hits.push(h)}),b=w.add('fall',{x:200,y:110,seed:4});b.vx=800;b.omega=5;const modes=new Set();let compressed=false,rotated=false;run(w,12,()=>{modes.add(b.mode);if(b.impactY<-.1||b.impactX<-.1)compressed=true;if(Math.abs(b.angle)>.5)rotated=true;assert(Number.isFinite(b.x)&&Number.isFinite(b.y));assert(b.x>=b.radius&&b.x<=800-b.radius);});
 assert(hits.some(h=>h.axis==='x'),'Thrown pet ricochets from a wall');assert(hits.some(h=>h.surface==='floor'));assert(compressed&&rotated);assert(modes.has('lying')&&modes.has('getting-up')&&modes.has('walking'));assert.equal(b.support,'floor');assert.equal(b.angle,0);assert.equal(b.mode,'walking');console.log('PASS gravity, spinning throws, wall/floor ricochets, impact compression and lie-down/get-up/walk recovery');
}
{
 const w=new World({width:1000,height:800}),b=w.add('rider',{x:420,y:100,seed:2});w.setPlatforms([{id:'cloud',x:200,y:400,width:500}]);run(w,6);assert.equal(b.support,'cloud');assert.equal(b.mode,'walking');assert(Math.abs(b.y+b.radius-400)<.01);const x=b.x,y=b.y;w.setPlatforms([{id:'cloud',x:230,y:380,width:500}],1/60);assert(Math.abs(b.x-x-30)<.01&&Math.abs(b.y-y+20)<.01,'A passenger follows a moving cloud');w.setPlatforms([]);assert.equal(b.mode,'air');run(w,8);assert.equal(b.support,'floor');console.log('PASS top-edge cloud landing, moving-platform carry, and safe falling when a cloud disappears');
}
{
 const hits=[],w=new World({width:1000,height:800,onImpact:h=>hits.push(h)}),b=w.add('under',{x:420,y:470,seed:5});w.setPlatforms([{id:'cloud',x:200,y:400,width:500}]);b.vy=-900;run(w,.35);assert.equal(hits.length,0,'A rising pet passes through the underside');assert(b.y+b.radius<400);run(w,7);assert.equal(b.support,'cloud');
 const side=w.add('side',{x:170,y:420,seed:9});side.vx=300;run(w,7);assert.equal(side.support,'floor','No side or underside solid hitbox');console.log('PASS one-way platform: no underside/side collision, but landing from above works');
}
{
 const w=new World({width:1000,height:800}),b=w.add('grab',{x:200,seed:3});const start={x:b.x,y:b.y};assert(w.beginDrag(b.id,b.x+20,b.y-20));assert.deepEqual({x:b.x,y:b.y},start);w.moveDrag(b.id,440,250);run(w,.4);assert(Math.abs(b.x+20-440)<1);assert(Math.abs(b.y-20-250)<1);w.endDrag(b.id);assert.equal(b.vx,0,'Waiting before release drops the pet without an old throw velocity');assert.equal(b.mode,'air');
 w.beginDrag(b.id,b.x,b.y);for(let i=0;i<8;i++){w.moveDrag(b.id,440+i*35,250-i*10);w.step(1/60);}w.endDrag(b.id);assert(b.vx>1000&&b.vy<0);assert(Math.abs(b.omega)>2);assert.equal(b.mode,'air');w.beginDrag(b.id,b.x,b.y);w.moveDrag(b.id,700,200);w.endDrag(b.id,{cancel:true});assert.equal(b.vx,0);assert.equal(b.vy,0);assert(!b.drag);console.log('PASS held-point dragging, pause-to-drop, pointer-velocity throw, spin and cancellation without phantom fling');
}
