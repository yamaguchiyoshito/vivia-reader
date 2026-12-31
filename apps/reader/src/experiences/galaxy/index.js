// 銀河: the outer parts (head, icons, the band of time, the legend, the chronicle and the key) in React.
// The picture, time and the chosen star are scene.js; the elements the scene fills are drawn once here and left to it.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {lastEpoch,dayLabel,chronicle,timeShape,DEPTH} from './model.js';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';
import {galaxyScene,COLOR,GLASS,EDGE,LIFT,GALAXY_LEGEND,SEIZA_LEGEND,GALAXY_KEY,SEIZA_KEY,ICON,drawn,shortDay,LISTED} from './scene.js';
export {GALAXY_MOTION} from './scene.js';

const css=`
:host{display:block;color:var(--vv-ink);font:14px/1.6 var(--vv-sans)}
*{box-sizing:border-box}
.galaxy{display:grid;gap:14px}
.galaxy-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px}
h2{margin:0;font:600 22px/1.4 var(--vv-serif)}
h3{margin:0;font:600 18px/1.45 var(--vv-serif)}
.galaxy-head p{margin:0;color:var(--vv-muted);font-variant-numeric:tabular-nums}
button,input{font:inherit;color:inherit}
button{min-height:44px;padding:0 14px;border:1px solid var(--vv-control);border-radius:6px;background:var(--vv-paper);cursor:pointer}
button:hover{background:var(--vv-raised)}
:focus-visible{outline:2px solid var(--vv-focus);outline-offset:2px}
.galaxy-workspace{position:relative}
.galaxy-map{position:relative;min-width:0}
.galaxy-stage{position:relative;min-width:0;scroll-margin-top:184px;--bar:62px;color:${COLOR.ink}}
.galaxy-icon,.galaxy-dial{display:grid;place-items:center;width:44px;min-width:44px;height:44px;min-height:44px;padding:0;border:1px solid ${EDGE};border-radius:22px;background:${GLASS};color:${COLOR.ink};cursor:pointer}
.galaxy-icon:hover,.galaxy-dial:hover{background:${LIFT}}
.galaxy-stage :focus-visible{outline:2px solid ${COLOR.ink};outline-offset:2px}
.galaxy-icon svg,.galaxy-dial svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.galaxy-find{position:absolute;top:12px;left:12px;z-index:2;display:flex;align-items:center;border-radius:22px}
.galaxy-find.open{background:rgba(16,28,22,.88);box-shadow:0 0 0 1px ${EDGE}}
.galaxy-find.open:focus-within{box-shadow:0 0 0 2px ${COLOR.ink}}
.galaxy-find.open .galaxy-icon{border-color:transparent;background:none}
.galaxy-find input{width:260px;min-width:0;height:44px;padding:0 18px 0 2px;border:0;border-radius:22px;background:none;color:${COLOR.ink}}
.galaxy-find input:focus-visible{outline:0}
.galaxy-find input::placeholder{color:${COLOR.muted}}
.galaxy-find input[hidden]{display:none}
.galaxy-full{position:absolute;top:12px;right:12px;z-index:2}
.galaxy-legend{display:none}
.galaxy-info{position:absolute;top:12px;right:64px;z-index:2}
.galaxy-find{max-width:calc(100% - 132px)}
.galaxy-legend:not([hidden]){display:grid;gap:6px 12px;grid-template-columns:auto minmax(0,1fr);position:absolute;top:68px;left:12px;z-index:2;width:min(360px,calc(100% - 24px));max-height:calc(100% - 68px - var(--bar) - 30px);overflow:auto;margin:0;padding:14px 16px;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94);font-size:13px;line-height:1.6}
.galaxy-legend dt{color:${COLOR.ink};font-weight:600;white-space:nowrap}
.galaxy-legend dd{margin:0;color:${COLOR.muted}}
.galaxy-pad{position:absolute;right:12px;bottom:calc(var(--bar) + 20px);z-index:1;display:grid;gap:8px;justify-items:center}
.galaxy-zoom{display:grid;border:1px solid ${EDGE};border-radius:22px;background:${GLASS}}
.galaxy-zoom .galaxy-icon{border:0;background:none}
.galaxy-zoom .galaxy-icon:hover{background:${LIFT}}
.galaxy-fit[hidden]{display:grid;visibility:hidden}
.galaxy-dial{touch-action:none;cursor:ns-resize}
.galaxy-dial[hidden]{display:none}
.galaxy-time{position:absolute;left:12px;right:12px;bottom:10px;z-index:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 16px;align-items:center;min-height:var(--bar);padding:8px 20px 8px 8px;border:1px solid ${EDGE};border-radius:31px;background:${GLASS}}
.galaxy-time output{color:${COLOR.muted};font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
.galaxy-track{position:relative;height:44px;margin-inline:8px}
.galaxy-track:has(input:focus-visible){outline:2px solid ${COLOR.ink};outline-offset:4px;border-radius:4px}
.galaxy-track input{position:absolute;top:0;left:-8px;width:calc(100% + 16px);height:44px;margin:0;opacity:0;cursor:pointer}
.galaxy-track input::-webkit-slider-thumb{width:16px}
.galaxy-track input::-moz-range-thumb{width:16px}
.galaxy-band,.galaxy-lit,.galaxy-lit i,.galaxy-join,.galaxy-thumb,.galaxy-ends,.galaxy-tip{position:absolute;pointer-events:none}
.galaxy-band{left:0;right:0;top:17px;height:2px;border-radius:1px;background:var(--ahead)}
.galaxy-lit{inset:0;clip-path:inset(-12px calc(100% - var(--at)) -12px -12px)}
.galaxy-lit i{left:0;right:0;top:17px;height:2px;border-radius:1px;background:var(--lit)}
.galaxy-lit i:first-child{top:14px;height:8px;border-radius:4px;filter:blur(3px)}
.galaxy-join{top:18px;width:var(--reach);height:var(--reach);translate:-50% -50%;border-radius:50%;background:radial-gradient(${COLOR.ink} 0 1.5px,rgba(241,238,229,.42) 2.5px,rgba(241,238,229,0) 70%)}
.galaxy-join.ahead{opacity:.32}
.galaxy-thumb{left:var(--at);top:5px;width:1.5px;height:26px;translate:-50% 0;background:${COLOR.ink}}
.galaxy-ends{left:0;right:0;bottom:-2px;display:flex;justify-content:space-between;color:${COLOR.muted};font-size:11px;line-height:1.2;font-variant-numeric:tabular-nums;opacity:.8}
.galaxy-tip{bottom:50px;translate:-50% 0;padding:2px 12px;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94);font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.galaxy-tip[hidden]{display:none}
.galaxy-view{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:0 0 10px}
.galaxy-view p{margin:0;flex:1 1 240px}
.galaxy-view[hidden]{display:none}
.galaxy-results{position:absolute;top:62px;left:12px;z-index:3;width:min(360px,calc(100% - 24px));margin:0;padding:4px;list-style:none;max-height:min(260px,calc(100% - 150px));overflow:auto;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94)}
.galaxy-results button{width:100%;text-align:start;border:0;border-radius:8px;background:transparent;color:inherit}
.galaxy-results button:hover{background:${LIFT}}
.galaxy-results li:not(:has(button)){padding:8px 14px;color:${COLOR.muted}}
canvas{display:block;width:100%;height:clamp(320px,72dvh,860px);background:${COLOR.field};outline:1px solid var(--vv-rule);border-radius:3px;touch-action:none;cursor:grab}
canvas.dragging{cursor:grabbing}
.galaxy-detail{display:grid;align-content:start;gap:12px;min-width:0;padding-inline-start:20px;border-inline-start:1px solid var(--vv-rule);overflow-wrap:anywhere}
.galaxy-detail p{margin:0}
.galaxy-detail small,.galaxy-key,.galaxy-chronicle small{color:var(--vv-muted);font-size:13px;font-variant-numeric:tabular-nums}
.galaxy-detail a{color:inherit;text-underline-offset:.18em}
.galaxy-excerpt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden;font:15px/1.9 var(--vv-serif)}
.galaxy-near{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.galaxy-near button{min-height:44px;text-align:start}
.galaxy-streams{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.galaxy-streams button{width:100%;text-align:start;padding-block:8px}
.galaxy-streams button[aria-pressed=true]{background:var(--vv-action);color:var(--vv-on-active);border-color:var(--vv-action)}
.galaxy-streams small{display:block}
.galaxy-streams button[aria-pressed=true] small{color:inherit}
h4{margin:6px 0 0;font:600 14px/1.5 var(--vv-sans)}
.galaxy-key{margin:0;padding-top:14px;border-top:1px solid var(--vv-rule)}
.galaxy-chronicle{display:grid;gap:10px;padding-top:14px;border-top:1px solid var(--vv-rule)}
.galaxy-chronicle ol{display:grid;gap:14px;margin:0;padding:0;list-style:none}
.galaxy-chronicle li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 16px;align-items:start}
.galaxy-chronicle ul{display:grid;gap:4px;margin:0;padding:0;list-style:none}
.galaxy-chronicle b{font-weight:600}
/* On a wide page the field takes the whole width, so the galaxy is seen in its breadth; the chosen star's
   words are a sheet laid on the field, beside the controls, and nothing is shown until a star is chosen. */
@media(min-width:701px){
  .galaxy:not(.big) .galaxy-detail{position:absolute;z-index:1;top:calc(68px + var(--over,0px));right:68px;width:min(320px,calc(100% - 148px));max-height:calc(100% - 162px - var(--over,0px));overflow:auto;padding:16px;border:1px solid var(--vv-rule);border-radius:12px;background:var(--vv-paper)}
  .galaxy:not(.big) .galaxy-detail.empty{display:none}
  /* The sheet opens small: the title, the line of links and the button to stand on the star; its button opens the rest, and the cross closes it. */
  .galaxy-detail:not(.open)>:not(h3,h3+small,.galaxy-stand,.galaxy-more,.galaxy-close){display:none}
  .galaxy-detail>h3,.galaxy-detail>h3+small{padding-inline-end:80px}
  .galaxy-detail .galaxy-more,.galaxy-detail .galaxy-close{display:grid;place-items:center;position:absolute;top:4px;right:4px;width:44px;min-height:44px;padding:0;border:0;border-radius:22px;background:transparent}
  .galaxy-detail .galaxy-more{right:48px}
  .galaxy-detail .galaxy-more svg,.galaxy-detail .galaxy-close svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
}
@media(max-width:700px){
  .galaxy-detail{padding:12px 0 0;border-inline-start:0;border-top:1px solid var(--vv-rule)}
  .galaxy-stage{--bar:76px}
  .galaxy-time{grid-template-columns:auto minmax(0,1fr);padding-inline-end:14px}.galaxy-time output{grid-area:1/2;justify-self:end;line-height:1.2}.galaxy-track{grid-area:2/2}
  .galaxy-time button{grid-row:1/3}
  .galaxy-chronicle li{grid-template-columns:minmax(0,1fr)}
  canvas{height:max(320px,66svh)}
}
.galaxy-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:${COLOR.field};overflow:hidden;overscroll-behavior:contain}
.galaxy-expanded::backdrop{background:${COLOR.field}}
.galaxy.big{display:block;position:relative;width:100%;height:100dvh;margin:0;overflow:hidden;background:${COLOR.field}}
.galaxy.big .galaxy-head,.galaxy.big .galaxy-key,.galaxy.big .galaxy-chronicle{display:none}
.galaxy.big .galaxy-workspace{display:block;height:100%}
.galaxy.big .galaxy-map{display:flex;flex-direction:column;height:100%}
.galaxy.big .galaxy-view{margin:0;padding:max(8px,env(safe-area-inset-top)) 12px 8px;background:var(--vv-paper)}
.galaxy.big .galaxy-stage{flex:1;min-height:0}
.galaxy.big canvas{height:100%;outline:0;border-radius:0}
.galaxy.big .galaxy-detail{position:absolute;z-index:1;top:calc(68px + var(--over,0px));right:12px;width:min(320px,calc(100% - 24px));max-height:calc(100% - 68px - var(--over,0px) - 300px);overflow:auto;padding:16px;border:1px solid var(--vv-rule);border-radius:12px;background:var(--vv-paper)}
.galaxy.big .galaxy-detail.empty{display:none}
.galaxy-more,.galaxy-close{display:none}
@media(max-width:700px){
  .galaxy.big .galaxy-detail{top:auto;left:12px;right:68px;bottom:106px;width:auto;max-height:32%;padding:12px 16px}
  .galaxy.big .galaxy-detail.open{max-height:min(60%,calc(100% - 190px))}
  .galaxy.big .galaxy-detail>h3,.galaxy.big .galaxy-detail>h3+small{padding-inline-end:84px}
  .galaxy.big .galaxy-more,.galaxy.big .galaxy-close{display:grid;place-items:center;position:absolute;top:4px;right:4px;width:44px;min-height:44px;padding:0;border:0;border-radius:22px;background:transparent}
  .galaxy.big .galaxy-more{right:48px}
  .galaxy.big .galaxy-more svg,.galaxy.big .galaxy-close svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
  .galaxy.big .galaxy-detail:not(.open)>:not(h3,h3+small,.galaxy-more,.galaxy-close){display:none}
}
`;

