// The i that every screen carries: one icon in the head row, and by it a small note that says how
// the screen is read (VDS-UIX-006, VDS-WLD-263: the reading opens by the icon that was pressed).
// No React here, like attachFullscreen: a screen calls it once, beside its fullscreen switch, and
// the icon stands just before that switch. The words are in ./notes.js.
import {NOTES,NOTE_LABEL} from './notes.js';

export const INFO_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
export const INFO_CSS=`
.vv-info{flex:none;display:grid;place-items:center;width:44px;min-width:44px;height:44px;margin:0 -10px 0 auto;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer;-webkit-tap-highlight-color:transparent}
.vv-info svg,:where(.vv-info-own) svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.vv-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:-4px}
@media(hover:hover){.vv-info:hover{background:var(--vv-field,transparent)}}
@media(forced-colors:active){.vv-info:focus-visible{outline-color:Highlight}}
.vv-info.vv-info-over{position:absolute;z-index:6;top:max(var(--vv-head-inset,8px),env(safe-area-inset-top));right:calc(max(8px,env(safe-area-inset-right)) + 40px);margin:0;color:#e9ecdf;opacity:.7;filter:drop-shadow(0 0 3px #000b)}
.vv-info.vv-info-over:hover,.vv-info.vv-info-over:focus-visible{background:none;opacity:1}
.vv-info.vv-info+button{margin-left:10px}
.vv-info-own.vv-info-own+button{margin-left:0}
.vv-note-at{position:relative}
.vv-note{position:absolute;z-index:8;top:calc(100% + 4px);right:0;box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(360px,calc(100vw - 32px));max-height:min(70vh,440px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font:12px/1.6 var(--vv-sans,system-ui,sans-serif);font-style:normal;letter-spacing:0;text-align:left;text-shadow:none;white-space:normal;writing-mode:horizontal-tb;opacity:1;pointer-events:auto}
.vv-note[hidden]{display:none}
.vv-note.vv-note-over{top:calc(max(var(--vv-head-inset,8px),env(safe-area-inset-top)) + 48px);right:max(8px,env(safe-area-inset-right))}
.vv-note dt{margin:0;font-weight:600;white-space:nowrap;color:#F1EEE5}
.vv-note dd{margin:0;color:#B9C8AE}
`;

// by: the control the icon stands before (the fullscreen switch), or host: the row it is added to.
// className: the screen's own icon class, where its row already has icons of its own shape.
// over: the icon lies on the picture, top right, beside a fullscreen switch that does the same.
// at: the element the note is placed under, if not the row itself.
export function attachInfo({id,items=NOTES[id],by=null,host=by?.parentNode,at=null,className='',over=by?.classList?.contains('vv-full-over')??false,signal,doc=(host??by).ownerDocument}){
  if(!items?.length)return null;
  const view=doc.defaultView;
  const button=doc.createElement('button'),note=doc.createElement('dl'),style=doc.createElement('style');
  button.type='button';button.className=(className?className+' vv-info-own':'vv-info')+(over?' vv-info-over':'');button.dataset.info=id;
  button.setAttribute('aria-label',NOTE_LABEL);button.title=NOTE_LABEL;button.setAttribute('aria-expanded','false');button.innerHTML=INFO_ICON;
  note.className='vv-note'+(over?' vv-note-over':'');note.id='vv-note-'+id;note.hidden=true;note.setAttribute('aria-label',NOTE_LABEL);
  button.setAttribute('aria-controls',note.id);style.textContent=INFO_CSS;
  for(const [mark,says] of items){const dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=mark;dd.textContent=says;note.append(dt,dd)}
  // The row may be made anew (a screen that redraws its head): put() sets the three back into it.
  // The style travels with the note, so a screen that rewrites its root does not lose it.
  function put(row,before=null,under=row){
    row.insertBefore(button,before&&before.parentNode===row?before:null);
    if(view.getComputedStyle(under).position==='static')under.classList.add('vv-note-at');
    under.append(note,style);
  }
  if(host)put(host,by,at??host);
  const set=open=>{note.hidden=!open;button.setAttribute('aria-expanded',String(open))};
  const close=(focus=false)=>{if(note.hidden)return false;set(false);if(focus)button.focus({preventScroll:true});return true};
  button.addEventListener('click',event=>{event.stopPropagation();set(note.hidden)},{signal});
  // Escape closes the note first and puts the focus back on the icon; a press anywhere else closes it.
  doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&close(true)){event.preventDefault();event.stopPropagation()}},{signal,capture:true});
  doc.addEventListener('pointerdown',event=>{const path=event.composedPath();if(!path.includes(note)&&!path.includes(button))close()},{signal,capture:true});
  signal?.addEventListener('abort',()=>{button.remove();note.remove();style.remove()},{once:true});
  return {button,note,close,put};
}
// For a screen that takes its fullscreen switch from attachFullscreen: the i stands before it.
export function withInfo(id,full,signal){return {...full,info:attachInfo({id,by:full.button,signal})}}
