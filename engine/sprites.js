(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepSprites=factory();})(globalThis,()=>{
 'use strict';
 const slots=['body','head','accessory'];const layerSettings=()=>globalThis.StreamPetsBoot?.theme?.layers||{};const canvasSize=Number(globalThis.StreamPetsBoot?.theme?.canvas?.width)||212;
 // The bottom width×width square is the original costume canvas. Additional
 // head rows extend upwards; previews fit the entire stack with one scale.
 function skin(el,outfit={},catalog={},options={}){
  const resident=globalThis.StreamPetsBoot?.resident,fixed=resident&&outfit.__resident===resident.key?resident:null,source=fixed?fixed.slots:catalog,layers=fixed?fixed.layers:layerSettings(),canvas=fixed?fixed.canvas.width:canvasSize;
  el.classList.add('dw-sheep-sprite');el.style.overflow='visible';
  const measure=()=>{
   const head=el.querySelector('img[data-slot=head]'),ratio=head?.naturalWidth>0?head.naturalHeight/head.naturalWidth:1,extent=Math.max(1,ratio),scale=options.fit?1/extent:1;
   el.dataset.sheepRatio=String(extent);
   for(const img of el.querySelectorAll('img[data-slot]')){const layer=layers[img.dataset.slot]||{},factor=Number(layer.scale)||1;
    Object.assign(img.style,{position:'absolute',inset:'auto',left:((1-scale)*50+(Number(layer.x)||0)/canvas*scale*100)+'%',bottom:((Number(layer.y)||0)/canvas*scale*100)+'%',top:'auto',right:'auto',width:scale*100*factor+'%',height:scale*100*factor*(img.dataset.slot==='head'?ratio:1)+'%',objectFit:'fill',imageRendering:fixed?.imageRendering||globalThis.StreamPetsBoot?.appearance?.imageRendering||'pixelated',zIndex:String(layer.zIndex||1)});
   }
   options.changed?.({ratio:extent,headRatio:ratio,scale});
  };
  for(const slot of slots){
   const id=fixed?(slot==='accessory'?'none':'classic'):outfit[slot]||(slot==='accessory'?'none':'classic'),item=(source[slot]||[]).find(i=>i.id===id)||(source[slot]||[]).find(i=>i.id==='classic');let img=el.querySelector('img[data-slot='+slot+']');
   if(!item?.url){img?.remove();continue;}
   if(!img){img=el.ownerDocument.createElement('img');img.dataset.slot=slot;img.alt='';img.draggable=false;el.append(img);}
   img.onload=measure;
   img.onerror=()=>{const fallback=(source[slot]||[]).find(i=>i.id==='classic');if(fallback?.url&&img.getAttribute('src')!==fallback.url)img.src=fallback.url;else{img.hidden=true;measure();}};
   if(img.getAttribute('src')!==item.url){img.hidden=false;img.src=item.url;}
  }
  measure();return el;
 }
 function hit({x,y,size=106,angle=0,impactX=0,impactY=0},point,ratio=1){
  const dx=(point.x-x)/Math.max(.1,1+impactX),dy=(point.y-y)/Math.max(.1,1+impactY),cos=Math.cos(angle),sin=Math.sin(angle),localX=cos*dx+sin*dy,localY=-sin*dx+cos*dy;
  return Math.abs(localX)<=size*.58&&localY>=size*.5-size*Math.max(1,ratio)-27&&localY<=size*.55;
 }
 return {skin,hit};
});
