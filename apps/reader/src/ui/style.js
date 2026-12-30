// The styles of the outer parts a screen repeats (VDS-UIX-006, 007): the head line, an icon button,
// the small sheet for one chosen thing, and the legend. No React here: a screen that still builds
// its own elements takes these by class name (vv-head, vv-icon, vv-sheet, vv-legend), and
// ./parts.js draws the same classes. A screen states only where it differs.
// Night tone. The day tone (vv-sheet-day) is the same shape on a light ground, for the sheets
// that hold more than a title and one line: the screen places it and adds only its own parts.
export const PARTS_CSS=`
.vv-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.vv-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.vv-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.vv-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.vv-icon svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.vv-sheet a:focus-visible,.vv-sheet button:focus-visible,.vv-icon:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.vv-sheet,.vv-legend{--sheet-bg:rgba(25,40,34,.94);--sheet-ink:#F1EEE5;--sheet-quiet:#B9C8AE;border-radius:8px;background:var(--sheet-bg);color:var(--sheet-ink)}
.vv-sheet{position:absolute;z-index:2;width:max-content;max-width:min(320px,calc(100% - 24px));padding:12px 44px 12px 14px}
.vv-sheet[hidden],.vv-legend[hidden]{display:none}
.vv-sheet b{display:block;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.vv-sheet span{display:block;margin-top:2px;font-size:12px;line-height:1.5;color:var(--sheet-quiet);font-variant-numeric:tabular-nums}
.vv-sheet a{display:inline-block;margin-top:6px;min-height:24px;font-size:12px;line-height:24px;color:var(--sheet-quiet);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.vv-sheet button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--sheet-quiet);cursor:pointer}
.vv-sheet svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.vv-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(360px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;font-size:12px;line-height:1.6}
.vv-legend dt{font-weight:600;white-space:nowrap}
.vv-legend dd{margin:0;color:var(--sheet-quiet)}
/* 昼の札 */
.vv-sheet-day{position:absolute;z-index:2;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.vv-sheet-day[hidden]{display:none}
.vv-sheet-day b{display:block;margin:0;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.vv-sheet-day time,.vv-sheet-day small,.vv-sheet-day i,.vv-sheet-day p{display:block;margin:2px 0 0;font-size:12px;line-height:1.5;font-style:normal;color:#46614C;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.vv-sheet-day a{display:inline-block;min-height:24px;margin-top:6px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;overflow-wrap:anywhere}
@media(forced-colors:active){.vv-icon:focus-visible{outline-color:Highlight}}
`;
