// Capture the actual RGBA raster per offscreen canvas. Vector overlays are no-ops.
export function installRasterCapture(){
 const previous=globalThis.document;
 let raster=null;
 const noop=()=>{};
 const proxy=target=>new Proxy(target,{get(t,k){return k in t?t[k]:noop}});
 // Only the field layer carries pixels; the swell layer is drawn with strokes and has no raster.
 const context=proxy({drawImage(canvas){if(canvas.raster)raster=canvas.raster}});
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