const svg=paths=>({__html:drawn(paths)});
// An icon the scene or the outer parts answer; its drawing is fixed.
const icon=(paths,label,more)=>h('button',{type:'button',title:label,'aria-label':label,dangerouslySetInnerHTML:svg(paths),...more,className:'galaxy-icon'+(more?.className?' '+more.className:'')});
const listed=(items,say)=>{const lines=items.slice(0,LISTED).map(say);if(items.length>LISTED)lines.push('ほか'+(items.length-LISTED)+'件');return lines};

// 銀河の変遷: what joined, what changed its centre and what began, newest first.
function Chronicle({story,toDay}){
  const fact=(label,text,key)=>h('li',{key,style:{display:'block'}},h('b',null,label),' '+text);
  return h('section',{className:'galaxy-chronicle','aria-label':'銀河の変遷'},
    h('h3',null,'銀河の変遷'),h('small',null,'銀河が合わさった日、いちばん明るい核が交代した日、新しい銀河が生まれた日。日付を選ぶと、その日の空に移ります。'),
    h('ol',null,story.length?story.map((event,i)=>h('li',{key:i},
      h('button',{type:'button',onClick:()=>toDay(event.epoch)},dayLabel(event.day)),
      h('ul',null,
        listed(event.merged,m=>m.from.map(part=>'「'+part.name+'」（'+part.stars+'）').join('と')+'が合わさり、「'+m.into+'」（'+m.stars+'）になった').map((text,n)=>fact('合体',text,'m'+n)),
        listed(event.recentred,r=>'「'+r.from+'」から「'+r.to+'」へ（'+r.stars+'個の星）').map((text,n)=>fact('いちばん明るい核の交代',text,'r'+n)),
        event.founded.length?fact('新しい銀河',listed(event.founded,f=>'「'+f.name+'」（'+f.stars+'）').join('、'),'f'):null))):h('li',null,'まだ変遷はありません。')));
}

