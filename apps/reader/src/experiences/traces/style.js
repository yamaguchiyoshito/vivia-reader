export const STYLE=`
.traces{font-family:var(--vv-sans,system-ui,sans-serif);color:var(--vv-ink,#263d30);min-width:0;margin:0 auto;max-width:1320px;padding:0 var(--vv-padding,12px) 24px}
.traces *{box-sizing:border-box}
.traces-head{height:var(--vv-head-row,44px);display:flex;align-items:center;gap:var(--vv-head-gap,8px);padding:0 var(--vv-head-inset,8px);margin-bottom:8px}
.traces-head h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.traces-head p{margin:0;flex:1;min-width:0;font:var(--vv-head-text,12px/1.5 sans-serif);color:var(--vv-head-ink,var(--vv-muted));font-variant-numeric:tabular-nums}
.traces-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer;-webkit-tap-highlight-color:transparent}
.traces-icon svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.traces-icon[aria-expanded=true]{background:var(--vv-sage)}
.traces-icon[aria-pressed=true]{background:var(--vv-sage)}
.traces-tone span{display:grid;gap:3px;width:17px}
.traces-tone i{display:block;height:3px;border-radius:2px}
.traces-play{margin:0 -8px 0 -12px}
.traces-play [data-go]{fill:currentColor;stroke-linejoin:round}
.traces-play [data-halt],.traces-play[aria-pressed=true] [data-go]{display:none}
.traces-play[aria-pressed=true] [data-halt]{display:inline}
.traces-play:disabled,.traces-repeat:disabled{opacity:.35;cursor:default}
.traces-repeat{margin:0 -8px 0 0}
.traces-repeat svg{stroke-linejoin:round}
.traces-repeat[aria-pressed=false]{color:var(--vv-muted)}
@media(hover:hover){.traces-icon:hover{background:var(--vv-field,transparent)}}
button:focus-visible,input:focus-visible,a:focus-visible,canvas:focus-visible{outline:2px solid var(--vv-focus,#354c3d);outline-offset:2px}
.traces-stage{position:relative;height:clamp(360px,62vh,640px);border-radius:4px;overflow:hidden;background:var(--traces-ground,#efede3)}
.traces-stage canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.traces-stage canvas[data-ready=false]{opacity:0}
.traces-stage canvas{transition:opacity .5s ease}
.traces-sheet,.traces-list{position:absolute;top:12px;right:12px;width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:14px 16px;border-radius:12px;background:color-mix(in srgb,var(--vv-paper,#f5f5ed) 94%,transparent);box-shadow:0 12px 40px rgba(16,28,22,.18);font-size:12px;line-height:1.6;color:var(--vv-muted)}
.traces-sheet h3{margin:0 0 4px;font:700 19px/1.5 var(--vv-serif,serif);color:var(--vv-ink)}
.traces-sheet p{margin:4px 0;font-variant-numeric:tabular-nums}
.traces-sheet .traces-page{margin-top:10px;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--vv-rule,#849889) 45%,transparent)}
.traces-sheet .traces-title{font:500 14px/1.7 var(--vv-serif,serif);color:var(--vv-ink);overflow-wrap:anywhere}
.traces a{color:var(--vv-ink);text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px;margin-right:12px}
.traces-settings{position:absolute;top:12px;right:12px;width:min(320px,calc(100% - 24px));padding:14px 16px;border-radius:12px;background:color-mix(in srgb,var(--vv-paper,#f5f5ed) 96%,transparent);box-shadow:0 12px 40px rgba(16,28,22,.18);font-size:12px;line-height:1.6;color:var(--vv-muted);display:grid;gap:10px}
.traces-option{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.traces-option strong{font-weight:500;font-size:14px;color:var(--vv-ink)}
.traces-picker{display:flex;gap:6px}
.traces-picker button{min-height:44px;padding:0 11px;border:1px solid color-mix(in srgb,var(--vv-rule,#849889) 60%,transparent);border-radius:6px;background:none;color:var(--vv-muted);font:inherit;font-size:13px;cursor:pointer}
.traces-picker button[aria-pressed=true]{color:var(--vv-on-active,#fff);background:var(--vv-action,#354c3d);border-color:transparent;text-decoration:underline;text-underline-offset:4px}
.traces-settings p{margin:0}
.traces-close{position:absolute;top:2px;right:2px}
.traces-list{left:12px;right:auto}
.traces-list ul{list-style:none;margin:0;padding:0}
.traces-list li button{display:flex;align-items:baseline;gap:10px;width:100%;min-height:44px;padding:4px 6px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.traces-list li button b{font:700 15px/1.4 var(--vv-serif,serif);color:var(--vv-ink)}
.traces-list li button span{flex:1}
.traces-list li button small{font-variant-numeric:tabular-nums}
.traces-list li button[aria-pressed=true]{background:var(--vv-sage)}
.traces-pages{margin:8px 0 0;padding:8px 0 0;border-top:1px solid color-mix(in srgb,var(--vv-rule,#849889) 45%,transparent)}
.traces-pages a{display:flex;min-height:44px;margin:0;font:500 13px/1.6 var(--vv-serif,serif);overflow-wrap:anywhere}
.traces-time{display:flex;align-items:center;gap:12px;margin-top:8px;padding:0 var(--vv-head-inset,8px);font-size:11px;color:var(--vv-muted);font-variant-numeric:tabular-nums}
.traces-band{position:relative;flex:1;min-width:0;height:44px}
.traces-band canvas{position:absolute;left:0;top:13px;width:100%;height:18px}
.traces-band input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.traces-band:focus-within{outline:2px solid var(--vv-focus,#354c3d);outline-offset:2px;border-radius:6px}
.traces-note{margin:6px var(--vv-head-inset,8px) 0;font-size:12px;line-height:1.7;color:var(--vv-muted);max-width:60em}
/* Enlarged, the surface is the whole screen, edge to edge. The head and the band of days lie on it,
   each on a veil of the ground's colour; the long note is left to the ordinary view. */
.traces.big{position:relative;padding:0}
.traces.big .traces-stage{height:100dvh;border-radius:0}
.traces.vv-full-bleed.big .traces-head.vv-full-head{height:auto;min-height:calc(52px + env(safe-area-inset-top));padding-bottom:22px;background:linear-gradient(var(--traces-ground,var(--vv-bg,#efede3)) 34%,transparent)}
.traces.big .traces-time{position:absolute;z-index:5;left:0;right:0;bottom:0;margin:0;padding:26px max(18px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:linear-gradient(transparent,var(--traces-ground,var(--vv-bg,#efede3)) 62%)}
.traces.big .traces-note{display:none}
.traces.big :is(.traces-sheet,.traces-list,.traces-settings){top:calc(56px + env(safe-area-inset-top));max-height:calc(100% - 136px)}
[hidden]{display:none!important}
@media(max-width:700px){.traces{padding:0 2px 16px}.traces-stage{height:clamp(340px,58vh,560px)}.traces-sheet{top:auto;bottom:10px;right:10px;left:10px;width:auto;max-height:55%}.traces-list{left:10px;right:10px;width:auto}.traces-settings{left:10px;right:10px;width:auto}.traces.big :is(.traces-list,.traces-settings){top:calc(68px + env(safe-area-inset-top))}.traces.big .traces-sheet{top:auto;bottom:calc(72px + env(safe-area-inset-bottom))}}
@media(prefers-reduced-motion:reduce){.traces-stage canvas{transition:none}}
`;
