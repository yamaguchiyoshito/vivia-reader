export const STYLE=`
.maze{font-family:var(--vv-sans,system-ui,sans-serif);color:var(--vv-ink,#263d30);min-width:0;margin:0 auto;max-width:1320px;padding:0 var(--vv-padding,12px) 24px}
.maze *{box-sizing:border-box}
.maze-head{height:var(--vv-head-row,44px);display:flex;align-items:center;gap:var(--vv-head-gap,8px);padding:0 var(--vv-head-inset,8px);margin-bottom:8px}
.maze-head h2,.maze-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.maze-head p{margin:0;flex:1;min-width:0;font:var(--vv-head-text,12px/1.5 sans-serif);color:var(--vv-head-ink,var(--vv-muted));font-variant-numeric:tabular-nums}
.maze-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer;-webkit-tap-highlight-color:transparent}
.maze-icon svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.maze-icon:disabled{opacity:.35;cursor:default}
@media(hover:hover){.maze-icon:not(:disabled):hover{background:var(--vv-field,transparent)}}
.maze :is(button,a):focus-visible{outline:2px solid var(--maze-focus,var(--vv-focus,#354c3d));outline-offset:2px}
.maze-stage{position:relative;height:clamp(420px,68vh,720px);border-radius:4px;overflow:hidden;background:var(--maze-ground,#0e1713);touch-action:none;cursor:grab}
.maze-stage.held{cursor:grabbing}
.maze-stage canvas{position:absolute;inset:0;display:block;width:100%;height:100%;transition:opacity .5s ease}
.maze-stage canvas[data-ready=false]{opacity:0}
.maze-layer{position:absolute;inset:0;pointer-events:none;transition:opacity .5s ease}
canvas[data-ready=false]+.maze-layer{opacity:0}
.maze-room,.maze-door{position:absolute;left:0;top:0;margin:0;border:0;background:none;font:inherit;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent;will-change:transform,opacity}
.maze-room{display:grid;place-items:center;padding:6px 12px;border-radius:6px;font-family:var(--vv-serif,serif);line-height:1.5;text-align:center;overflow:hidden}
.maze-room span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--maze-lines,4);overflow:hidden;overflow-wrap:anywhere}
.maze-door{display:grid;place-items:center;min-width:46px;min-height:46px;padding:0 6px;border-radius:22px;font:500 15px/1 var(--vv-serif,serif);color:var(--maze-door);white-space:nowrap}
@media(hover:hover){.maze-door:hover{text-decoration:underline;text-underline-offset:4px}}
.maze-scar{position:absolute;left:0;top:0;font:13px/1 var(--vv-serif,serif);color:var(--maze-scar);white-space:nowrap;will-change:transform}
.maze-sheet{position:absolute;top:12px;right:12px;width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:14px 44px 12px 16px;border-radius:12px;background:color-mix(in srgb,var(--vv-paper,#f5f5ed) 95%,transparent);box-shadow:0 12px 40px rgba(4,10,8,.35);font-size:12px;line-height:1.6;color:var(--vv-muted);cursor:auto}
.maze-sheet p{margin:4px 0;font-variant-numeric:tabular-nums}
.maze-sheet .maze-title{font:500 14px/1.7 var(--vv-serif,serif);color:var(--vv-ink);overflow-wrap:anywhere}
.maze-sheet a,.maze-sheet .maze-act{color:var(--vv-ink);text-decoration:underline;text-underline-offset:3px;display:inline-flex;align-items:center;min-height:44px}
.maze-sheet .maze-act{padding:0;border:0;background:none;font:inherit;cursor:pointer}
.maze-close{position:absolute;top:2px;right:2px}
.maze-sheet .maze-act{display:flex;text-align:left;overflow-wrap:anywhere}
.maze-sheet .maze-kept{margin-top:14px}
.maze-hand{display:block;width:100%;height:160px;margin-top:6px;padding:8px;border:0;border-radius:6px;background:color-mix(in srgb,var(--vv-muted,#6b7a70) 10%,transparent);font:12px/1.6 inherit;color:var(--vv-ink);resize:vertical}
.maze-note{margin:12px 0 0;padding:0 var(--vv-head-inset,8px);max-width:70ch;font-size:12px;line-height:1.8;color:var(--vv-muted)}
@media(max-width:520px){.maze-stage{height:clamp(420px,72vh,640px)}.maze-door{font-size:14px}}
@media(prefers-reduced-motion:reduce){.maze-stage canvas,.maze-layer{transition:none}}
.maze.big .maze-stage{border-radius:0}
`;
