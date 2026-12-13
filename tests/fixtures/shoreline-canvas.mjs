// Capture the actual RGBA raster per offscreen canvas. Vector overlays are no-ops.
export function installRasterCapture(){
 const previous=globalThis.document;
 let raster=null;
 const noop=()=>{};
 const proxy=target=>new Proxy(target,{get(t,k){return k in t?t[k]:noop}});
 const context=proxy({drawImage(canvas){raster=canvas.raster}});
 globalThis.document={createElement(tag){
   if(tag!=='canvas')throw Error('Expected canvas');
   const canvas={width:0,height:0,raster:null};
   canvas.getContext=()=>proxy({
     createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
     putImageData(image){canvas.raster=image}
   });
   return canvas;
 }};
 return {context,read:()=>raster,restore(){if(previous===undefined)delete globalThis.document;else globalThis.document=previous}};
}
