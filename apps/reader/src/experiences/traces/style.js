export const STYLE=`
.traces{font-family:var(--vv-sans,system-ui,sans-serif);color:var(--vv-ink,#263d30);min-width:0;margin:0 auto;max-width:1320px;padding:0 var(--vv-padding,12px) 24px}
.traces *{box-sizing:border-box}
.traces-head{height:var(--vds-interface-view-head-height,44px);display:flex;align-items:center;gap:8px;padding:0 8px;margin-bottom:8px}
.traces-head h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.traces-head p{margin:0;flex:1;font-size:12px;line-height:1.5;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
button,input{font:inherit;color:inherit;min-height:44px}
button{background:transparent;border:1px solid var(--vv-rule,#b8c2b7);border-radius:22px;padding:6px 12px;cursor:pointer}
button[aria-pressed=true],button[aria-current=true]{background:var(--vv-action,#354c3d);color:var(--vv-on-active,#fff);border-color:var(--vv-accent,#476b60);font-weight:600}
button:focus-visible,input:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--vv-focus,#49755e);outline-offset:2px}
button:disabled{opacity:.45;cursor:default}
.traces-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 8px}
.traces-controls form,.traces-presets,.traces-modes,.traces-view{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.traces-controls form label{font-size:12px}
.traces-controls form input{width:clamp(100px,16vw,180px);background:var(--vv-paper,#f1eee5);border:1px solid var(--vv-rule,#b8c2b7);border-radius:8px;padding:8px}
.traces-view{margin-left:auto}.traces-view button{min-width:44px}
.traces-art{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.traces-art.compare{grid-template-columns:repeat(2,minmax(0,1fr))}
.traces-art figure{position:relative;min-width:0;margin:0;overflow:hidden;background:#efebe0}
.traces-art canvas{display:block;width:100%;aspect-ratio:3/2;touch-action:none;cursor:crosshair}
.traces-art figcaption{position:absolute;left:0;bottom:0;background:#f1eee5d9;color:#263d30;padding:6px 10px;font-size:12px;pointer-events:none}
.traces-time{display:flex;align-items:center;gap:12px;margin-top:8px;font-variant-numeric:tabular-nums}
.traces-time button{min-width:44px}.traces-time input{flex:1;min-width:0;accent-color:var(--vv-accent,#476b60)}.traces-time output{font-size:12px;min-width:6.4em;text-align:right}
.traces-detail,.traces-list{margin:12px 0;padding:12px;border:1px solid var(--vv-rule,#b8c2b7);border-radius:16px}
.traces-detail-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.traces-detail h3,.traces-list h3{font-size:16px;margin:0;overflow-wrap:anywhere}
.traces-detail p{font:16px/1.95 var(--vv-serif,serif);white-space:pre-wrap;overflow-wrap:anywhere;max-width:600px}
.traces-detail .traces-meta,.traces-list small{font:12px/1.5 var(--vv-sans,system-ui,sans-serif);color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.traces a{color:var(--vv-ink);text-decoration:underline}
.traces-list ul{list-style:none;padding:0;max-height:300px;overflow:auto;margin:8px 0}
.traces-list li button{width:100%;text-align:left;display:flex;align-items:center;gap:10px;border:0;border-bottom:1px solid var(--vv-rule);border-radius:0;justify-content:space-between}
.traces-list li button span{overflow-wrap:anywhere}.traces-list small{flex-shrink:0}.traces-list button[aria-current=true] small{color:var(--vv-on-active,#fff)}
.traces-status,.traces details{font-size:12px;color:var(--vv-subtle);line-height:1.7}.traces details summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
.traces.big{width:100%;padding:12px max(12px,env(safe-area-inset-left)) 24px;overflow:auto;height:100dvh;max-width:none;background:var(--vv-paper)}
.traces.big .traces-art{max-width:1200px;margin:auto}
[hidden]{display:none!important}
@media(max-width:700px){.traces{padding:0 2px 16px}.traces-art.compare{grid-template-columns:minmax(0,1fr)}.traces-view{margin-left:0}.traces-presets button{padding:6px 9px}.traces-head{height:auto;min-height:44px}.traces-list li button{flex-direction:column;align-items:start;gap:0}.traces-head p{overflow-wrap:anywhere}}
`;
