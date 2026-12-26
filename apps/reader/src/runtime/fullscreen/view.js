// One fullscreen switch for every view: the icon, the viewport dialog that stands in where an
// element cannot go fullscreen (iPhone Safari), and the layout of the enlarged view.
// The switching itself is bindFullscreen, whose bytes are frozen (config/vivia-runtime.lock.json).
import {bindFullscreen} from './index.js?v=r04d2b2';

// The enlarged view keeps its own head row. The stage keeps its proportion and takes the largest
// size that fits under the head; whatever the view shows below the stage is reached by scrolling.
export const FULLSCREEN_CSS=`
.vv-full-button.vv-full-icon{flex:none;display:grid;place-items:center;width:44px;min-width:44px;height:44px;margin:0 -10px 0 auto;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer;-webkit-tap-highlight-color:transparent}
:is(button,a)+.vv-full-button.vv-full-icon{margin-left:10px}
.vv-full-button.vv-full-icon svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.vv-full-button.vv-full-icon:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent,currentColor));outline-offset:-4px}
@media(hover:hover){.vv-full-button.vv-full-icon:hover{background:var(--vv-field,transparent)}}
@media(forced-colors:active){.vv-full-button:focus-visible{outline-color:Highlight}}
.vv-full-button.vv-full-icon.vv-full-over{position:absolute;z-index:6;top:max(var(--vv-head-inset,8px),env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));margin:0;color:#e9ecdf;opacity:.7;filter:drop-shadow(0 0 3px #000b)}
.vv-full-button.vv-full-icon.vv-full-over:hover,.vv-full-button.vv-full-icon.vv-full-over:focus-visible{background:none;opacity:1}
.vv-full-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-bg,Canvas);color:inherit;overflow:hidden;overscroll-behavior:contain}
.vv-full-expanded::backdrop{background:var(--vv-bg,Canvas)}
.vv-full-scene.big{box-sizing:border-box;width:100%;height:100dvh;min-height:0;max-width:none;max-height:none;margin:0;border-radius:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;background:var(--vv-full-bg,var(--vv-bg,Canvas))}
.vv-full-scene.vv-full-pad.big{padding:max(var(--vv-head-inset,8px),env(safe-area-inset-top)) max(var(--vv-padding,12px),env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(var(--vv-padding,12px),env(safe-area-inset-left))}
.vv-full-scene.vv-full-sheet.big{background:var(--vv-paper,Canvas)}
.vv-full-scene.vv-full-bleed.big{--vv-head-inset:max(8px,env(safe-area-inset-top));padding:0;border-radius:0;overflow:hidden}
.vv-full-scene.big .vv-full-stage{width:min(100%,var(--vv-full-width,100%));max-width:none;margin-inline:auto}
.vv-full-scene.big .vv-full-stage.vv-full-fill{width:100%;height:var(--vv-full-height,auto);min-height:0;max-height:none;aspect-ratio:auto}
`;

// "1440 / 680" → 2.117…; "auto" or anything unreadable → 0.
export function aspectOf(value){
  const [w,h=1]=String(value??'').replace(/^auto\s+/,'').split('/').map(Number);
  return w>0&&h>0?w/h:0;
}
// The room left for the stage under the head, and the widest stage of that proportion that fits.
export function stageRoom({sceneTop,sceneHeight,stageTop,scrollTop=0,paddingBottom=0,ratio=0}){
  const height=Math.max(0,Math.floor(sceneHeight-(stageTop-sceneTop+scrollTop)-paddingBottom));
  return {height,width:ratio>0?Math.floor(height*ratio):0};
}

// scene: the element that goes fullscreen (the view's wrapper, or its shadow host). head: the row
// that takes the icon. stage: the picture inside the scene, if the view has one (an element, or a
// function for a view that rebuilds it). fill: the stage takes the whole room instead of keeping
// its proportion (only for a stage that redraws itself at any proportion). over: the icon lies on
// the picture, top right. bleed: the scene itself is the picture and takes the whole screen.
// sheet: the view is a paper sheet, so the enlarged scene is paper too.
// pad: the enlarged scene takes the page's own padding (off for a scene that pads itself).
// className: the view's own icon class, which then decides the icon's colour and size.
// styles: 'outer' when the view writes FULLSCREEN_CSS into its own shadow root itself.
export function attachFullscreen({scene,head=scene,stage=null,root,signal,lifecycle,label='',fill=false,over=false,bleed=false,pad=!bleed,sheet=false,
  className='',before=null,styles=true,onChange=()=>{},blocked=()=>false,doc=scene.ownerDocument}){
  const view=doc.defaultView,home=scene.parentNode;
  const css=()=>{const style=doc.createElement('style');style.textContent=FULLSCREEN_CSS;return style};
  const button=doc.createElement('button'),expanded=doc.createElement('dialog');
  button.type='button';button.className='vv-full-button '+(className||'vv-full-icon')+(over?' vv-full-over':'');
  expanded.className='vv-full-expanded';expanded.setAttribute('aria-label',label?label+'の全画面表示':'全画面表示');
  scene.classList.add('vv-full-scene');if(bleed)scene.classList.add('vv-full-bleed');if(pad)scene.classList.add('vv-full-pad');if(sheet)scene.classList.add('vv-full-sheet');
  const picture=()=>typeof stage==='function'?stage():stage;
  if(stage&&typeof stage!=='function'){stage.classList.add('vv-full-stage');if(fill)stage.classList.add('vv-full-fill')}
  head?.insertBefore(button,before);home.append(expanded);
  if(styles){
    // The scene and the dialog are styled where the scene lives; the icon where the head lives.
    const outer=home.getRootNode?.()??doc,inner=head?.getRootNode?.()??outer;
    home.append(css());if(styles!=='outer'&&inner!==outer&&inner.append)inner.append(css());
  }
  let frame=0;
  function measure(){
    frame=0;
    const stage=picture();
    if(!stage||signal.aborted)return;
    if(!scene.classList.contains('big')){scene.style.removeProperty('--vv-full-width');scene.style.removeProperty('--vv-full-height');return}
    const computed=view.getComputedStyle(scene),box=scene.getBoundingClientRect();
    const room=stageRoom({sceneTop:box.top,sceneHeight:scene.clientHeight,stageTop:stage.getBoundingClientRect().top,scrollTop:scene.scrollTop,
      paddingBottom:parseFloat(computed.paddingBottom)||0,ratio:fill?0:aspectOf(view.getComputedStyle(stage).aspectRatio)});
    if(room.height>0)scene.style.setProperty('--vv-full-height',room.height+'px');
    if(room.width>0)scene.style.setProperty('--vv-full-width',room.width+'px');else scene.style.removeProperty('--vv-full-width');
  }
  // A view may change its own proportion when its width changes (narrow layouts), so measure
  // again on the next frame after every size change.
  const schedule=()=>{measure();if(!frame&&view.requestAnimationFrame)frame=view.requestAnimationFrame(measure)};
  if(stage&&view.ResizeObserver){
    const observer=new view.ResizeObserver(schedule);observer.observe(scene);
    signal.addEventListener('abort',()=>{observer.disconnect();if(frame)view.cancelAnimationFrame(frame)},{once:true});
  }
  const control=bindFullscreen({scene,root,expanded,button,signal,lifecycle,doc,blocked,
    onChange(big){if(!big)scene.scrollTop=0;schedule();onChange(big)}});
  return {...control,button,expanded,measure};
}