function Galaxy({shadow,model,story,shape,signal,sourceURL,lifecycle,galaxyFocus}){
  const [open,setOpen]=useState(false),[view,setView]=useState({standing:false,seiza:false});
  const els=useRef({}),scene=useRef(null),isOpen=useRef(false),starting=useRef(true);
  isOpen.current=open;
  const keep=name=>node=>{els.current[name]=node};
  const last=lastEpoch(model),along=day=>last?day/last*100:50;
  // Time is a band of light: brighter where more pages were born, with a small light on a day galaxies joined.
  const band=strength=>'linear-gradient(to right,'+(shape.light.length>1?shape.light:[shape.light[0],shape.light[0]]).map((light,day,all)=>'rgba(241,238,229,'+strength(Math.pow(light,2.5)).toFixed(3)+') '+(day/(all.length-1)*100).toFixed(2)+'%').join(',')+')';
  // The scene is started once, with the elements React made for it.
  useLayoutEffect(()=>{
    const at=els.current,doc=at.wrap.ownerDocument;
    const put=(update)=>{if(starting.current)update();else flushSync(update)};
    scene.current=galaxyScene({...at,joined:[...at.track.querySelectorAll('.galaxy-join')]},model,{signal,sourceURL,lifecycle,galaxyFocus,doc,story,shape,
      tell:next=>put(()=>setView(next)),
      closeLegend:()=>{if(isOpen.current)put(()=>setOpen(false))},
      // Full screen keeps the field, the search, time, the controls and the chosen star; the rest waits outside.
      fullscreen:onChange=>signal?bindFullscreen({scene:at.wrap,root:shadow,expanded:at.expanded,button:at.full,signal,lifecycle,doc,onChange}):null});
    // Escape closes the legend, not the full screen around it.
    at.info.addEventListener('keydown',event=>{if(event.key==='Escape'&&isOpen.current){event.stopPropagation();event.preventDefault();flushSync(()=>setOpen(false))}},{signal});
    starting.current=false;
  },[]);
  // Only one of the legend and the opened sheet is shown, so that on a narrow screen neither covers the other.
  const toggle=()=>{const next=!open;flushSync(()=>setOpen(next));if(next)scene.current.legendOpened()};
  return h(Fragment,null,
    h('style',null,css),
    h('section',{className:'galaxy',ref:keep('wrap')},
      h('header',{className:'galaxy-head'},h('h2',null,'銀河'),h('p',{'aria-live':'polite',ref:keep('total')})),
      h('div',{className:'galaxy-workspace'},
        h('div',{className:'galaxy-map'},
          h('div',{className:'galaxy-view',hidden:true,ref:keep('viewBar')},h('p',{'aria-live':'polite',ref:keep('viewText')}),h('button',{type:'button',ref:keep('back')},'銀河に戻る')),
          h('div',{className:'galaxy-stage',ref:keep('stage')},
            h('canvas',{role:'img',ref:keep('canvas')}),
            // Search opens from its icon; the scene opens and fills it.
            h('div',{className:'galaxy-find',ref:keep('find')},icon(ICON.search,'ページ名で検索',{'aria-expanded':'false',ref:keep('seek')}),
              h('input',{type:'search',placeholder:'ページ名で検索','aria-label':'銀河のページ名検索',hidden:true,ref:keep('search')})),
            h('ul',{className:'galaxy-results',hidden:true,ref:keep('results')}),
            icon(ICON.info,'この画面の読み方',{className:'galaxy-info','aria-expanded':String(open),onClick:toggle,ref:keep('info')}),
            h('button',{type:'button',className:'galaxy-icon galaxy-full',ref:keep('full')}),
            h('dl',{className:'galaxy-legend',hidden:!open,'aria-label':'凡例'},(view.seiza?SEIZA_LEGEND:GALAXY_LEGEND).map(([mark,says],i)=>h(Fragment,{key:i},h('dt',null,mark),h('dd',null,says)))),
            // Tilting, scale and the way back to the whole: the scene answers these and draws the dial.
            h('div',{className:'galaxy-pad'},
              h('div',{className:'galaxy-dial',tabIndex:0,title:'傾き',role:'slider','aria-label':'傾き','aria-orientation':'vertical','aria-valuemin':'0','aria-valuemax':String(DEPTH.max),ref:keep('dial')}),
              h('div',{className:'galaxy-zoom'},icon(ICON.plus,'拡大',{ref:keep('plus')}),icon(ICON.minus,'縮小',{ref:keep('minus')})),
              icon(ICON.fit,'全体に戻す',{className:'galaxy-fit',ref:keep('fit')})),
            // The native range lies over the band unseen, so the keyboard and a screen reader work it as before.
            h('div',{className:'galaxy-time',ref:keep('time')},
              h('button',{type:'button',className:'galaxy-icon',ref:keep('play')}),
              h('div',{className:'galaxy-track',style:{'--lit':band(light=>.1+.9*light),'--ahead':band(light=>.05+.17*light)},ref:keep('track')},
                h('span',{className:'galaxy-band'}),h('span',{className:'galaxy-lit'},h('i'),h('i')),
                shape.joined.map((count,day)=>count?h('span',{key:day,className:'galaxy-join',style:{left:along(day)+'%','--reach':14+4*Math.min(count,4)+'px'}}):null),
                h('span',{className:'galaxy-thumb'}),
                h('span',{className:'galaxy-ends','aria-hidden':'true'},h('span',null,shortDay(model.days[0])),h('span',null,shortDay(model.days[last]))),
                h('input',{type:'range',min:'0',max:String(last),step:'any','aria-label':'日付',ref:keep('slider')}),
                h('span',{className:'galaxy-tip',hidden:true,ref:keep('tip')})),
              h('output',{ref:keep('shown')})))),
        h('aside',{className:'galaxy-detail','aria-live':'polite','aria-label':'選んだ星',ref:keep('detail')})),
      h(Chronicle,{story,toDay:day=>scene.current.toDay(day)}),
      h('p',{className:'galaxy-key'},view.standing?SEIZA_KEY:GALAXY_KEY)),
    h('dialog',{className:'galaxy-expanded','aria-label':'銀河の全画面表示',ref:keep('expanded')}));
}
function Empty(){
  return h(Fragment,null,h('style',null,css),
    h('section',{className:'galaxy'},h('header',{className:'galaxy-head'},h('h2',null,'銀河'),h('p',{'aria-live':'polite'})),h('p',null,'表示できるページがありません。')));
}

export function mountGalaxy(panel,model,{signal,sourceURL,lifecycle,galaxyFocus}={}){
  const doc=panel.ownerDocument;
  const host=doc.createElement('section');host.id='vivia-galaxy';host.setAttribute('aria-label','銀河');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  if(!model.days.length)flushSync(()=>root.render(h(Empty)));
  else{
    const story=chronicle(model),shape=timeShape(model,story);
    flushSync(()=>root.render(h(Galaxy,{shadow,model,story,shape,signal,sourceURL,lifecycle,galaxyFocus})));
  }
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
