export const STYLE=`
.zenji{font-family:var(--vv-sans,system-ui,sans-serif);color:var(--vv-ink,#263d30);min-width:0;margin:0 auto;max-width:1320px;padding:0 var(--vv-padding,12px) 24px}
.zenji *{box-sizing:border-box}
.zenji-head{height:var(--vv-head-row,44px);display:flex;align-items:center;gap:var(--vv-head-gap,8px);padding:0 var(--vv-head-inset,8px);margin-bottom:8px}
.zenji-head h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.zenji-head p{margin:0;flex:1;min-width:0;font:var(--vv-head-text,12px/1.5 sans-serif);color:var(--vv-head-ink,var(--vv-muted));font-variant-numeric:tabular-nums}
.zenji-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer;-webkit-tap-highlight-color:transparent}
.zenji-icon svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.zenji-icon[aria-pressed=true]{background:var(--vv-sage)}
.zenji-sound [data-off],.zenji-sound[aria-pressed=true] [data-off]{display:none}
.zenji-sound[aria-pressed=false] [data-on]{display:none}
.zenji-sound[aria-pressed=false] [data-off]{display:inline}
.zenji-sound[aria-pressed=true]{background:none}
.zenji-pace[aria-pressed=true]{background:none}
.zenji-pace [data-day]{display:none}
.zenji-pace[aria-pressed=true] [data-day]{display:inline}
.zenji-pace[aria-pressed=true] [data-all]{display:none}
.zenji-play{margin:0 -8px 0 -12px}
.zenji-play [data-go]{fill:currentColor}
.zenji-play [data-halt],.zenji-play[aria-pressed=true] [data-go]{display:none}
.zenji-play[aria-pressed=true] [data-halt]{display:inline}
.zenji-play:disabled{opacity:.35;cursor:default}
@media(hover:hover){.zenji-icon:hover{background:var(--vv-field,transparent)}}
button:focus-visible,input:focus-visible,a:focus-visible,canvas:focus-visible{outline:2px solid var(--vv-focus,#354c3d);outline-offset:2px}
.zenji-stage{position:relative;height:clamp(360px,62vh,640px);border-radius:4px;overflow:hidden;background:var(--zenji-ground,#071226)}
.zenji-stage canvas{display:block;width:100%;height:100%;touch-action:manipulation;cursor:pointer;transition:opacity .5s ease}
.zenji-stage canvas[data-ready=false]{opacity:0}
.zenji-sheet{position:absolute;top:12px;right:12px;width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:color-mix(in srgb,var(--vv-paper,#f5f5ed) 94%,transparent);box-shadow:0 12px 40px rgba(4,10,22,.4);font-size:12px;line-height:1.6;color:var(--vv-muted)}
.zenji-sheet p{margin:4px 0;font-variant-numeric:tabular-nums}
.zenji-sheet .zenji-title{font:500 14px/1.7 var(--vv-serif,serif);color:var(--vv-ink);overflow-wrap:anywhere}
.zenji a{color:var(--vv-ink);text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px}
.zenji-close{position:absolute;top:2px;right:2px}
.zenji-plate{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin:0;padding:9px 12px;background:#0e1012;color:#d6d8d6;font-size:12px;line-height:1.6;border-radius:0 0 4px 4px}
.zenji-plate b{font-weight:500;font-size:13px}
.zenji-plate span{color:#9a9e9f;font-variant-numeric:tabular-nums}
.zenji-plate span:last-child{margin-left:auto}
.zenji-time{display:flex;align-items:center;gap:12px;margin-top:8px;padding:0 var(--vv-head-inset,8px);font-size:11px;color:var(--vv-muted);font-variant-numeric:tabular-nums}
.zenji-band{position:relative;flex:1;min-width:0;height:44px}
.zenji-band canvas{position:absolute;left:0;top:13px;width:100%;height:18px}
.zenji-band input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.zenji-band:focus-within{outline:2px solid var(--vv-focus,#354c3d);outline-offset:2px;border-radius:6px}
.zenji-note{margin:6px var(--vv-head-inset,8px) 0;font-size:12px;line-height:1.7;color:var(--vv-muted);max-width:60em}
/* Enlarged, the surface is the whole screen, edge to edge. The head, the plate and the band of days
   lie on it, on a veil of the plate's own dark; the long note is left to the ordinary view. */
.zenji.big{position:relative;padding:0}
.zenji.big .zenji-stage{height:100dvh;border-radius:0}
.zenji.vv-full-bleed.big .zenji-head.vv-full-head{height:auto;min-height:calc(52px + env(safe-area-inset-top));padding-bottom:22px;background:linear-gradient(rgba(14,16,18,.82) 34%,transparent)}
.zenji.big .zenji-time{position:absolute;z-index:5;left:0;right:0;bottom:0;margin:0;padding:0 max(18px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:rgba(14,16,18,.82);color:#d6d8d6}
.zenji.big .zenji-time .zenji-icon{color:#d6d8d6}
.zenji.big .zenji-plate{position:absolute;z-index:5;left:0;right:0;bottom:calc(52px + env(safe-area-inset-bottom));padding:26px max(18px,env(safe-area-inset-right)) 8px max(18px,env(safe-area-inset-left));border-radius:0;background:linear-gradient(transparent,rgba(14,16,18,.82) 62%)}
.zenji.big .zenji-note{display:none}
.zenji.big .zenji-sheet{top:calc(56px + env(safe-area-inset-top));max-height:calc(100% - 180px)}
[hidden]{display:none!important}
@media(max-width:700px){.zenji{padding:0 2px 16px}.zenji-stage{height:clamp(340px,58vh,560px)}.zenji-sheet{top:auto;bottom:10px;right:10px;left:10px;width:auto;max-height:55%}.zenji-plate span:last-child{margin-left:0}.zenji.big .zenji-sheet{top:auto;bottom:calc(124px + env(safe-area-inset-bottom))}}
@media(prefers-reduced-motion:reduce){.zenji-stage canvas{transition:none}}
`;
