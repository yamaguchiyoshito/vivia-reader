import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {readerScene,readArticle} from './scene.js';
// The frame of 試読 is React: the desk with its track and the controls at its sides, the line for a
// trouble, the foot with its buttons, the notice, the guide, the dialog for the whole screen. It is
// drawn once and carries no handlers; reading/scene.js lays the sheets, turns them and keeps the
// typeface, and finds the elements by id.
// Also read by the front page, which shows the same passage before 試読 does.
export {readArticle};
const style=`
*{box-sizing:border-box}
:host{--paper:#F5F5ED;--ink:#263D30;--green:#354C3D;--muted:#46614C;--line:#849889;--serif:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP",serif;--sans:"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif;color-scheme:light}
:host{margin:0;color:var(--ink);background:var(--paper);font:16px var(--sans)}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:2px solid var(--green);outline-offset:4px}
.reader{height:100vh;height:100dvh;min-height:240px;display:grid;grid-template-rows:62px minmax(0,1fr) 63px;overflow:hidden}
.mast,.foot{display:flex;align-items:center;padding-inline:clamp(20px,5vw,80px)}
.mast{background:#fff;border-bottom:1px solid var(--line);gap:18px;z-index:3}
.brand{font:600 31px/1 Georgia,"Times New Roman",serif;letter-spacing:-.075em;color:var(--green)}
.tab{font:600 15px/1 var(--serif);letter-spacing:.12em;border-left:1px solid var(--line);padding-left:18px}
.help{margin-left:auto;border:0;background:transparent;color:var(--muted);font-size:14px;padding:10px 0 10px 10px;text-underline-offset:5px}
.help:hover,.foot button:hover{text-decoration:underline}
.help svg{display:block;width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.desk{position:relative;overflow:hidden;background:#E9EEE3}
.viewport{position:absolute;inset:0 12px 0 0;overflow:hidden;touch-action:pan-y pinch-zoom;overscroll-behavior-x:contain}
.track{height:100%;width:100%;display:flex;transform:translate3d(-100%,0,0);will-change:transform}
.sheet{height:100%;flex:0 0 100%;min-width:0;background:var(--paper);border-right:1px solid var(--line);overflow:hidden}
.scroll{height:100%;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;overscroll-behavior-y:contain}
.scroll::-webkit-scrollbar{display:none}
.page{width:min(510px,calc(100% - 88px));margin:auto;font-family:var(--serif);line-break:strict;overflow-wrap:anywhere}
.lead{height:var(--anchor);display:flex;flex-direction:column;justify-content:flex-end;visibility:hidden;overflow:hidden}
.sheet.open .lead{height:auto;min-height:var(--anchor);visibility:visible;overflow:visible}
.lead-inner{padding:28px 0 25px}
h1{font:600 24px/1.55 var(--serif);color:var(--green);margin:0 0 15px;letter-spacing:.025em}
.context{font:400 16px/1.85 var(--serif);letter-spacing:.018em}
.context p{margin:0}
.context p+p{margin-top:.45em}
.excerpt{position:relative}
.quote{position:relative;display:block;border:0;padding:0;background:none;text-align:left;width:100%;font:400 22px/42px var(--serif);letter-spacing:.015em;user-select:none;-webkit-user-select:none;touch-action:pan-y pinch-zoom}
.quote-line{display:block}
.excerpt::before{content:"";position:absolute;top:6px;bottom:6px;left:-17px;width:2px;background:var(--green);opacity:0;transition:opacity 240ms}
.open .excerpt::before{opacity:1}
.tail{display:none;padding:27px 0 56px}
.open .tail{display:block}
.open .entering{animation:appear 240ms ease-out both}
@keyframes appear{from{opacity:0}to{opacity:1}}
.edge{touch-action:pan-y pinch-zoom;position:absolute;inset:0 0 0 auto;width:34px;background:transparent;border:0;padding:0;z-index:1}
.edge::after{content:"";position:absolute;right:0;top:0;bottom:0;width:12px;background:linear-gradient(to right,#dcdcd3 0,#eae9e1 2px,#f8f7f1 6px,#faf9f4 100%);transition:width 180ms ease-out}
.edge:hover::after,.edge:focus-visible::after{width:20px}
.edge:focus-visible{outline-offset:-4px}
.dragging,.dragging *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}
.foot{border-top:1px solid var(--line);justify-content:space-between;background:var(--paper)}
.counter{font:15px/1.3 Georgia,"Times New Roman",serif;letter-spacing:.1em;font-variant-numeric:tabular-nums;color:#586258}
.counter .sep{color:#9b9f95;padding:0 .42em}
.nav{display:flex;align-items:center;gap:10px}
.foot button{min-height:42px;min-width:48px;font-size:14px;border:0;background:none;color:var(--green);padding:6px 8px;text-underline-offset:5px}
dialog{background:var(--paper);color:var(--ink);max-width:min(90vw,390px);border:1px solid var(--line);padding:28px;border-radius:2px}
dialog::backdrop{background:#18251d38}
dialog h2{font:600 20px var(--serif);color:var(--green);margin:0 0 14px}
dialog p{font-size:15px;line-height:1.85;margin:9px 0}
dialog button{font-size:14px;background:transparent;padding:6px 14px;border:1px solid var(--line);margin-top:10px}
.sr{position:absolute;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:620px){.reader{grid-template-rows:51px minmax(0,1fr) calc(53px + env(safe-area-inset-bottom))}.foot{padding-bottom:env(safe-area-inset-bottom)}.page{width:calc(100% - 56px)}.quote{font-size:clamp(18px,5.4vw,22px);line-height:1.85}.mast{gap:13px}.brand{font-size:28px}.tab{padding-left:13px}.lead-inner{padding-block:18px 21px}h1{font-size:21px;margin-bottom:12px}.excerpt::before{left:-13px}.tail{padding-top:22px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}

.reader{position:relative;height:clamp(340px,72vh,770px);height:clamp(340px,72dvh,770px);min-height:0;grid-template-rows:minmax(0,1fr) auto}
.foot{min-height:48px;padding:2px clamp(15px,3vw,42px);border-bottom:1px solid var(--line);gap:7px}
.foot .help{margin:0 auto 0 0}
.paper-title{display:none}
.open .paper-title{display:block;position:sticky;top:0;z-index:1;background:var(--paper);padding:16px 0 10px;margin:0;font:600 24px/1.5 var(--serif)}
.paper-title a{color:var(--green);text-decoration:none}
.paper-title a:hover{text-decoration:underline;text-underline-offset:.18em}
.open .lead{min-height:max(0px,calc(var(--anchor) - var(--title-h)))}
.open .tail{min-height:calc(var(--paper-height) - var(--anchor))}
.lead-inner{padding:8px 0 24px}
.quote{color:var(--ink)}
.blank{margin:0;text-align:center;padding-top:var(--anchor);font:15px var(--sans);color:var(--muted)}
button:disabled{opacity:.4;cursor:default}
.issue:empty{display:none}.issue{margin:0;padding:5px 12px;font:14px var(--sans);color:var(--ink)}
.issue button{margin-left:8px;font:inherit;color:var(--green);background:none;border:0;text-decoration:underline}
@media(max-width:620px){.reader{height:clamp(310px,68dvh,640px)}.open .paper-title{font-size:20px}}

/* Quiet Instruments — contemplative profile */
:host{
  --serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif);
  --sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);
  color:var(--ink);
}
.reader{height:clamp(340px,calc(100dvh - var(--vv-viewport-offset,148px)),860px);grid-template-rows:minmax(0,1fr) auto auto;background:var(--paper)}
.desk{background:var(--paper)}
.sheet{border-right:0}
.viewport{inset:0 12px 0 0}
.page{width:min(var(--vds-interface-profiles-contemplative-measure,600px),calc(100% - 96px));line-break:strict;text-align:start}
.quote{font:400 var(--vds-interface-profiles-contemplative-passage,20px)/1.95 var(--serif);letter-spacing:.02em}
.context{font:400 var(--vds-interface-profiles-contemplative-body,17px)/1.95 var(--serif);letter-spacing:.02em}
.context p+p{margin-top:12px}
.open .paper-title{font:400 22px/1.6 var(--serif);padding:24px 0 16px}
.quote:hover{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px}
.foot{background:var(--paper);min-height:64px;border:0;padding:8px 24px;position:relative;justify-content:center;gap:8px}
.foot .help{position:absolute;left:14px;display:grid;place-items:center;width:44px;min-width:44px;height:44px;margin:0;padding:0;border-radius:50%;color:var(--muted)}
.foot button{min-height:44px;font:500 14px/1.4 var(--sans)}
.nav{gap:8px}
.nav button{border:0;border-radius:var(--vds-interface-radius-tab,999px);padding:8px 16px;background:#DCE4D4;color:var(--ink);white-space:nowrap}
.nav button:not(:disabled):hover{background:var(--green);color:#fff;text-decoration:none}
#shuffle{min-width:44px;width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%}
#shuffle[aria-busy=true] svg{opacity:.5}
.edge::after{background:linear-gradient(to right,#84988955,#DCE4D4 3px,#F5F5ED);width:8px}
.edge:hover::after,.edge:focus-visible::after{width:12px}
.open .excerpt::before{left:-24px}
dialog{border-radius:var(--vds-interface-radius-panel,16px);border:0;padding:24px;font-family:var(--sans)}
dialog h2{font:500 20px/1.4 var(--sans)}
dialog button{min-height:44px;border-radius:var(--vds-interface-radius-input,8px);border-color:var(--muted)}
@media(max-width:620px){
  .reader{height:clamp(340px,calc(100dvh - var(--vv-viewport-offset,170px)),720px)}
  .page{width:calc(100% - 56px)}
  .quote{font-size:var(--vds-interface-profiles-contemplative-mobilePassage,18px)}
  .context{font-size:var(--vds-interface-profiles-contemplative-mobileBody,16px)}
  .open .paper-title{font-size:20px}
  .open .excerpt::before{left:-12px}
  .foot{padding:8px 12px;justify-content:space-between}
  .foot .help{position:static;margin-left:-10px}
  .nav{gap:4px}.nav button{padding-inline:10px}
}


/* Shared reading surface: no remount or position change when illumination changes. */
:host{--paper:var(--vv-paper);--ink:var(--vv-ink);--green:var(--vv-action);--muted:var(--vv-muted);--line:var(--vv-rule);color-scheme:inherit}
.mast{background:var(--vv-raised)}
.counter{color:var(--vv-muted)}.counter .sep{color:var(--vv-control)}
.nav button{background:var(--vv-sage);color:var(--vv-ink)}
.nav button:not(:disabled):hover{background:var(--vv-action);color:var(--vv-on-active)}
.edge::after{background:linear-gradient(to right,var(--vv-rule),var(--vv-sage) 3px,var(--vv-paper))}
/* Full screen: native first, a viewport dialog where it is unavailable. */
#full{position:absolute;right:24px;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted)}
#full:hover{background:var(--vv-sage)}
@media(max-width:620px){#full{position:static;flex:none}}
#full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
#expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--paper);overflow:hidden;overscroll-behavior:contain}
/* Side chevrons: the same turn as dragging the paper, offered at both edges. */
.side{position:absolute;top:50%;z-index:2;width:44px;height:44px;margin-top:-22px;padding:0;border:0;border-radius:50%;background:none;color:var(--muted);display:grid;place-items:center;touch-action:pan-y pinch-zoom}
.side-prev{left:clamp(8px,2.2vw,32px)}
.side-next{right:clamp(8px,2.2vw,32px)}
.side svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.side-prev svg{transform:scaleX(-1)}
.side:not(:disabled):hover{background:var(--vv-sage);color:var(--ink)}
.side:disabled{opacity:.25}
@media(max-width:620px){
  .side{width:28px;height:64px;margin-top:-32px;border-radius:8px}
  .side-prev{left:0}.side-next{right:0}
  .side svg{width:20px;height:20px}
}
/* Typeface: the reader sends the paper to the next face with one icon. No list, no card. */
:host{--mincho:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif)}
#face{position:absolute;right:76px;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted);font:400 18px/1 var(--serif)}
#face:hover{background:var(--vv-sage);color:var(--ink);text-decoration:none}
#face[aria-busy=true]{opacity:.55}
.foot .faces{position:absolute;right:122px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:2px;font-size:15px;line-height:1.4;color:var(--muted);white-space:nowrap}
.foot .faces[hidden]{display:none}
.foot #face-keep{width:44px;min-width:44px;height:44px;min-height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted)}
.foot #face-keep:hover{background:var(--vv-sage);color:var(--ink);text-decoration:none}
#face-keep svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linejoin:round}
#face-keep[aria-pressed=true]{color:var(--green)}
#face-keep[aria-pressed=true] svg{fill:currentColor}
@media(max-width:620px){#face{position:static;flex:none}.foot .faces{right:12px;top:auto;bottom:calc(100% + 6px);transform:none;padding:0 2px 0 14px;background:var(--paper);border:1px solid var(--line);border-radius:999px}}
#expanded::backdrop{background:var(--paper)}
.reader.big{box-sizing:border-box;width:100%;height:100%;max-height:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
:focus-visible{outline-color:var(--vv-focus)}

`;
const n='\n';
const chevron=()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:'M9.5 5.5l6.5 6.5-6.5 6.5'}));
function Reader(){
  return [
    h('style',{key:'css'},style),
    h('dialog',{key:'expanded',id:'expanded','aria-label':'試読の全画面表示'}),
    h('section',{key:'reader',className:'reader'},
      h('div',{className:'desk'},
        h('div',{className:'viewport',id:'viewport'},h('div',{className:'track',id:'track'})),
        h('button',{className:'edge',id:'edge',tabIndex:-1,'aria-hidden':'true',title:'次の記事へ'}),
        h('button',{className:'side side-prev',id:'side-prev',type:'button','aria-label':'前の記事へ',title:'前の記事へ'},chevron()),
        h('button',{className:'side side-next',id:'side-next',type:'button','aria-label':'次の記事へ',title:'次の記事へ'},chevron())),
      n,
      h('div',{className:'issue',id:'issue',role:'status'}),
      h('footer',{className:'foot'},
        h('button',{className:'help',id:'help','aria-haspopup':'dialog','aria-label':'操作方法',title:'操作方法'},
          h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('circle',{cx:12,cy:12,r:8.5}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:12,cy:7.8,r:.6,fill:'currentColor'}))),
        h('nav',{className:'nav','aria-label':'記事を送る'},
          h('button',{id:'prev'},'← 前へ'),
          h('button',{id:'shuffle',type:'button','aria-label':'別の記事をランダムに表示',title:'別の記事をランダムに表示'},
            h('svg',{width:'20',height:'20',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:'1.7',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},
              h('path',{d:'M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c4 0 8-12 12-12h3m-4-4 4 4-4 4'}))),
          h('button',{id:'next'},'次へ →')),
        h('button',{id:'face',type:'button'},h('span',{'aria-hidden':'true'},'あ')),
        h('button',{id:'full',type:'button'}),
        h('div',{className:'faces',id:'faces',hidden:true},
          h('span',{id:'face-name','aria-hidden':'true'}),
          h('button',{id:'face-keep',type:'button','aria-pressed':'false'},
            h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:'M7.5 4.5h9v15l-4.5-3.6-4.5 3.6z'}))))),
      n),
    n,
    h('div',{key:'notice',className:'sr','aria-live':'polite',id:'notice'}),
    n,
    h('dialog',{key:'guide',id:'guide'},
      h('h2',null,'試読の操作'),
      h('p',null,'一節を押すと、題名と前後の文章が現れます。もう一度押すと、一節だけに戻ります。'),
      h('p',null,'紙を左に送ると次の記事へ、右に送ると前の記事へ。途中で手を戻して離すと、元の紙面に戻ります。'),
      h('p',null,'トラックパッドの横スクロール、左右の矢印キー、紙面の左右の「<」「>」、画面下の「前へ」「次へ」でも送れます。中央の矢印アイコンで別の記事をランダムに表示します。'),
      h('p',null,'右下の「あ」を押すたびに、本文の書体が次へ替わります。十で一巡します。替えたあとに名前の横に出るしおりの印を押すと、次からその書体で開きます。'),
      h('form',{method:'dialog'},h('button',null,'閉じる'))),
    n,
  ];
}
export function mountReader(body,pages,context){
  const frame=()=>{
    const host=body.ownerDocument.createElement('section');
    host.className='vivia-shidoku';host.setAttribute('aria-label','試読の紙面');body.replaceChildren(host);
    const root=host.attachShadow({mode:'open'}),paper=createRoot(root);
    flushSync(()=>paper.render(h(Reader)));
    // The scene moves the guide into the paper and, for the whole screen, the paper into its dialog.
    // Everything is put back where React drew it before the frame is taken away.
    const drawn=[...root.childNodes];
    context.signal.addEventListener('abort',()=>{root.replaceChildren(...drawn);paper.unmount()},{once:true});
    return {host,root};
  };
  return readerScene(body,pages,context,frame);
}
