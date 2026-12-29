export const sheet = `
:host{display:block;min-width:0;--red:#913b27}
*{box-sizing:border-box}
.seams{padding:var(--vv-head-inset,8px) var(--vv-padding,16px) 0;color:var(--vv-ink);font:16px/1.6 var(--vv-sans)}
.actions,.foot,.dialogbar,.ctl,.icon,.pairhead{display:flex;align-items:center}
button,input{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:transparent;min-height:44px;padding:0 14px;border-radius:30px;font-size:14px}
button:hover:not(:disabled){background:var(--vv-sage)}
button:disabled{opacity:.42;cursor:default}
button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid var(--vv-focus,var(--vv-muted));outline-offset:2px}
button svg,.src svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle}
.icon{width:44px;min-width:44px;justify-content:center;padding:0}
#scroll{background:var(--vv-sage);overflow-x:auto;scrollbar-width:none;position:relative;overscroll-behavior-x:contain;isolation:isolate}
#strip{width:100%;height:clamp(338px,min(41vw,51vh),640px);position:relative;overflow:hidden;touch-action:pan-x pan-y pinch-zoom}
#land{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#strip .seam-piece{position:absolute;display:block;top:0;bottom:0;z-index:2;outline-offset:-7px;border-radius:0;padding:0;min-height:0}
#strip .seam-piece:hover{background:transparent}
#strip .seam-piece:focus-visible{outline:3px solid #fff}
.leaf{font:500 clamp(15px,1.17vw,19px)/1.45 var(--vv-serif);letter-spacing:.06em;color:#232b23;position:absolute;left:50%;writing-mode:vertical-rl;text-orientation:mixed;white-space:nowrap;padding:12px 5px;transform:translateX(-50%) rotate(var(--angle));max-height:none;filter:drop-shadow(0px 1px 3px #140f0966)}
.leaf:before{content:"";position:absolute;inset:0;z-index:-1;background:#fcf9efef;clip-path:polygon(0 0.3%,23% 0.7%,45% 0,100% .2%,99% 27%,100% 80%,99% 100%,77% 99.7%,23% 100%,1% 99.6%,0 67%,1.5% 42%)}
.seam-piece:hover .leaf:before,.seam-piece:focus-visible .leaf:before{background:white}
.seam-piece[aria-pressed=true] .leaf:before{background:#fffdf3}
.seam-piece[aria-pressed=true] .leaf:after{content:'';height:2px;position:absolute;bottom:5px;left:calc(50% - 6px);width:12px;background:var(--red)}
#strip .seam-joint{position:absolute;z-index:3;width:46px;height:100%;top:0;transform:translateX(-50%);padding:0;border-radius:0}
#strip .seam-joint:hover{background:transparent}
#strip .seam-joint:hover:not([aria-pressed=true]){background:linear-gradient(90deg,transparent,#fffdf34d,transparent)}
#strip .seam-joint:focus-visible{outline:3px solid #fff;outline-offset:-3px;box-shadow:inset 0 0 0 6px #192822}
.seam-piece.open .leaf{display:none}
#meet{position:absolute;inset:0;z-index:2;pointer-events:none}
.meet{position:absolute;margin:0;overflow:hidden;font:400 clamp(15px,1.2vw,17px)/1.75 var(--vv-serif);letter-spacing:.02em;color:#1f2620;overflow-wrap:anywhere;white-space:pre-line}
.meet.tail{display:flex;flex-direction:column;justify-content:flex-end;text-align-last:right}
.meet.tail.cut{-webkit-mask:linear-gradient(transparent,#000 2.2lh);mask:linear-gradient(transparent,#000 2.2lh)}
.meet.lead.cut{-webkit-mask:linear-gradient(#000 calc(100% - 2.2lh),transparent);mask:linear-gradient(#000 calc(100% - 2.2lh),transparent)}
#lines.whole .bare .seam-text{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.meet.lead.fresh{animation:arrive .42s ease-out}
@keyframes arrive{from{opacity:0}}
@media(prefers-reduced-motion:reduce){.meet.lead.fresh{animation:none}}
#said{min-height:1.6em;margin:8px 0 0;text-align:center}
.hand{width:100%;min-height:240px;font:14px/1.7 var(--vv-sans);border:1px solid #6a7e6e;border-radius:8px;padding:10px 12px;background:white;resize:vertical}
.srcrow{display:flex;align-items:center;gap:6px;min-width:0}
#lines.two .textpiece:first-child .srcrow{justify-content:flex-end}
#lines.two .textpiece:first-child .src{text-align:right}
#bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 6px;border-bottom:1px solid #84988956}
.segment{display:flex;align-items:center;gap:2px;border:1px solid #849889;border-radius:40px;padding:2px}
.segment button{padding:0 18px;white-space:nowrap}
.segment button[aria-pressed=true]{background:var(--vv-active);color:white;font-weight:600}
.segment button[aria-pressed=true]:hover{background:var(--vv-forest)}
.segment .icon{padding:0}
.caption{font:400 13px/1.6 var(--vv-sans);color:var(--vv-muted)}
.ctl{gap:14px}
.actions{gap:5px}
.cta{background:var(--vv-active);color:white;display:inline-flex;gap:7px;align-items:center;justify-content:center}
.cta:hover:not(:disabled){background:var(--vv-forest)}
.secondary{border:1px solid var(--vv-control)}
#read{padding:15px clamp(14px,3vw,56px) 26px;max-width:1130px;margin:auto}
.pairhead{justify-content:center;gap:15px;text-align:center;min-height:35px;margin:0 auto 12px;font-size:13px}
#kind{display:inline-flex;align-items:center;gap:9px;color:var(--vv-muted)}
#kind b{font-weight:500;color:var(--red)}
#kind i{height:12px;border-left:1px solid var(--vv-rule)}
#lines{display:grid;grid-template-columns:1fr 1fr;gap:clamp(30px,7vw,100px);position:relative}
#lines.two{gap:clamp(20px,4vw,56px)}
#lines.one{display:block;max-width:660px;margin:0 auto}
.textpiece{min-width:0;display:flex;flex-direction:column;gap:11px}
.textpiece p{margin:0;font:400 20px/1.9 var(--vv-serif);letter-spacing:.025em;overflow-wrap:anywhere;white-space:pre-line;text-wrap:pretty}
.src{display:inline-flex;max-width:100%;align-items:baseline;gap:5px;width:fit-content;color:var(--vv-muted);font-size:13px;line-height:1.6;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;padding:6px 0;overflow-wrap:anywhere}
.src svg{width:13px;height:13px;align-self:center;flex-shrink:0}
.src:hover{color:var(--red)}
.foot{padding:12px 8px 14px;justify-content:space-between;gap:12px}
.foot button{display:inline-flex;align-items:center;gap:8px}
#mist{width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#f5f5ede6;position:absolute;top:0;left:0;flex-direction:column;gap:16px;text-align:center}
#mist p{margin:0;font:20px/1.75 var(--vv-serif)}
[hidden]{display:none!important}
dialog{width:min(670px,calc(100vw - 24px));padding:0;max-height:min(90dvh,880px);overflow:auto;overscroll-behavior:contain;border:1px solid #687a6b6b;border-radius:16px;color:var(--vv-ink);background:var(--vv-paper);box-shadow:0 15px 60px #10211538}
dialog::backdrop{background:#10201577}
.modalbody{padding:0 clamp(18px,4vw,36px) 24px}
.dialogbar{padding:12px 16px 12px clamp(18px,4vw,36px);justify-content:space-between;gap:8px;position:sticky;top:0;z-index:5;background:var(--vv-paper)}
dialog h2,dialog h3{margin:0;line-height:1.6}
dialog h2{font:500 23px/1.55 var(--vv-serif)}
dialog h3{font-size:16px;margin-top:1.6em}
dialog p{margin:6px 0 16px;line-height:1.95;overflow-wrap:anywhere}
dialog li{margin:6px 0;line-height:1.7}
dialog a{text-underline-offset:3px;overflow-wrap:anywhere}
.dialogbar button{flex:none}
#query{width:100%;font-size:16px;min-height:46px;border:1px solid #6a7e6e;background:white;border-radius:8px;padding:8px 12px}
#list{margin:10px 0}
.choice{display:block;border-radius:0;border-top:1px solid #84988966;text-align:left;overflow-wrap:anywhere;width:100%;padding:14px 8px 15px}
.choice .frag{display:block;font:18px/1.7 var(--vv-serif)}
.choice small{display:block;margin-top:4px;font-size:13px;line-height:1.6;color:var(--vv-muted)}
.noresults{padding:18px 0}
.seams.big #strip{height:clamp(330px,58dvh,720px)}
#bar{flex-wrap:wrap}
#scroll::-webkit-scrollbar{display:none}
#guide{font-size:12px}
#kind{flex-wrap:wrap;justify-content:center}
#erase{color:var(--vv-muted);font-size:13px;text-decoration:underline;text-underline-offset:4px}
@media(max-width:880px){
  #bar{gap:6px;padding-inline:0}
  #guide{display:none}
  .segment button{padding-inline:13px}
  #lines{gap:32px}
  .seams{padding-inline:8px}
  .textpiece p{font-size:18px}
}
@media(max-width:680px){
  .segment button{font-size:13px;padding-inline:9px}
  #strip{height:clamp(340px,52svh,480px)}
  .actions .cta{padding:0 10px;font-size:13px;gap:4px}
  .actions .cta svg{width:15px}
  .actions{gap:0}
  #lines{display:flex;flex-direction:column;gap:16px}
  #lines.two:before{display:none}

  #read{padding:6px 10px 15px}
  .pairhead{margin-bottom:4px;gap:4px}
  .textpiece{gap:3px}
  .textpiece p{line-height:1.8}
  .foot{flex-wrap:wrap;gap:0}
  .foot button{padding-inline:0}
  .caption{font-size:12px}
  .foot .caption{flex-basis:100%}
  #kind{font-size:12px;gap:4px}
  #kind i{display:none}
  .src{padding:8px 0 12px}
}
@media(max-width:470px){
  #bar{justify-content:center}
  .segment button{padding-inline:8px}
  .actions .cta{padding-inline:9px}
  .actions #undo:not([hidden])+.cta svg{display:none}
}
@media(max-width:385px){
  .actions .cta svg{display:none}
  .pairhead{gap:0}
}
`;
