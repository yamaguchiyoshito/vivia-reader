import {createCity,hitTargets,windowRect,viewBounds} from './model.js?v=lamp3';
import {createLampRenderer} from './renderer.js?v=lamp3';
import {mountLampClock} from './motion.js?v=lamp3';
import {createLightscape} from './lightscape.js?v=lamp3';

// A document retains the same rooms and article mapping. No storage or transmission.
const memory={seed:Math.floor(Math.random()*2**32),activeMs:0,world:null,lightscape:null};
function element(parent,tag,cls){
  const e=parent.ownerDocument.createElement(tag);e.className=cls;parent.append(e);return e;
}
export function mountLamp(panel,pages,ctx){
  const {lifecycle,signal,lampMotion}=ctx;
  function activate(active){
    panel.replaceChildren();const scene=element(panel,'div','lamp-scene');
    const canvas=element(scene,'canvas','lamp-canvas');canvas.setAttribute('aria-hidden','true');
    const controls=element(scene,'div','lamp-windows');
    const title=element(scene,'a','lamp-title');title.id='lamp-source-title';title.hidden=true;
    memory.world??=createCity(memory.seed,pages);
    const world=memory.world;memory.lightscape??=createLightscape(world);
    const lightscape=memory.lightscape,renderer=createLampRenderer(canvas,world,lightscape);
    const buttons=new Map();let selected=null,focused=null,states=null,width=0,height=0,lastLitSignature='';
    for(const room of world.rooms){
      if(!room.article)continue;
      const button=element(controls,'button','lamp-window');
      button.dataset.room=String(room.id);button.type='button';button.hidden=true;
      button.setAttribute('aria-label','灯りのともった窓');
      button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',title.id);
      buttons.set(room.id,button);
      button.addEventListener('click',()=>{if(states?.get(room.id)?.lit||selected===room.id||focused===room.id)setSelected(selected===room.id?null:room.id)},{signal:active});
      button.addEventListener('focus',()=>{focused=room.id},{signal:active});
      button.addEventListener('blur',()=>{if(focused===room.id)focused=null;updateControls()},{signal:active});
    }
    function setSelected(id){
      selected=id;
      for(const [key,b] of buttons)b.setAttribute('aria-expanded',String(key===id));
      const room=world.rooms.find(r=>r.id===id);
      if(room){title.textContent=room.article.title;title.href='#shidoku/'+room.article.id;title.hidden=false}
      else{title.hidden=true;title.textContent='';title.removeAttribute('href')}
      scene.dataset.lampHeld=id===null?'':String(id);
      updateControls();
    }
    function positionTitle(){
      if(selected===null||!width||!height)return;
      const room=world.rooms.find(r=>r.id===selected),r=windowRect(room,width,height),view=viewBounds(width,height);
      const available=Math.max(44,view.right-view.left);
      title.style.maxWidth=Math.min(320,available)+'px';
      const tw=title.offsetWidth,th=title.offsetHeight,clamp=(v,min,max)=>Math.min(Math.max(min,max),Math.max(min,v));
      const x=clamp(r.cx-tw/2,view.left,view.right-tw);
      const below=r.y+r.h+8,above=r.y-th-8,y=below+th<=view.bottom?below:above>=view.top?above:clamp(below,view.top,view.bottom-th);
      title.style.left=x+'px';title.style.top=y+'px';
    }
    function updateControls(){
      if(!states||!width||!height)return;
      const protectedIds=new Set([selected,focused].filter(v=>v!==null));
      const available=world.rooms.filter(room=>states.get(room.id).lit||protectedIds.has(room.id));
      const targets=new Map(hitTargets(available,width,height,protectedIds).map(t=>[t.room.id,t]));
      for(const [id,b] of buttons){
        const t=targets.get(id);
        if(!t){
          if(document.activeElement===b&&selected===id&&!title.hidden)title.focus({preventScroll:true});
          b.hidden=true;continue;
        }
        b.style.left=t.x+'px';b.style.top=t.y+'px';b.style.width=t.w+'px';b.style.height=t.h+'px';b.hidden=false;
        b.dataset.lit=String(states.get(id).lit);
      }
      scene.dataset.lampVisible=String([...targets.keys()].filter(id=>states.get(id).lit).length);
      positionTitle();
    }
    scene.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&selected!==null){event.preventDefault();const b=buttons.get(selected);if(b&&!b.hidden)b.focus({preventScroll:true});setSelected(null)}
    },{signal:active});
    scene.dataset.lampPool=String(buttons.size);scene.dataset.lampHeld='';
    scene.dataset.lampBeaconCount=String(lightscape.beacons.length);
    scene.dataset.lampOfficeCount=String(lightscape.office.length);
    scene.dataset.lampBackgroundRooms=String(lightscape.residential.length);
    scene.dataset.lampTrafficCount=String(lightscape.traffic.length);
    scene.dataset.lampStreetLights=String(lightscape.streetLights.length);
    mountLampClock(scene,world,lightscape,memory,active,lampMotion,(next,w,h,ambient)=>{
      const signature=[...next.entries()].filter(([,s])=>s.lit).map(([id])=>id).join(',');
      const changed=signature!==lastLitSignature||width!==w||height!==h;
      states=next;width=w;height=h;lastLitSignature=signature;renderer.draw(w,h,next,ambient);
      if(changed){updateControls();scene.dataset.lampLit=String([...states.values()].filter(s=>s.lit).length)}
    });
    if(!buttons.size){const status=element(scene,'p','lamp-status');status.setAttribute('role','status');status.textContent='公開記事が見つかりませんでした。'}
    document.fonts?.ready.then(()=>{if(!active.aborted)positionTitle()});
    active.addEventListener('abort',()=>{renderer.dispose();panel.replaceChildren()},{once:true});
  }
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
