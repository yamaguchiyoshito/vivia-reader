// 海線: the picture is the page. Words lie on the picture, small; the controls are icons.
export const STYLE=`
:host{display:block}
.sea{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.sea *{box-sizing:border-box}
.sea-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.sea-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.sea-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);color:var(--vv-head-ink,currentColor)}
.sea-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer}
.sea-head .sea-icon{margin-right:-10px;color:var(--vv-head-ink,currentColor)}
.sea-icon svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.sea-icon:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:-3px}
.sea-icon[hidden],.sea-card [hidden],.sea-tag[hidden],.sea-legend[hidden],.sea-sheet[hidden],.sea-train[hidden]{display:none}
.sea-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#263D30;color:#F5F5ED}
.sea.narrow .sea-stage{aspect-ratio:3/4}
.sea-stage:focus{outline:none}
.sea-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .9s ease}
.sea-stage canvas[data-ready="true"]{opacity:1}
/* The train itself is the way into the car. */
.sea-train{position:absolute;margin:0;padding:0;border:0;border-radius:8px;background:none;cursor:pointer}
.sea-train:focus-visible{outline:2px solid #F5F5ED;outline-offset:2px}
.sea-tools{position:absolute;top:4px;right:6px;display:flex;color:rgba(233,238,227,.86)}
.sea-play .halt,.sea-play[aria-pressed="true"] .go{display:none}
.sea-play[aria-pressed="true"] .halt{display:inline}
.sea-card{position:absolute;left:20px;bottom:14px;max-width:46%;font:12px/1.5 system-ui,sans-serif;pointer-events:none}
.sea-card a,.sea-card button{pointer-events:auto}
.sea.narrow .sea-card{left:14px;max-width:calc(100% - 28px)}
.sea-card p{margin:0}
.sea-card .n{color:rgba(233,238,227,.74)}
.sea-card .t{margin-top:2px;font:19px/1.5 "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;overflow-wrap:anywhere}
.sea.narrow .sea-card .t{font-size:16px}
.sea-card .s{margin-top:4px;line-height:1.6;color:rgba(233,238,227,.64)}
.sea-acts{display:flex;flex-wrap:wrap;gap:0 18px;margin-top:2px;font-size:13px}
.sea-acts a,.sea-acts button{display:inline-flex;align-items:center;min-height:44px;min-width:44px;margin:0;padding:0;border:0;background:none;color:#F5F5ED;font:inherit;text-decoration:underline;text-decoration-color:rgba(245,245,237,.5);text-underline-offset:6px;cursor:pointer}
.sea-acts a:focus-visible,.sea-acts button:focus-visible,.sea-tag a:focus-visible,.sea-sheet a:focus-visible{outline:2px solid #F5F5ED;outline-offset:2px;border-radius:2px}
.sea-tag,.sea-legend,.sea-sheet{position:absolute;z-index:2;border-radius:8px;background:rgba(24,37,32,.94);color:#F1EEE5;font:12px/1.6 system-ui,sans-serif}
.sea-tag{width:max-content;max-width:min(300px,calc(100% - 24px));padding:10px 14px 2px}
.sea-tag b{display:block;font:500 15px/1.45 "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;overflow-wrap:anywhere}
.sea-tag span{display:block;color:#B9C8AE}
.sea-tag a,.sea-sheet a{display:inline-flex;align-items:center;min-height:44px;color:#F1EEE5;text-underline-offset:3px}
.sea-legend{top:50px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(420px,calc(100% - 24px));max-height:calc(100% - 62px);overflow:auto;margin:0;padding:12px 14px}
.sea-legend dt{font-weight:600;white-space:nowrap}
.sea-legend dd{margin:0;color:#B9C8AE}
.sea-sheet{left:12px;bottom:12px;width:min(420px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 16px 6px}
.sea-sheet h3{margin:0 0 2px;font:600 12px/1.6 system-ui,sans-serif;color:#B9C8AE}
.sea-sheet ol,.sea-sheet ul{margin:0 0 8px;padding:0;list-style:none}
.sea-sheet li{display:grid;grid-template-columns:5.5em minmax(0,1fr);align-items:baseline;gap:0 8px}
.sea-sheet li span{color:#B9C8AE}
.sea-sheet a{font:14px/1.45 "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;overflow-wrap:anywhere}
.sea-sheet button{position:sticky;top:0;float:right}
.sea-sheet textarea{box-sizing:border-box;display:block;width:100%;min-height:11em;margin:4px 0 8px;padding:8px;border:1px solid rgba(241,238,229,.3);border-radius:4px;background:none;color:#F1EEE5;font:13px/1.6 system-ui,sans-serif}
.sea-copy[aria-disabled="true"]{opacity:.42;cursor:default}
@media(prefers-reduced-motion:reduce){.sea-stage canvas{transition:none}}
@media(forced-colors:active){.sea-icon:focus-visible,.sea-train:focus-visible{outline-color:Highlight}}
`;
